const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const ts = require("typescript")
const { randomBytes } = require("node:crypto")
const { hashPassword } = require("../lib/admin-password.cjs")

// Compile the server modules in memory with a private environment and connection cache.
function sandbox(t, env = {}, mocks = {}) {
  const proc = Object.assign(new (require("node:events").EventEmitter)(), { env, cwd: () => "/isolated", platform: process.platform })
  t.after(() => proc.emit("exit"))
  const globals = {}
  const modules = new Map()
  function load(name) {
    if (Object.hasOwn(mocks, name)) return mocks[name]
    if (name.startsWith("@/lib/")) name = "./" + name.slice(6)
    if (name.startsWith("node:")) return require(name)
    if (name === "./admin-password.cjs") return require("../lib/admin-password.cjs")
    if (!name.startsWith("app/")) assert.match(name, /^\.\/[a-z-]+$/)
    if (!modules.has(name)) {
      const file = path.join(__dirname, name.startsWith("app/") ? ".." : "../lib", name + ".ts")
      const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText
      const api = {}
      modules.set(name, api)
      new Function("exports", "require", "process", "globalThis", "fetch", js)(api, load, proc, globals, mocks.fetch ?? (() => assert.fail("Unexpected network")))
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

test("registry matches all named HTTP exports and all 77 existing admin guards", t => {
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
  const reserved = []
  for (const file of files) {
    const source = program.getSourceFile(file)
    const mod = checker.getSymbolAtLocation(source)
    if (!mod) continue
    const route = "/" + path.relative(root, path.dirname(file)).replaceAll("\\", "/")
    for (const item of checker.getExportsOfModule(mod)) {
      if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(item.name)) continue
      const key = item.name + " " + route
      found.push(key)
      assert.ok(Object.hasOwn(operations, key), key)
      const [permission] = operations[key]
      const admin = Object.hasOwn(adminGrants, permission)
      const service = ["maintenance.execute", "diagnostics.test"].includes(permission)
      const decl = item.valueDeclaration
      const calls = []
      function collect(node) {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
          ["requirePermission", "requireAdmin", "requireProfileOwner", "verifyAdmin", "adminRequest"].includes(node.expression.text)) {
          calls.push(node)
        }
        ts.forEachChild(node, collect)
      }
      collect(decl)
      if (permission.startsWith("session.")) continue
      const owner = permission.startsWith("profile.self.")
      if (!admin && !service && !owner) {
        assert.equal(calls.length, 0, key)
        continue
      }
      assert.equal(calls.length, 1, key)
      const [call] = calls
      assert.equal(call.expression.text, owner ? "requireProfileOwner" : service ? "requireAdmin" : "requirePermission", key)
      assert.equal(call.arguments[0].getText(source), decl.parameters[0].name.getText(source), key)
      assert.equal(call.arguments.length, service ? 1 : 2, key)
      if (!service) {
        assert.ok(ts.isStringLiteral(call.arguments[1]), key)
        assert.equal(call.arguments[1].text, permission, key)
      }
      if (owner) continue
      const [first, second] = decl.body.statements
      assert.ok(ts.isVariableStatement(first) && first.declarationList.declarations.length === 1, key)
      const [denial] = first.declarationList.declarations
      assert.ok(denial.initializer === call && ts.isIdentifier(denial.name), key)
      assert.ok(ts.isIfStatement(second) && ts.isReturnStatement(second.thenStatement), key)
      assert.equal(second.expression.getText(source), denial.name.text, key)
      assert.equal(second.thenStatement.expression?.getText(source), denial.name.text, key)
      guarded.push(key)
      if (service) reserved.push(key)
    }
  }
  assert.deepEqual(found.sort(), Object.keys(operations).sort())
  assert.equal(found.filter(k => k.includes(" /api/")).length, 110)
  assert.equal(guarded.length, 77)
  assert.deepEqual(reserved.sort(), ["create-reviews-table", "create-settings-table", "debug-email",
    "test-email", "test-save-settings", "test-supabase", "test-yandex-email"].map(name => "POST /api/" + name))
  for (const [key, [permission, input, output]] of Object.entries(operations)) {
    assert.ok(Object.hasOwn(catalog, permission), key)
    assert.ok(input.trim() && output.trim(), key)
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

// The fake database deliberately returns extra columns even for explicit selects.
function isolatedApi(t) {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://db.invalid", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
  }
  const users = new Map(["alice", "bob"].map(id => [id, {
    id, email: id + "@example.invalid", email_confirmed_at: "2026-01-01",
  }]))
  const profiles = new Map()
  const rows = [
    { id: "1", name: "Published", rating: 5, text: "OK", email: "private", phone: "private",
      admin_notes: "private", is_published: true, internal: "private", video_url: "/videos/1.mp4" },
    { id: "2", name: "Hidden", rating: 1, text: "draft", is_published: false },
  ]
  const calls = []
  function createClient(url, key, options) {
    return {
      auth: { async getUser(token) {
        assert.equal(key, "anon")
        assert.equal(options.global.headers.Authorization, "Bearer " + token)
        if (token === "offline") throw Error("private")
        return { data: { user: users.get(token) }, error: users.has(token) ? null : { status: 401 } }
      } },
      from(table) {
        calls.push(table)
        let data = table === "user_profiles" ? [...profiles.values()] : [...rows]
        return {
          select(columns) { assert.ok(columns && columns !== "*"); return this },
          eq(field, value) { data = data.filter(row => row[field] === value); return this },
          in(field, values) { data = data.filter(row => values.includes(row[field])); return this },
          order() { return this }, limit() { return this },
          upsert(values, options) {
            assert.equal(options.onConflict, "email")
            const row = { internal: "private", ...profiles.get(values.email), ...values }
            profiles.set(values.email, row)
            data = [row]
            return this
          },
          insert(values) { rows.push(...values); return this },
          update(values) { calls.push(values); return this },
          single() { return { data: data[0] ?? null, error: null } },
          maybeSingle() { return this.single() },
          then(resolve) { resolve({ data, error: null }) },
        }
      },
    }
  }
  const mocks = {
    path: { ...path, default: path },
    "@supabase/supabase-js": { createClient },
    "next/server": { NextResponse: Response },
    "@/lib/cms-storage": { readCmsJsonStrict: async () => ({ path: "/private", data: {
      plans: [{ id: 1, name: "hidden", is_active: false }, { id: 2, name: "visible", secret: true }],
    } }) },
    "@/lib/settings-store": { getSettings: async () => ({
      siteName: "Test", adminEmail: "private", secret: "private",
      working_hours: { sunday: "closed", internal: "private" }, logoShow: true,
    }) },
    "./auth": { verifyAdmin: req => req.headers.get("cookie") === "test-admin"
      ? { role: "admin" } : new Response(null, { status: 401 }) },
  }
  const load = sandbox(t, env, mocks)
  const route = name => load("app/api/" + name + "/route")
  return { users, profiles, rows, calls, route, env, mocks }
}

function apiRequest(token, body, query = "", method = body ? "POST" : "GET") {
  return new Request("https://site.invalid/api/" + query, {
    method, headers: { cookie: "test-admin", ...(token && { authorization: "Bearer " + token }) },
    body: JSON.stringify(body),
  })
}

test("two verified owners can register, read and change only their own rows", async t => {
  const { route, profiles, calls } = isolatedApi(t)
  const { GET, POST } = route("user/profile")
  assert.equal(await (await GET(apiRequest("alice"))).json(), null)
  for (const id of ["alice", "bob"]) {
    const response = await POST(apiRequest(id, { name: id, phone: id, files: [{ name: id, url: "/" + id }] }))
    assert.equal(response.status, 200)
    assert.match(response.headers.get("cache-control"), /no-store/)
    assert.equal((await response.json()).email, id + "@example.invalid")
  }
  const before = structuredClone(profiles)
  const count = calls.length
  for (const [id, other] of [["alice", "bob"], ["bob", "alice"]]) {
    const email = other + "@example.invalid"
    assert.equal((await GET(apiRequest(id, undefined, "?email=" + email))).status, 403)
    for (const fields of [{ email }, { id: other }, { user_id: other }]) {
      assert.equal((await POST(apiRequest(id, { ...fields, name: "changed" }))).status, 403)
    }
    for (const fields of [{ role: "admin" }, { files: [{ name: id, url: "javascript:alert(1)" }] },
      { files: [{ name: id, url: "/test", secret: true }] }, { name: { admin: true } }]) {
      assert.equal((await POST(apiRequest(id, fields))).status, 400)
    }
  }
  assert.equal(calls.length, count)
  assert.deepEqual(profiles, before)
  assert.equal((await POST(apiRequest("alice", { name: "updated" }))).status, 200)
  const [a, b] = await Promise.all(["alice", "bob"].map(async id => (await GET(apiRequest(id))).json()))
  assert.equal(a.name, "updated")
  assert.equal(a.files[0].name, "alice")
  assert.equal(b.name, "bob")
  assert.equal(b.phone, "bob")
  assert.equal(b.internal, undefined)
  assert.deepEqual(profiles.get(b.email), before.get(b.email))
})

test("admin cookie, invalid or unconfirmed users and auth outage cannot reach profile storage", async t => {
  const { route, users, calls, env } = isolatedApi(t)
  const { GET, POST } = route("user/profile")
  users.get("bob").email_confirmed_at = null
  for (const [token, status] of [[null, 401], ["unknown", 401], ["bob", 401], ["offline", 503]]) {
    assert.equal((await GET(apiRequest(token))).status, status)
    const req = apiRequest(token, { name: "ignored" })
    assert.equal((await POST(req)).status, status)
    assert.equal(req.bodyUsed, false)
  }
  delete env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  assert.equal((await GET(apiRequest("alice"))).status, 503)
  assert.deepEqual(calls, [])
})

test("published lists, cards, aggregate and videos exclude drafts and private fields even for admin", async t => {
  const { route } = isolatedApi(t)
  for (const name of ["reviews", "random-reviews", "reviews-aggregator", "video-reviews"]) {
    const res = await route(name).GET(apiRequest(null, undefined, "?published=false&random=true"))
    const body = await res.json()
    const list = body.reviews ?? body
    assert.deepEqual(list, [{ id: "1", name: "Published", text: "OK", rating: 5,
      ...(name === "video-reviews" && { video_url: "/videos/1.mp4" }) }], name)
  }
  const card = id => route("reviews/[id]").GET(apiRequest(), { params: { id } })
  assert.equal((await card("2")).status, 404)
  assert.deepEqual((await (await card("1")).json()).review, { id: "1", name: "Published", text: "OK", rating: 5 })
  const admin = await (await route("admin/reviews").GET(apiRequest())).json()
  assert.equal(admin.reviews.length, 2)
  assert.equal(admin.reviews[0].admin_notes, "private")
  assert.equal(admin.reviews[0].internal, undefined)
})

test("public submission cannot supply moderation, source, dates or arbitrary fields", async t => {
  const { route, rows } = isolatedApi(t)
  const submit = fields => route("reviews").POST(apiRequest(null, {
    name: "New", rating: 4, text: "OK", email: "private", ...fields,
  }))
  for (const key of ["is_published", "is_featured", "admin_notes", "source", "created_at", "published_at", "id", "unknown"]) {
    assert.equal((await submit({ [key]: true })).status, 400)
  }
  assert.equal(rows.length, 2)
  const response = await submit({})
  assert.equal(response.status, 201)
  assert.deepEqual(await response.json(), { success: true })
  assert.equal(rows[2].is_published, false)
  assert.equal(rows[2].is_featured, false)
  assert.equal(rows[2].source, "manual")
})

test("moderation permits only operation-specific fields", async t => {
  const { route, calls } = isolatedApi(t)
  const patch = (name, body) => route(name).PATCH(apiRequest(null, body, "", "PATCH"), { params: { id: "1" } })
  for (const name of ["reviews/[id]", "admin/video-reviews/[id]", "admin/reviews"]) {
    for (const updates of [{ id: "2" }, { created_at: "tomorrow" }, { is_published: "true" }]) {
      assert.equal((await patch(name, name === "admin/reviews" ? { id: "1", updates } : updates)).status, 400)
    }
  }
  assert.deepEqual(calls, [])
  assert.equal((await patch("admin/reviews", { id: "1", updates: { is_featured: true } })).status, 200)
  assert.deepEqual(calls.at(-1), { is_featured: true })
})

test("public pricing and settings omit inactive plans, paths and internal settings", async t => {
  const { route } = isolatedApi(t)
  const pricing = await (await route("admin/pricing").GET()).json()
  assert.ok(pricing.plans.some(plan => plan.name === "visible"))
  assert.doesNotMatch(JSON.stringify(pricing), /hidden|is_active|diagnostics|private|secret/)
  const manage = route("admin/pricing/manage")
  assert.equal((await manage.GET(new Request("https://site.invalid"))).status, 401)
  const full = await (await manage.GET(apiRequest())).json()
  assert.equal(full.plans[0].is_active, false)
  const settings = await (await route("settings").GET()).json()
  assert.equal(settings.header.logo.text, "Test")
  assert.deepEqual(settings.working_hours, { sunday: "closed" })
  assert.doesNotMatch(JSON.stringify(settings), /private/)
})

test("only name and public URL of the active checklist are returned", async t => {
  const { mocks, route } = isolatedApi(t)
  const data = { name: "Checklist", file_url: "file.pdf", id: 1, is_active: true, internal: "private" }
  mocks["@supabase/supabase-js"].createClient = () => ({
    from: () => ({ select: () => ({ eq: () => ({ single: () => ({ data }) }) }) }),
    storage: { from: () => ({ getPublicUrl: file => ({ data: { publicUrl: "/" + file } }) }) },
  })
  const { POST } = route("get-checklist")
  assert.deepEqual(await (await POST(apiRequest())).json(), { checklist: { name: "Checklist", file_url: "/file.pdf" } })
  data.is_active = false
  assert.equal((await POST(apiRequest())).status, 404)
})

test("local public feed strips private columns, ignores drafts and validates import names", async t => {
  const { mocks, route, rows } = isolatedApi(t)
  mocks.fs = { default: {
    existsSync: () => true,
    readFileSync: () => JSON.stringify({ reviews: [...rows, { author: "Legacy", text: "OK" }] }),
  } }
  const api = route("local-reviews")
  const data = await (await api.GET(apiRequest())).json()
  assert.equal(data.total, 2)
  assert.ok(data.reviews.some(row => row.name === "Legacy"))
  assert.doesNotMatch(JSON.stringify(data), /Hidden|private|admin_notes|published_at/)
  for (const fields of [{ jsonFile: "../test.json" }, { jsonFile: "test.json", role: "admin" }]) {
    assert.equal((await api.POST(apiRequest(null, fields))).status, 400)
  }
  assert.equal((await api.POST(apiRequest(null, { jsonFile: "Отзывы — 1.json" }))).status, 200)
})

test("public file routes reject hidden, nested or unexpected files before storage access", async t => {
  const mocks = {
    "next/server": { NextResponse: Response }, path, fs: {}, "fs/promises": {},
    "@/lib/uploads-storage": { sanitizeUploadFileName: path.basename },
  }
  const load = sandbox(t, {}, mocks)
  const uploads = load("app/api/uploads/[...path]/route")
  const videos = load("app/videos/[filename]/route")
  for (const filename of ["test.json", ".private.jpg", "../file.jpg", "sub/file.jpg"]) {
    assert.equal((await uploads.GET(apiRequest(), { params: { path: filename.split("/") } })).status, 404)
  }
  for (const filename of ["test.json", ".private.mp4", "../file.mp4"]) {
    assert.equal((await videos.GET(apiRequest(), { params: { filename } })).status, 404)
  }
})

test("registration and account client use bearer JSON without email or redirects", async t => {
  const { route } = isolatedApi(t)
  const api = route("user/profile")
  const calls = []
  const { profileRequest } = sandbox(t, {}, {
    fetch: (url, init) => {
      assert.equal(url, "/api/user/profile")
      assert.equal(init.redirect, "error")
      assert.equal(init.cache, "no-store")
      assert.equal(init.headers.Authorization, "Bearer alice")
      assert.equal(init.headers["Content-Type"], "application/json")
      calls.push(init.method)
      return api[init.method](new Request("https://site.invalid" + url, init))
    },
  })("./profile-client")
  const created = await profileRequest("alice", { name: "Alice", question: "First" })
  assert.equal(created.status, 200)
  const profile = await (await profileRequest("alice")).json()
  assert.equal(profile.name, "Alice")
  assert.equal(profile.email, "alice@example.invalid")
  assert.deepEqual(calls, ["POST", "GET"])
})
