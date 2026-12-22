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
const credentials = () => ({ ADMIN_PASSWORD: secret(), JWT_SECRET: secret() })
const compiled = new Map()

function sandbox(env = {}) {
  const logs = []
  const cache = new Map()
  const capture = (...args) => logs.push(args)
  const blocked = () => { throw new Error("Unexpected external call") }
  const mocks = {
    "node:crypto": require("node:crypto"), path, jsonwebtoken: jwt,
    "next/server": { NextResponse: class extends Response { static next() { return new Response() } } },
    "@supabase/supabase-js": { createClient: blocked },
    "@/lib/cms-storage": {
      readCmsJsonStrict: async () => ({ data: { plans: [], services: [] }, path: "/fake" }),
      readCmsJsonOrInit: async (_, data) => ({ data, path: "/fake", source: "initialized" }),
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
      compiled.set(file, new Function("exports", "require", "process", "console", "fetch", js))
    }
    const api = {}
    const resolve = name => {
      if (name === "@/lib/auth") return load("lib/auth.ts")
      if (name.endsWith("/server-config")) return load("lib/server-config.ts")
      return mocks[name] ?? {}
    }
    compiled.get(file)(api, resolve, { env, cwd: () => "/fake" },
      { log: capture, warn: capture, error: capture }, blocked)
    cache.set(file, api)
    return api
  }
  return { load, logs, route: name => load("app/api/" + name + "/route.ts") }
}

const request = (body, token) => new Request("https://test.invalid/api", {
  method: "POST", body: JSON.stringify(body),
  headers: token ? { authorization: "Bearer " + token } : {},
})

test("all admin handlers fail closed before processing input, except public pricing GET", async () => {
  const files = fs.readdirSync(path.join(root, "app/api/admin"), { recursive: true })
  for (const file of files.filter(f => f.endsWith("route.ts"))) {
    const name = "admin/" + path.dirname(file).replaceAll("\\", "/")
    for (const env of [{}, credentials()]) {
      const api = sandbox(env).route(name)
      for (const [method, handle] of Object.entries(api)) {
        if (typeof handle !== "function" || (name === "admin/pricing" && method === "GET")) continue
        if (env.JWT_SECRET && name.startsWith("admin/auth/")) continue
        const req = request({})
        const res = await handle(req, { params: { id: "1" } })
        assert.equal(res.status, env.JWT_SECRET ? 401 : 503, name + " " + method)
        assert.equal(req.bodyUsed, false)
      }
    }
  }
})

test("missing, blank, weak, identical and placeholder credentials disable login and verification", async () => {
  const env = credentials()
  for (const patch of [{ ADMIN_PASSWORD: undefined }, { JWT_SECRET: undefined }, { ADMIN_PASSWORD: "  " },
    { JWT_SECRET: "x".repeat(40) }, { ADMIN_PASSWORD: "short" }, { JWT_SECRET: "short" },
    { JWT_SECRET: env.ADMIN_PASSWORD }, { ADMIN_PASSWORD: "your-admin-password" }]) {
    const { route } = sandbox({ ...env, ...patch })
    for (const action of ["login", "verify"]) {
      const res = await route("admin/auth/" + action).POST(request({ username: "admin" }))
      assert.equal(res.status, 503)
      assert.equal((await res.json()).token, undefined)
    }
  }
})

test("signed login, rejection of tampering, unsigned legacy tokens, expiry, wrong role and rotation", async () => {
  const env = credentials()
  const { route, load } = sandbox(env)
  const login = password => route("admin/auth/login").POST(request({ username: "admin", password }))
  assert.equal((await login(secret())).status, 401)
  const res = await login(env.ADMIN_PASSWORD)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get("cache-control"), "no-store")
  const { token } = await res.json()
  const verify = token => route("admin/auth/verify").POST(request({ token }))
  assert.equal((await verify(token)).status, 200)
  assert.ok(load("lib/auth.ts").isAuthenticated(request({}, token)))
  const payload = { username: "admin", role: "admin" }
  const sign = changes => jwt.sign({ ...payload, ...changes }, env.JWT_SECRET, { issuer: "prostoburo-admin" })
  for (const bad of [token + "x", Buffer.from(JSON.stringify(payload)).toString("base64"),
    sign({ exp: 1 }), sign({}), sign({ role: "user", exp: 4102444800 })]) {
    assert.equal((await verify(bad)).status, 401)
  }
  env.JWT_SECRET = secret()
  assert.equal((await verify(token)).status, 401)
  delete env.ADMIN_PASSWORD
  assert.equal((await verify(token)).status, 503)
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
  const token = load("lib/auth.ts").login("admin", env.ADMIN_PASSWORD)
  for (const name of ["admin/checklists", "admin/reviews", "admin/video-reviews", "send-email",
    "send-whatsapp-document", "newsletter/campaigns", "admin/notify-quiz-completion"]) {
    const api = route(name)
    assert.equal((await (api.GET || api.POST)(request({}, token))).status, 503, name)
  }
  env.SUPABASE_SERVICE_ROLE_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  assert.equal((await route("admin/checklists").GET(request({}, token))).status, 503)
  env.SUPABASE_URL = "not-a-url"
  env.SUPABASE_SERVICE_ROLE_KEY = secret()
  assert.equal((await route("admin/checklists").GET(request({}, token))).status, 503)
  assert.equal((await route("verify-recaptcha").POST(request({ token: secret() }))).status, 503)
})

