// node --test --test-isolation=none tests/security-002.test.cjs
// Compile the actual handlers with the project's TypeScript, without starting Next or loading .env.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const ts = require("typescript")
const jwt = require("jsonwebtoken")
const { randomBytes } = require("node:crypto")

const root = path.resolve(__dirname, "..")
const secret = () => randomBytes(32).toString("hex")
const { hashPassword } = require("../lib/admin-password.cjs")
const password = secret()
const origin = "https://test.invalid"
const roots = []
const processes = []
let hash
test.before(async () => { hash = await hashPassword(password) })
test.after(() => {
  for (const proc of processes) proc.emit("exit")
  for (const dir of roots) fs.rmSync(dir, { recursive: true, force: true })
})
function credentials() {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "admin-http-"))
  roots.push(dir)
  return { ADMIN_PASSWORD_HASH: hash, ADMIN_ORIGIN: origin, ADMIN_TRUST_PROXY: "1", CMS_STORAGE_DIR: dir }
}
const compiled = new Map()

function sandbox(env = {}) {
  const logs = []
  const globals = {}
  const proc = Object.assign(new (require("node:events").EventEmitter)(), { env, platform: process.platform, cwd: () => "/fake" })
  processes.push(proc)
  const cache = new Map()
  const capture = (...args) => logs.push(args)
  const blocked = () => { throw new Error("Unexpected external call") }
  const mocks = {
    "node:crypto": require("node:crypto"), path, jsonwebtoken: jwt,
    "next/server": { NextResponse: class extends Response { static next() { return new Response() } } },
    "@supabase/supabase-js": { createClient: blocked },
    "@/lib/cms-storage": {
      readCmsJsonStrict: async () => ({ data: { plans: [], services: [] }, path: "/fake" }),
      readCmsJsonOrDefault: async (_, data) => ({ data, path: "/fake", source: "default" }),
      getCmsFileMeta: async () => ({ mtime: 0 }),
    },
    nodemailer: { createTransport: () => ({ sendMail: async () => { throw new Error(env.EMAIL_PASS) } }) },
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file)
    if (!compiled.has(file)) {
      const source = fs.readFileSync(path.join(root, file), "utf8")
      const js = ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
      }}).outputText
      compiled.set(file, new Function("exports", "require", "process", "console", "fetch", "globalThis", js))
    }
    const api = {}
    const resolve = name => {
      if (["node:sqlite", "node:fs", "node:path", "node:net"].includes(name)) return require(name)
      if (name === "./admin-password.cjs") return require("../lib/admin-password.cjs")
      if (name === "./admin-session-store" || name === "./admin-csrf") return load("lib/" + name.slice(2) + ".ts")
      if (name === "@/lib/homepage-sections") return load("lib/homepage-sections.ts")
      if (name === "@/lib/pricing-data") return load("lib/pricing-data.ts")
      if (name === "@/lib/diagnostics" || name === "@/lib/permissions" || name === "@/lib/review-fields") return load(name.slice(2) + ".ts")
      if (name === "./access-policy") return load("lib/access-policy.ts")
      if (name === "./auth" || name === "@/lib/auth") return load("lib/auth.ts")
      if (name.endsWith("/server-config")) return load("lib/server-config.ts")
      return mocks[name] ?? {}
    }
    compiled.get(file)(api, resolve, proc,
      { log: capture, warn: capture, error: capture }, blocked, globals)
    cache.set(file, api)
    return api
  }
  return { load, logs, route: name => load("app/api/" + name + "/route.ts") }
}

const headers = { origin, "x-admin-csrf": "1", "x-real-ip": "192.0.2.1" }
const request = (body, cookie, extra = {}) => new Request(origin + "/api", {
  method: "POST", body: JSON.stringify(body),
  headers: { ...headers, ...(cookie ? { cookie } : {}), ...extra },
})

