const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const ts = require("typescript")
const { randomBytes } = require("node:crypto")
const { hashPassword } = require("../lib/admin-password.cjs")

// Compile the server modules in memory with a private environment and connection cache.
function sandbox(t, env = {}) {
  const proc = Object.assign(new (require("node:events").EventEmitter)(), { env, platform: process.platform })
  t.after(() => proc.emit("exit"))
  const globals = {}
  const modules = new Map()
  function load(name) {
    if (name.startsWith("node:")) return require(name)
    if (name === "./admin-password.cjs") return require("../lib/admin-password.cjs")
    assert.match(name, /^\.\/[a-z-]+$/)
    if (!modules.has(name)) {
      const file = path.join(__dirname, "../lib", name + ".ts")
      const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText
      const api = {}
      modules.set(name, api)
      new Function("exports", "require", "process", "globalThis", js)(api, load, proc, globals)
    }
    return modules.get(name)
  }
  return load
}

test("only explicit server grants for admin, no inherited or separate permissions", t => {
  const load = sandbox(t)
  const { hasPermission } = load("./permissions")
  const { adminGrants, separateAccess } = load("./access-policy")
  for (const permission of Object.keys(adminGrants)) {
    assert.equal(hasPermission("admin", permission), true)
    for (const role of ["editor", "user", "scheduler", "ADMIN", "constructor", null, undefined]) {
      assert.equal(hasPermission(role, permission), false)
    }
  }
  for (const key of [...Object.keys(separateAccess), "*", "cms.*", "constructor", "__proto__", "toString",
    "admin", "", null, undefined, ["cms.read"]]) assert.equal(hasPermission("admin", key), false)
})

test("SECURITY-003 errors take precedence over permission checks", t => {
  const load = sandbox(t)
  const { requirePermission } = load("./permissions")
  const request = new Request("https://test.invalid")
  assert.equal(requirePermission(request, "unknown").status, 503)
  const auth = load("./auth")
  for (const status of [400, 401, 403, 503]) {
    const error = new Response(null, { status })
    auth.verifyAdmin = () => error
    assert.equal(requirePermission(request, "cms.read"), error)
  }
  auth.verifyAdmin = () => ({ role: "editor" })
  assert.equal(requirePermission(request, "cms.read").status, 403)
})

test("real SQLite session, CSRF, isolated actions, denial before input and revocation", async t => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "permissions-"))
  const password = randomBytes(24).toString("hex")
  const origin = "https://test.invalid"
  const load = sandbox(t, { CMS_STORAGE_DIR: dir, ADMIN_PASSWORD_HASH: await hashPassword(password),
    ADMIN_ORIGIN: origin, ADMIN_TRUST_PROXY: "1" })
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const { adminRequest, requireAdmin } = load("./auth")
  const { requirePermission } = load("./permissions")
  const { adminGrants } = load("./access-policy")
  const url = origin + "/api/example?role=admin"
  const { store, cookie } = adminRequest(new Request(url))
  const session = await store.login("admin", password, "192.0.2.1")
  assert.equal(session.status, 200)
  const value = cookie(session.token, session.expires).split(";")[0]
  const request = (method, headers = {}) => new Request(url, {
    method, headers: { origin, "x-admin-csrf": "1", cookie: value, "x-role": "admin", ...headers },
    body: ["GET", "HEAD"].includes(method) ? undefined : '{"role":"admin","permission":"scheduler.execute"}',
  })
  assert.equal(requireAdmin(request("GET")), null)
  assert.equal(requirePermission(request("GET", { cookie: "" }), "cms.read").status, 401)
  assert.equal(requirePermission(request("GET", { cookie: value + "; " + value }), "cms.read").status, 400)
  assert.equal(requirePermission(request("POST", { origin: "https://other.invalid" }), "cms.write").status, 403)
  assert.equal(requirePermission(request("PUT", { "x-admin-csrf": "" }), "cms.write").status, 403)
  const allowed = { read: ["GET", "HEAD"], write: ["POST", "PUT", "PATCH"], delete: ["DELETE"] }
  for (const [permission, action] of Object.entries(adminGrants)) {
    for (const method of [...Object.values(allowed).flat(), "OPTIONS"]) {
      const req = request(method)
      const result = requirePermission(req, permission)
      if (allowed[action].includes(method)) assert.equal(result, null, permission)
      else assert.equal(result.status, 403, permission)
      assert.equal(req.bodyUsed, false)
    }
  }
  for (const permission of ["scheduler.execute", "profile.self.write", "maintenance.execute", "missing", undefined]) {
    const req = request("POST")
    const denied = requirePermission(req, permission)
    assert.equal(denied.status, 403)
    assert.equal(denied.headers.get("cache-control"), "no-store")
    assert.deepEqual(await denied.json(), { error: "Недостаточно прав" })
    assert.equal(req.bodyUsed, false)
  }
  store.revoke(session.token)
  assert.equal(requirePermission(request("GET"), "cms.read").status, 401)
})