test("cron rejects missing, blank and invalid credentials before database access", async () => {
  const env = {}
  const { POST } = sandbox(env).route("newsletter/scheduled")
  for (const value of [undefined, " ", "short"]) {
    env.CRON_SECRET = value
    assert.equal((await POST(request({}, String(value)))).status, 503)
  }
  env.CRON_SECRET = secret()
  assert.equal((await POST(request({}, secret()))).status, 401)
  assert.equal((await POST(request({}, env.CRON_SECRET))).status, 503)
})

test("debug flags, malformed login and SMTP failures expose no secrets or fragments", async () => {
  const env = { ...credentials(), DEBUG_ENV: "1", DEBUG_API_ERRORS: "1", EMAIL_USER: "a@test.invalid",
    EMAIL_PASS: secret(), SUPABASE_SERVICE_ROLE_KEY: secret(), SUPABASE_KEY: secret() }
  const { load, logs, route } = sandbox(env)
  await load("instrumentation.ts").register()
  const token = load("lib/auth.ts").login("admin", env.ADMIN_PASSWORD)
  const malformed = new Request("https://test.invalid", { method: "POST", body: env.JWT_SECRET + "{" })
  const bad = await route("admin/auth/login").POST(malformed)
  const mail = await route("send-email").POST(request({ to: "b@test.invalid", subject: secret() }, token))
  assert.equal(mail.status, 500)
  const output = JSON.stringify(logs) + await bad.text() + await mail.text()
  for (const value of [...Object.values(env), token].filter(v => v.length >= 32)) {
    assert.ok(!output.includes(value.slice(0, 6)) && !output.includes(value.slice(-6)))
  }
})

test("example contains only empty assignments", () => {
  const lines = fs.readFileSync(path.join(root, "env.example"), "utf8").split(/\r?\n/)
  assert.ok(lines.every(line => !line || line.startsWith("#") || /^[A-Z0-9_]+=$/.test(line)))
  for (const key of ["ADMIN_PASSWORD", "JWT_SECRET", "WHAPI_TOKEN", "CRON_SECRET", "EMAIL_PASS"]) {
    assert.ok(lines.includes(key + "="))
  }
})

test("page middleware limits the outage to the admin area", () => {
  const { middleware } = sandbox().load("middleware.ts")
  for (const pathname of ["/", "/blog", "/login", "/register", "/admin-info"]) {
    assert.equal(middleware({ nextUrl: { pathname } }).status, 200)
  }
  for (const pathname of ["/admin", "/admin/login", "/admin/settings"]) {
    assert.equal(middleware({ nextUrl: { pathname } }).status, 503)
  }
  assert.equal(sandbox(credentials()).load("middleware.ts").middleware({ nextUrl: { pathname: "/admin" } }).status, 200)
})

test("admin client only sends the token to same-origin API endpoints", () => {
  const token = secret()
  const source = fs.readFileSync(path.join(root, "lib/admin-fetch.ts"), "utf8")
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  const client = {}
  const calls = []
  new Function("exports", "window", "localStorage", "fetch", js)(client,
    { location: { origin: "https://site.invalid" } }, { getItem: () => token },
    (url, init) => calls.push({ url, init }))
  for (const path of ["https://other.invalid/api/admin", "//other.invalid/api/", "/outside"]) {
    assert.throws(() => client.adminFetch(path))
  }
  client.adminFetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" } })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.headers.get("authorization"), "Bearer " + token)
  assert.equal(calls[0].init.headers.get("content-type"), "application/json")
  assert.equal(calls[0].init.redirect, "error")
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
  const token = load("lib/auth.ts").login("admin", env.ADMIN_PASSWORD)
  const req = request({}, token)
  assert.equal((await route("calculator/config").PUT(req)).status, 400)
  assert.ok(req.bodyUsed)
})