async function loginCookie(route, extra = {}) {
  const res = await route("admin/auth/login").POST(request({ username: "admin", password }, null, extra))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "no-store")
  assert.deepEqual(await res.json(), { success: true })
  const value = res.headers.get("set-cookie")
  assert.match(value, /^__Host-admin_session=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Strict; Secure; Expires=/)
  assert.doesNotMatch(value, /domain=/i)
  assert.ok(Math.abs(Date.parse(value.split("Expires=")[1]) - Date.now() - 86400000) < 5000)
  return value.split(";")[0]
}

test("all 81 protected handlers fail closed before processing input, except public pricing GET", async () => {
  const dir = path.join(root, "app/api")
  const disabled = sandbox()
  const enabled = sandbox(credentials())
  const cookie = await loginCookie(enabled.route)
  const publicMethods = new Set(["GET admin/pricing", "GET calculator/config", "GET reviews/[id]",
    "POST newsletter", "GET local-reviews", "POST coupons", "PUT coupons"])
  let count = 0
  for (const file of fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith("route.ts"))) {
    const name = path.dirname(file).replaceAll("\\", "/")
    const source = fs.readFileSync(path.join(dir, file), "utf8")
    if (!name.startsWith("admin/") && !/require(Admin|Permission)\(/.test(source)) continue
    for (const [method, handle] of Object.entries(disabled.route(name))) {
      if (typeof handle !== "function" || publicMethods.has(method + " " + name)) continue
      const invoke = async (fn, req, expected) => {
        const res = await fn(req, { params: { id: "1" } })
        assert.equal(res.status, expected, name + " " + method)
        assert.equal(req.bodyUsed, false)
      }
      await invoke(handle, request({}), 503)
      if (name.startsWith("admin/auth/")) continue
      const active = enabled.route(name)[method]
      const make = h => new Request(origin + "/api/" + name, {
        method, headers: h, body: method === "GET" ? undefined : "{}",
      })
      await invoke(active, make(headers), 401)
      if (method !== "GET") {
        await invoke(active, make({ cookie, origin }), 403)
        await invoke(active, make({ ...headers, cookie, origin: "https://evil.invalid" }), 403)
      }
      count++
    }
  }
  assert.equal(count, 81)
})

test("all admin grants check the session once and reject an ungranted role before input", async () => {
  const { route, load } = sandbox({ ...credentials(), CRON_SECRET: secret() })
  const cookie = await loginCookie(route)
  assert.equal((await route("newsletter/scheduled").POST(request({}, cookie))).status, 401)

  const auth = load("lib/auth.ts")
  const verify = auth.verifyAdmin
  let checks = 0
  auth.verifyAdmin = req => {
    checks++
    const identity = verify(req)
    assert.equal(identity.role, "admin")
    return { ...identity, role: "editor" }
  }
  const { operations } = load("lib/api-access-registry.ts")
  const { adminGrants } = load("lib/access-policy.ts")
  let count = 0
  for (const [key, [permission]] of Object.entries(operations)) {
    if (!Object.hasOwn(adminGrants, permission)) continue
    const [method, name] = key.split(" /api/")
    const req = new Request(origin + "/api/" + name + "?role=admin", {
      method, headers: { ...headers, cookie, "x-role": "admin" },
      body: method === "GET" ? undefined : '{"role":"admin"}',
    })
    checks = 0
    const res = await route(name)[method](req, { params: { id: "1" } })
    assert.equal(checks, 1, key)
    assert.equal(res.status, 403, key)
    assert.equal(res.headers.get("cache-control"), "no-store", key)
    assert.equal(req.bodyUsed, false, key)
    count++
  }
  assert.equal(count, 74)
})