test("registry matches all named HTTP exports and all 76 existing admin guards", t => {
  const load = sandbox(t)
  const { operations } = load("./api-access-registry")
  const { adminGrants, separateAccess } = load("./access-policy")
  const catalog = { ...adminGrants, ...separateAccess }
  const root = path.resolve(__dirname, "../app")
  const files = fs.readdirSync(root, { recursive: true })
    .filter(f => /^route\.[jt]sx?$/.test(path.basename(f))).map(f => path.join(root, f))
  const program = ts.createProgram(files, { noResolve: true, noLib: true, types: [], allowJs: true })
  const checker = program.getTypeChecker()
  const found = []
  const guarded = []
  for (const file of files) {
    const source = program.getSourceFile(file)
    const mod = checker.getSymbolAtLocation(source)
    if (!mod) continue
    const route = "/" + path.relative(root, path.dirname(file)).replaceAll("\\", "/")
    for (const item of checker.getExportsOfModule(mod)) {
      if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(item.name)) continue
      const key = item.name + " " + route
      found.push(key)
      if (item.declarations?.some(d => /\brequireAdmin\(/.test(d.getText(source)))) guarded.push(key)
    }
  }
  assert.deepEqual(found.sort(), Object.keys(operations).sort())
  assert.equal(found.filter(k => k.includes(" /api/")).length, 109)
  assert.equal(guarded.length, 76)
  for (const [key, [permission, input, output]] of Object.entries(operations)) {
    assert.ok(Object.hasOwn(catalog, permission), key)
    assert.ok(input.trim() && output.trim(), key)
    assert.equal(guarded.includes(key), Object.hasOwn(adminGrants, permission) ||
      ["maintenance.execute", "diagnostics.test"].includes(permission), key)
    const read = key.startsWith("GET ") || ["POST /api/get-checklist", "POST /api/admin/auth/verify"].includes(key)
    assert.equal(catalog[permission], read ? "read" : key.startsWith("DELETE ") ? "delete" : "write", key)
  }
  assert.deepEqual(new Set(Object.values(operations).map(([p]) => p)), new Set(Object.keys(catalog)))
})

test("sensitive routes retain distinct contracts and public field boundaries", t => {
  const { operations } = sandbox(t)("./api-access-registry")
  for (const [key, permission] of Object.entries({
    "GET /api/user/profile": "profile.self.read", "POST /api/user/profile": "profile.self.write",
    "POST /api/newsletter/scheduled": "scheduler.execute", "GET /api/admin/pricing": "public.read",
    "PUT /api/admin/pricing": "pricing.write", "POST /api/reset-reviews": "reviews.reset",
    "DELETE /api/reviews/[id]": "reviews.delete", "POST /api/newsletter/campaigns/[id]/send": "campaigns.send",
  })) assert.equal(operations[key][0], permission)
  assert.doesNotMatch(operations["POST /api/reviews"][1], /admin_notes|is_published|is_featured|created_at|source/)
  assert.doesNotMatch(operations["GET /api/settings"][2], /admin/i)
  for (const key of ["GET /api/reviews", "GET /api/reviews/[id]"]) {
    assert.doesNotMatch(operations[key][2], /email|phone|admin_notes/)
  }
})
