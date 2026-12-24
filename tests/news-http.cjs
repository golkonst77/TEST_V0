// Run with node tests/news-http.cjs after next build in an isolated checkout.
const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const http = require("node:http")
const { once } = require("node:events")

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pb-news-http-"))
  process.env.CMS_STORAGE_DIR = dir
  process.env.NODE_ENV = "production"
  const app = require("next")({ dev: false, hostname: "127.0.0.1" })
  const server = http.createServer(app.getRequestHandler())
  const sections = path.join(dir, "homepage-sections.json")
  const config = '{"news":{"desktop":"draft","mobile":"published"}}'
  const posts = Array.from({ length: 11 }, (_, i) => {
    const draft = { slug: "item-" + i, title: "title-" + i, body: "body-" + i,
      summary: "summary-" + i, source: "", topic: "Новости бюро", service: "services" }
    const date = new Date(2026, 0, i + 1).toISOString()
    return { draft, live: i ? { ...draft, publishedAt: date, updatedAt: date } : null }
  })
  const save = () => fs.writeFileSync(path.join(dir, "news.json"), JSON.stringify({ revision: 1, posts }))
  const failures = []
  async function check(url, status, verify = () => {}, method = "GET") {
    const res = await fetch("http://127.0.0.1:" + server.address().port + url, { redirect: "manual", method })
    const body = await res.text()
    console.log(method, url, res.status, body.match(/<link rel="canonical" href="([^"]+)/)?.[1] || "")
    try {
      assert.equal(res.status, status)
      verify(body, res.headers)
    } catch (e) {
      failures.push(method + " " + url + " " + e.message.slice(0, 100))
    }
  }
  try {
    save()
    fs.writeFileSync(sections, config)
    await app.prepare()
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    await check("/blog/missing", 404)
    await check("/blog/item-0", 404, html => assert.doesNotMatch(html, /(title|summary|body)-0/))
    await check("/blog/item-10", 200, html => {
      assert.match(html, /body-10/)
      assert.match(html, /мин на чтение/)
      assert.match(html, /\/news\/bureau-wide\.svg/)
      assert.match(html, /href="\/blog\/item-9"/)
      assert.doesNotMatch(html, /body-9/)
    })
    await check("/blog", 200, html => {
      assert.equal((html.match(/<article\b/g) || []).length, 9)
      assert.doesNotMatch(html, /body-10/)
    })
    await check("/blog?page=2", 200, html => assert.match(html, /rel="canonical" href="https:\/\/prostoburo.com\/blog\?page=2"/))
    for (const page of ["999", "-1", "abc", "0", "1.5", "02", "", "2&page=1"])
      await check("/blog?page=" + page, 404)
    await check("/blog?page=1", 307, (_, headers) => assert.equal(headers.get("location"), "/blog"))
    await check("/blog?q=title", 200, html => assert.match(html, /name="robots" content="noindex/))
    await check("/api/news", 200, body => {
      const cards = JSON.parse(body).posts
      assert.deepEqual(cards.map(p => p.slug), ["item-10", "item-9", "item-8"])
      assert.ok(cards.every(p => !("body" in p)))
    })
    for (const url of ["/blog/rss.xml", "/blog/sitemap.xml"]) {
      await check(url, 200, xml => {
        assert.match(xml, /blog\/item-10/)
        assert.doesNotMatch(xml, /blog\/item-0/)
      })
    }
    posts[10].live = null
    save()
    await check("/blog/item-10", 404, html => assert.doesNotMatch(html, /(title|summary|body)-10/))
    await check("/blog/item-10", 404, undefined, "HEAD")
    await check("/blog?page=2", 404)
    await check("/api/homepage-sections", 200, body => assert.equal(JSON.parse(body).news.desktop, "draft"))
    assert.equal(fs.readFileSync(sections, "utf8"), config)
    fs.unlinkSync(sections)
    for (const url of ["/", "/blog", "/blog/item-1", "/api/homepage-sections"]) await check(url, 200)
    assert.equal(fs.existsSync(sections), false)
    fs.writeFileSync(sections, "{broken")
    await check("/api/homepage-sections", 500)
    assert.equal(fs.readFileSync(sections, "utf8"), "{broken")
    assert.deepEqual(failures, [])
  } finally {
    server.close()
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