test("missing, blank, weak, identical, placeholder and legacy credentials disable auth", async () => {
  const env = credentials()
  for (const patch of [{ ADMIN_PASSWORD_HASH: undefined }, { CMS_STORAGE_DIR: undefined }, { ADMIN_PASSWORD_HASH: "  " },
    { ADMIN_PASSWORD_HASH: "x".repeat(40) }, { ADMIN_PASSWORD_HASH: "short" }, { ADMIN_ORIGIN: undefined },
    { ADMIN_PASSWORD_HASH: env.ADMIN_ORIGIN }, { ADMIN_PASSWORD_HASH: "your-admin-password" },
    { ADMIN_ORIGIN: "http://test.invalid" }, { ADMIN_ORIGIN: origin + "/" }, { ADMIN_TRUST_PROXY: undefined },
    { ADMIN_PASSWORD_HASH: undefined, ADMIN_PASSWORD: password, JWT_SECRET: secret() }]) {
    const { route } = sandbox({ ...env, ...patch })
    for (const action of ["login", "verify", "logout"]) {
      const res = await route("admin/auth/" + action).POST(request({ username: "admin" }))
      assert.equal(res.status, 503)
      assert.equal((await res.json()).token, undefined)
    }
  }
})

test("cookie login, tampering, unsigned, expired, wrong-role and valid old JWTs, rotation", async () => {
  const env = { ...credentials(), JWT_SECRET: secret() }
  const { route, load } = sandbox(env)
  assert.equal((await route("admin/auth/login").POST(request({ username: "admin", password: secret() }))).status, 401)
  const cookie = await loginCookie(route)
  const verify = cookie => route("admin/auth/verify").POST(request({}, cookie))
  const verified = await verify(cookie)
  assert.equal(verified.status, 200)
  assert.deepEqual(await verified.json(), { valid: true, user: { username: "admin", role: "admin" } })
  assert.equal(load("lib/auth.ts").requireAdmin(request({}, cookie)), null)
  const payload = { username: "admin", role: "admin" }
  const sign = changes => jwt.sign({ ...payload, ...changes }, env.JWT_SECRET, { issuer: "prostoburo-admin" })
  for (const bad of [cookie.slice(-64) + "x", secret(), Buffer.from(JSON.stringify(payload)).toString("base64"),
    sign({ exp: 1 }), sign({}), sign({ role: "user", exp: 4102444800 }), sign({ exp: Math.floor(Date.now()/1000) + 3600 })]) {
    assert.equal((await verify("__Host-admin_session=" + bad)).status, 401)
    const legacy = request({ token: bad }, null, { authorization: "Bearer " + bad })
    assert.equal((await route("admin/auth/verify").POST(legacy)).status, 401)
    assert.equal(load("lib/auth.ts").requireAdmin(legacy).status, 401)
  }
  env.ADMIN_PASSWORD_HASH = await hashPassword(secret())
  assert.equal((await verify(cookie)).status, 401)
  delete env.ADMIN_PASSWORD_HASH
  assert.equal((await verify(cookie)).status, 503)
})

test("public reads work without admin or Supabase settings, writes stay closed", async () => {
  const { route, load } = sandbox()
  for (const name of ["admin/pricing", "calculator/config"]) {
    assert.equal((await route(name).GET()).status, 200, name)
    assert.equal((await route(name).PUT(request({}))).status, 503)
  }
  assert.equal(load("lib/public-supabase.ts").publicSupabase, null)
  assert.equal((await route("newsletter").POST(request({ email: "hello@test.invalid" }))).status, 503)
  assert.equal((await route("reviews").GET(request({}))).status, 200)
})

test("privileged integrations reject absent settings and do not substitute a public key", async () => {
  const env = { ...credentials(), NEXT_PUBLIC_SUPABASE_URL: "https://db.invalid", NEXT_PUBLIC_SUPABASE_ANON_KEY: secret() }
  const { route, load } = sandbox(env)
  const token = await loginCookie(route)
  for (const name of ["admin/checklists", "admin/reviews", "admin/video-reviews", "send-email",
    "send-whatsapp-document", "newsletter/campaigns", "admin/notify-quiz-completion"]) {
    const api = route(name)
    const response = api.GET
      ? await api.GET(new Request(origin + "/api/" + name, { headers: { cookie: token } }))
      : await api.POST(request({}, token))
    assert.equal(response.status, 503, name)
  }
  const readChecklists = () => route("admin/checklists").GET(
    new Request(origin + "/api/admin/checklists", { headers: { cookie: token } }))
  env.SUPABASE_SERVICE_ROLE_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  assert.equal((await readChecklists()).status, 503)
  env.SUPABASE_URL = "not-a-url"
  env.SUPABASE_SERVICE_ROLE_KEY = secret()
  assert.equal((await readChecklists()).status, 503)
  assert.equal((await route("verify-recaptcha").POST(request({ token: secret() }))).status, 503)
})

