// node --test --test-isolation=none tests/security-002.test.cjs tests/security-003.test.cjs
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { tmpdir } = require("node:os")
const { createHash, randomBytes } = require("node:crypto")
const { DatabaseSync } = require("node:sqlite")
const { Readable } = require("node:stream")
const ts = require("typescript")
const { hashPassword, verifyPassword, validHash } = require("../lib/admin-password.cjs")

const file = require.resolve("../lib/admin-session-store.ts")
const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText
const api = {}
new Function("exports", "require", js)(api, require("node:module").createRequire(file))
const password = randomBytes(24).toString("hex")
const hash = hashPassword(password)
const ip = "192.0.2.1"
const windowMs = 900000

async function fixture(t) {
  const root = fs.mkdtempSync(path.join(tmpdir(), "admin-test-"))
  const stores = new Set()
  t.after(() => {
    for (const store of stores) store.close()
    fs.rmSync(root, { recursive: true, force: true })
  })
  const env = { CMS_STORAGE_DIR: root, ADMIN_PASSWORD_HASH: await hash }
  const context = {
    env, now: 1700000000000,
    file: path.join(root, ".admin-auth", "sessions.sqlite"),
    open(patch = {}) {
      const store = api.openAdminSessions({ ...env, ...patch }, () => context.now)
      assert.ok(store.login)
      stores.add(store)
      return store
    },
    close(store) {
      store.close()
      stores.delete(store)
    },
  }
  return context
}

test("scrypt uses independent salts, strict encoding and bounded input", async () => {
  const value = await hash
  assert.notEqual(await hashPassword(password), value)
  assert.ok(await verifyPassword(password, value))
  assert.equal(await verifyPassword("incorrect", value), false)
  for (const bad of [null, "", value + "\n", value.replace("16384", "99999999"), value.slice(1)]) {
    assert.equal(validHash(bad), false)
    assert.equal(await verifyPassword(password, bad), false)
  }
  for (const bad of ["short", "your-admin-password", "a".repeat(12), password.repeat(25)]) {
    await assert.rejects(hashPassword(bad))
  }
})

test("hash CLI reads stdin, emits only the hash and refuses arguments", async () => {
  const script = require.resolve("../scripts/hash-admin-password.cjs")
  const execute = new Function("require", "process", "console", fs.readFileSync(script, "utf8"))
  const run = (...args) => new Promise(resolve => {
    const proc = { argv: ["node", script, ...args], stdin: Readable.from([password + "\n"]) }
    execute(require("node:module").createRequire(script), proc, {
      log: stdout => resolve({ status: 0, stdout, stderr: "" }),
      error: stderr => resolve({ status: 1, stdout: "", stderr }),
    })
  })
  const result = await run()
  assert.equal(result.status, 0)
  assert.equal(result.stderr, "")
  assert.ok(await verifyPassword(password, result.stdout.trim()))
  const rejected = await run("ignored")
  assert.equal(rejected.status, 1)
  assert.equal(rejected.stdout, "")
  assert.ok(!rejected.stderr.includes(password))
})

test("restart, digest-only storage, individual revocation and fixed 24h expiry", async t => {
  const ctx = await fixture(t)
  const first = ctx.open()
  const a = await first.login("admin", password, ip)
  const b = await first.login("admin", password, ip)
  assert.equal(a.status, 200)
  assert.equal(b.status, 200)
  assert.match(a.token, /^[a-f0-9]{64}$/)
  assert.notEqual(a.token, b.token)
  assert.equal(a.expires, ctx.now + 86400000)
  ctx.close(first)
  const bytes = fs.readFileSync(ctx.file)
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(ctx.file).mode & 0o077, 0)
    assert.equal(fs.statSync(path.dirname(ctx.file)).mode & 0o077, 0)
  }
  for (const secret of [password, await hash, a.token, b.token]) assert.ok(!bytes.includes(secret))
  assert.ok(bytes.includes(createHash("sha256").update(a.token).digest("hex")))
  const second = ctx.open()
  assert.equal(second.verify(a.token).status, 200)
  for (const bad of [undefined, {}, "old.jwt.value", "0".repeat(64)]) assert.equal(second.verify(bad).status, 401)
  assert.equal(second.revoke(a.token).status, 204)
  assert.equal(second.verify(a.token).status, 401)
  ctx.now = b.expires - 1
  assert.equal(second.verify(b.token).status, 200)
  ctx.now++
  assert.equal(second.verify(b.token).status, 401)
  await second.login("admin", "", ip)
  const db = new DatabaseSync(ctx.file)
  try { assert.equal(db.prepare("SELECT count(*) AS n FROM sessions").get().n, 0) }
  finally { db.close() }
})

