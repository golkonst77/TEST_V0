// Run after next build in an isolated copy. No existing CMS files are used.
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const http = require("node:http")
const { once } = require("node:events")

async function run() {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "pb-structure-"))
  const file = path.join(dir, "homepage-sections.json")
  const config = fs.readFileSync("config/structure-001/homepage-sections.json", "utf8")
  fs.writeFileSync(file, config)
  process.env.NODE_ENV = "production"
  process.env.CMS_STORAGE_DIR = dir
  const password = require("node:crypto").randomBytes(24).toString("hex")
  const origin = "https://structure.invalid"
  Object.assign(process.env, {
    ADMIN_USERNAME: "admin", ADMIN_PASSWORD_HASH: await require("../lib/admin-password.cjs").hashPassword(password),
    ADMIN_ORIGIN: origin, ADMIN_TRUST_PROXY: "1", UPLOADS_DIR: path.join(dir, "uploads"),
  })
  const app = require("next")({ dev: false, hostname: "127.0.0.1" })
  const server = http.createServer(app.getRequestHandler())
  try {
    await app.prepare()
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    const url = "http://127.0.0.1:" + server.address().port
    const order = "hero services pricing calculator trust team reviews news faq contacts".split(" ")
    const known = Object.keys(JSON.parse(config))
    for (const mobile of ["?0", "?1"]) {
      const response = await fetch(url, { headers: { "sec-ch-ua-mobile": mobile } })
      assert.equal(response.status, 200)
      const html = (await response.text()).split('<main id="home-page"')[1].split("</main>")[0]
      const ids = Array.from(html.matchAll(/ id="([^"]+)"/g), match => match[1]).filter(id => known.includes(id))
      console.log(mobile, ids.join(" "))
      assert.deepEqual(ids, order)
    }
    const team = url + "/api/team"
    assert.deepEqual(await (await fetch(team)).json(), { members: [] })
    assert.equal(fs.existsSync(path.join(dir, "team.json")), false)
    const fields = { name: "A", position: "B", skills: "C", photo: "" }
    const admin = url + "/api/admin/team"
    assert.equal((await fetch(admin)).status, 401)
    const headers = { origin, "x-admin-csrf": "1", "x-real-ip": "127.0.0.1", "content-type": "application/json" }
    const login = await fetch(url + "/api/admin/auth/login", {
      method: "POST", headers, body: JSON.stringify({ username: "admin", password }),
    })
    assert.equal(login.status, 200)
    headers.cookie = login.headers.get("set-cookie").split(";")[0]
    const cards = { members: [
      { ...fields, order: 0, visible: false, name: "hidden" }, { ...fields, order: 1, visible: true },
    ] }
    const save = body => fetch(admin, { method: "PUT", headers, body: JSON.stringify(body) })
    assert.equal((await save(cards)).status, 200)
    assert.equal((await save({ members: [{ ...cards.members[0], photo: "https://example.org/a.png" }] })).status, 400)
    assert.deepEqual(await (await fetch(admin, { headers })).json(), cards)
    assert.deepEqual(await (await fetch(team)).json(), { members: [fields] })
    assert.equal(fs.readFileSync(file, "utf8"), config)
    const hidden = JSON.parse(config)
    hidden.team = { desktop: "draft", mobile: "draft" }
    fs.writeFileSync(file, JSON.stringify(hidden))
    assert.deepEqual(await (await fetch(team)).json(), { members: [] })
  } finally {
    server.close()
    await app.close()
    // SECURITY-004 closes SQLite on exit. Windows keeps the session file locked until then.
    process.once("exit", () => fs.rmSync(dir, { recursive: true, force: true }))
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