test("cron rejects missing, blank and invalid credentials before database access", async () => {
  const env = {}
  const { POST } = sandbox(env).route("newsletter/scheduled")
  for (const value of [undefined, " ", "short"]) {
    env.CRON_SECRET = value
    assert.equal((await POST(request({}, null, { authorization: "Bearer " + String(value) }))).status, 503)
  }
  env.CRON_SECRET = secret()
  assert.equal((await POST(request({}, null, { authorization: "Bearer " + secret() }))).status, 401)
  assert.equal((await POST(request({}, null, { authorization: "Bearer " + env.CRON_SECRET }))).status, 503)
})

test("debug flags, malformed login and SMTP failures expose no secrets or fragments", async () => {
  const env = { ...credentials(), DEBUG_ENV: "1", DEBUG_API_ERRORS: "1", EMAIL_USER: "a@test.invalid",
    EMAIL_PASS: secret(), SUPABASE_SERVICE_ROLE_KEY: secret(), SUPABASE_KEY: secret() }
  const { load, logs, route } = sandbox(env)
  await load("instrumentation.ts").register()
  const token = await loginCookie(route)
  const malformed = new Request("https://test.invalid", { method: "POST", headers, body: env.ADMIN_PASSWORD_HASH + "{" })
  const bad = await route("admin/auth/login").POST(malformed)
  assert.equal(bad.status, 400)
  const mail = await route("send-email").POST(request({ to: "b@test.invalid", subject: secret() }, token))
  assert.equal(mail.status, 500)
  const output = JSON.stringify(logs) + await bad.text() + await mail.text()
  for (const value of [...Object.values(env).filter(v => v !== env.CMS_STORAGE_DIR), password, token.slice(-64)].filter(v => v.length >= 32)) {
    assert.ok(!output.includes(value.slice(0, 6)) && !output.includes(value.slice(-6)))
  }
})

test("example contains only empty assignments", () => {
  const lines = fs.readFileSync(path.join(root, "env.example"), "utf8").split(/\r?\n/)
  assert.ok(lines.every(line => !line || line.startsWith("#") || /^[A-Z0-9_]+=$/.test(line)))
  for (const key of ["ADMIN_PASSWORD_HASH", "ADMIN_ORIGIN", "ADMIN_TRUST_PROXY", "WHAPI_TOKEN", "CRON_SECRET", "EMAIL_PASS"]) {
    assert.ok(lines.includes(key + "="))
  }
})

test("page middleware limits the outage to the admin area", () => {
  const { middleware } = sandbox().load("middleware.ts")
  for (const pathname of ["/", "/blog", "/calculator", "/lk", "/contacts", "/login", "/register", "/admin-info"]) {
    assert.equal(middleware({ nextUrl: { pathname } }).status, 200)
  }
  for (const pathname of ["/admin", "/admin/login", "/admin/settings"]) {
    assert.equal(middleware({ nextUrl: { pathname } }).status, 503)
  }
  assert.equal(sandbox(credentials()).load("middleware.ts").middleware({ nextUrl: { pathname: "/admin" } }).status, 200)
})