test("credential rotation removes all sessions, including after rollback, and stops stale login", async t => {
  const ctx = await fixture(t)
  const old = ctx.open()
  const a = await old.login("admin", password, ip)
  const b = await old.login("admin", password, ip)
  assert.equal(old.verify(a.token).status, 200)
  assert.equal(old.verify(b.token).status, 200)
  const next = randomBytes(24).toString("hex")
  const patch = { ADMIN_PASSWORD_HASH: await hashPassword(next) }
  const pending = old.login("admin", password, ip)
  const current = ctx.open(patch)
  assert.equal((await pending).status, 503)
  for (const token of [a.token, b.token]) {
    assert.equal(current.verify(token).status, 401)
    assert.equal(old.verify(token).status, 401)
  }
  assert.equal((await current.login("admin", password, ip)).status, 401)
  const c = await current.login("admin", next, ip)
  assert.equal(c.status, 200)
  assert.equal(ctx.open({ ...patch, ADMIN_USERNAME: "other" }).verify(c.token).status, 401)
  assert.equal(ctx.open().verify(a.token).status, 401)
})

test("rolling IP limit survives restart and cannot be exceeded by concurrent checks", async t => {
  const ctx = await fixture(t)
  const store = ctx.open()
  assert.equal((await store.login("wrong", password, ip)).status, 401)
  ctx.now += 1234
  for (let i = 0; i < 3; i++) assert.equal((await store.login("admin", "bad", ip)).status, 401)
  ctx.close(store)
  const a = ctx.open()
  const b = ctx.open()
  const results = await Promise.all([a.login("admin", "bad", ip), b.login("admin", password, "::ffff:c000:201")])
  assert.deepEqual(results.map(r => r.status), [401, 429])
  assert.equal(results[1].retryAfter, 899)
  assert.equal((await a.login("admin", password, "2001:db8::1")).status, 200)
  ctx.now += windowMs - 1234
  for (let i = 0; i < 2; i++) assert.equal((await b.login("admin", password, ip)).status, 200)
})

test("global limit and bounded scrypt concurrency", async t => {
  const ctx = await fixture(t)
  const store = ctx.open()
  const burst = await Promise.all([1, 2, 3].map(i => store.login("admin", "bad", "192.0.2." + i)))
  assert.deepEqual(burst.map(r => r.status), [401, 401, 429])
  assert.equal(burst[2].retryAfter, 1)
  for (let i = 3; i <= 50; i++) assert.equal((await store.login("admin", null, "192.0.2." + i)).status, 401)
  assert.deepEqual(await store.login("admin", password, "198.51.100.1"), { status: 429, retryAfter: 900 })
  ctx.now += windowMs
  assert.equal((await store.login("admin", password, ip)).status, 200)
})

test("bad configuration, unavailable storage, invalid IP and locked writes fail closed", async t => {
  const ctx = await fixture(t)
  for (const patch of [{ ADMIN_PASSWORD_HASH: undefined, ADMIN_PASSWORD: password }, { ADMIN_PASSWORD_HASH: "bad" },
    { CMS_STORAGE_DIR: "" }, { CMS_STORAGE_DIR: path.join(ctx.env.CMS_STORAGE_DIR, "missing") }]) {
    assert.deepEqual(api.openAdminSessions({ ...ctx.env, ...patch }), { status: 503 })
  }
  assert.ok(!fs.existsSync(ctx.file))
  const publicDir = path.join(ctx.env.CMS_STORAGE_DIR, "public")
  fs.mkdirSync(publicDir)
  assert.deepEqual(api.openAdminSessions({ ...ctx.env, CMS_STORAGE_DIR: publicDir }), { status: 503 })
  assert.deepEqual(fs.readdirSync(publicDir), [])
  const store = ctx.open()
  assert.equal((await store.login("admin", password, ip + ", 127.0.0.1")).status, 503)
  const db = new DatabaseSync(ctx.file)
  try {
    db.exec("BEGIN IMMEDIATE")
    assert.equal((await store.login("admin", password, ip)).status, 503)
  } finally { db.close() }
  const result = await store.login("admin", password, ip)
  assert.equal(result.status, 200)
  ctx.close(store)
  assert.equal(store.verify(result.token).status, 503)
  assert.equal(store.revoke(result.token).status, 503)
})