test("admin client only sends cookies and CSRF header to same-origin API endpoints", () => {
  const token = secret()
  const source = fs.readFileSync(path.join(root, "lib/admin-fetch.ts"), "utf8")
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const client = {}
  const calls = []
  new Function("exports", "window", "localStorage", "fetch", js)(client,
    { location: { origin: "https://site.invalid" } }, { getItem: () => assert.fail("unexpected localStorage read") },
    (url, init) => calls.push({ url, init }))
  for (const path of ["https://other.invalid/api/admin", "//other.invalid/api/", "/outside"]) {
    assert.throws(() => client.adminFetch(path))
  }
  client.adminFetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token } })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.headers.get("authorization"), null)
  assert.equal(calls[0].init.credentials, "same-origin")
  assert.equal(calls[0].init.headers.get("x-admin-csrf"), "1")
  assert.equal(calls[0].init.headers.get("content-type"), "application/json")
  assert.equal(calls[0].init.redirect, "error")
  const body = new FormData()
  client.adminFetch("/api/admin/upload", { method: "POST", body })
  assert.equal(calls[1].init.body, body)
  assert.equal(calls[1].init.headers.has("content-type"), false)
  assert.equal(calls[1].init.headers.get("x-admin-csrf"), "1")
})

test("server logs use only static messages, including debug and error paths", () => {
  const files = ["instrumentation.ts"]
  for (const dir of ["app/api", "lib", "supabase/functions"]) {
    for (const f of fs.readdirSync(path.join(root, dir), { recursive: true })) {
      if (f.endsWith(".ts")) files.push(path.join(dir, f))
    }
  }
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file), "utf8")
    const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
    function check(node) {
      if (ts.isCallExpression(node) && node.expression.getText(sf).startsWith("console.")) {
        assert.ok(node.arguments.every(ts.isStringLiteralLike), file)
      }
      ts.forEachChild(node, check)
    }
    check(sf)
  }
})

test("public coupon redemption and subscriptions do not require admin credentials", async () => {
  const { route } = sandbox({ NEXT_PUBLIC_SUPABASE_URL: "https://db.invalid", SUPABASE_KEY: secret() })
  const req = request({})
  assert.equal((await route("coupons").PUT(req)).status, 400)
  assert.ok(req.bodyUsed)
  assert.equal((await route("newsletter").POST(request({}))).status, 400)
  assert.equal((await route("coupons").GET(request({}))).status, 503)
  assert.equal((await route("newsletter").GET(request({}))).status, 503)
})

test("valid admin credentials allow the handler to validate its input", async () => {
  const env = credentials()
  const { route, load } = sandbox(env)
  const token = await loginCookie(route)
  const req = request({}, token)
  assert.equal((await route("calculator/config").PUT(req)).status, 400)
  assert.ok(req.bodyUsed)
})

test("CSRF blocks login, verify and logout before parsing or revocation; logout rejects replay", async () => {
  const { route } = sandbox(credentials())
  const cookie = await loginCookie(route)
  const other = await loginCookie(route)
  const verify = cookie => route("admin/auth/verify").POST(request({}, cookie))
  for (const action of ["login", "verify", "logout"]) {
    for (const patch of [{ origin: "null" }, { origin: origin + ".evil.invalid" }, { origin: "http://test.invalid" },
      { origin: origin + ":8443" }, { origin: null }, { "x-admin-csrf": null }, { "x-admin-csrf": "0" }]) {
      const req = request({}, cookie)
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) req.headers.delete(key)
        else req.headers.set(key, value)
      }
      const res = await route("admin/auth/" + action).POST(req)
      assert.equal(res.status, 403)
      assert.equal(req.bodyUsed, false)
      assert.equal(res.headers.has("set-cookie"), false)
    }
  }
  assert.equal((await verify(cookie)).status, 200)
  const logout = () => route("admin/auth/logout").POST(request({}, cookie))
  const res = await logout()
  assert.equal(res.status, 204)
  assert.match(res.headers.get("set-cookie"), /^__Host-admin_session=; Path=\/; HttpOnly; SameSite=Strict; Secure; .*Max-Age=0$/)
  assert.equal((await verify(cookie)).status, 401)
  assert.equal((await route("calculator/config").PUT(request({}, cookie))).status, 401)
  assert.equal((await logout()).status, 204)
  assert.equal((await verify(other)).status, 200)
})

test("trusted IP is mandatory, forwarding chains ignored, HTTP rate limit includes Retry-After", async () => {
  const { route } = sandbox(credentials())
  const post = route("admin/auth/login").POST
  for (const ip of ["", "192.0.2.1, 192.0.2.2"]) {
    assert.equal((await post(request({}, null, { "x-real-ip": ip, "x-forwarded-for": "192.0.2.2" }))).status, 503)
  }
  for (let i = 0; i < 5; i++) {
    const res = await post(request({ username: "admin", password: secret() }, null, { "x-forwarded-for": "192.0.2." + i }))
    assert.equal(res.status, 401)
  }
  const limited = await post(request({ username: "admin", password }))
  assert.equal(limited.status, 429)
  assert.ok(Number(limited.headers.get("retry-after")) > 0)
  assert.ok(!limited.headers.has("set-cookie"))
  await loginCookie(route, { "x-real-ip": "192.0.2.3" })
})

test("loopback HTTP is development-only, storage outage leaves public reads available", async () => {
  const local = "http://localhost:3000"
  const env = { ...credentials(), ADMIN_ORIGIN: local, NODE_ENV: "development", ADMIN_TRUST_PROXY: undefined }
  const { route } = sandbox(env)
  const login = () => route("admin/auth/login").POST(new Request(local + "/api/admin/auth/login", {
    method: "POST", headers: { origin: local, "x-admin-csrf": "1" }, body: JSON.stringify({ username: "admin", password }),
  }))
  const res = await login()
  assert.equal(res.status, 200)
  assert.match(res.headers.get("set-cookie"), /^admin_session_local=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Strict; Expires=/)
  env.NODE_ENV = "production"
  assert.equal((await login()).status, 503)
  const broken = sandbox({ ...credentials(), CMS_STORAGE_DIR: path.join(env.CMS_STORAGE_DIR, "missing") })
  for (const action of ["login", "verify", "logout"]) {
    assert.equal((await broken.route("admin/auth/" + action).POST(request({}))).status, 503)
  }
  assert.equal((await broken.route("calculator/config").PUT(request({}))).status, 503)
  assert.equal((await broken.route("calculator/config").GET()).status, 200)
  assert.equal((await broken.route("admin/pricing").GET()).status, 200)
})

test("failed revocation does not clear the cookie or report success; retry revokes it", async () => {
  const env = credentials()
  const { route, load } = sandbox(env)
  const cookie = await loginCookie(route)
  const read = () => load("lib/auth.ts").requireAdmin(new Request(origin + "/api/admin/settings", { headers: { cookie } }))
  const logout = () => route("admin/auth/logout").POST(request({}, cookie))
  assert.equal(read(), null)
  const db = new (require("node:sqlite").DatabaseSync)(path.join(env.CMS_STORAGE_DIR, ".admin-auth", "sessions.sqlite"))
  try {
    db.exec("BEGIN IMMEDIATE")
    const failed = await logout()
    assert.equal(failed.status, 503)
    assert.equal(failed.headers.has("set-cookie"), false)
  } finally { db.close() }
  assert.equal(read(), null)
  assert.equal((await logout()).status, 204)
  assert.equal(read().status, 401)
})

test("legacy storage is only cleared and middleware stays independent of Node auth", () => {
  const matches = []
  for (const dir of ["app", "components", "hooks", "lib"]) {
    for (const name of fs.readdirSync(path.join(root, dir), { recursive: true })) {
      if (!/\.tsx?$/.test(name)) continue
      const source = fs.readFileSync(path.join(root, dir, name), "utf8")
      matches.push(...source.split("\n").filter(line => line.includes("admin_token")))
    }
  }
  assert.equal(matches.length, 1)
  assert.ok(matches[0].includes('localStorage.removeItem("admin_token")'))
  for (const file of ["middleware.ts", "lib/server-config.ts"]) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), "utf8"), /node:sqlite|admin-session-store|lib\/auth/)
  }
})
