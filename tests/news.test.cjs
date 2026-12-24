const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const os = require("node:os")
const ts = require("typescript")

function load(name, deps = {}) {
  const file = path.join(__dirname, "..", "lib", name + ".ts")
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const exports = {}
  new Function("require", "exports", js)(id => deps[id] || require(id), exports)
  return exports
}

const store = load("cms-storage")
const news = load("news", { "./cms-storage": store, "./news-fields": load("news-fields") })
function temp(t) {
  const old = process.env.CMS_STORAGE_DIR
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pb-news-"))
  process.env.CMS_STORAGE_DIR = dir
  t.after(() => {
    if (old === undefined) delete process.env.CMS_STORAGE_DIR
    else process.env.CMS_STORAGE_DIR = old
    fs.rmSync(dir, { recursive: true, force: true })
  })
  return dir
}
const post = { slug: "test-ip", title: "Тест", summary: "ИП", body: "Отчётность", topic: "Налоги",
  service: "services", source: "https://example.org/" }

test("private draft, publish, private revision, withdraw", async t => {
  temp(t)
  assert.deepEqual(await news.getAllPosts(), [])
  await news.editNews({ revision: 0, action: "create", post })
  assert.equal(await news.getPostBySlug(post.slug), undefined)
  await news.editNews({ revision: 1, action: "publish", post })
  const live = await news.getPostBySlug(post.slug)
  assert.equal(live.title, post.title)
  const update = { ...post, title: "Правки" }
  await news.editNews({ revision: 2, action: "save", post: update })
  assert.deepEqual(await news.getPostBySlug(post.slug), live)
  await news.editNews({ revision: 3, action: "publish", post: update })
  assert.equal((await news.getPostBySlug(post.slug)).publishedAt, live.publishedAt)
  await news.editNews({ revision: 4, action: "withdraw", post: update })
  assert.deepEqual(await news.getAllPosts(), [])
  assert.equal((await news.readEdition()).posts[0].draft.title, update.title)
})

test("duplicate slug, invalid fields, stale writes and missing source", async t => {
  temp(t)
  for (const bad of [{ slug: "../bad" }, { source: "javascript:alert(1)" }, { live: true }])
    assert.ok((await news.editNews({ revision: 0, action: "create", post: { ...post, ...bad } })).error)
  await news.editNews({ revision: 0, action: "create", post })
  assert.ok((await news.editNews({ revision: 1, action: "create", post })).error)
  assert.ok((await news.editNews({ revision: 0, action: "publish", post })).error)
  assert.ok((await news.editNews({ revision: 1, action: "publish", post: { ...post, source: "" } })).error)
  assert.equal((await news.readEdition()).revision, 1)
})

test("concurrent saves and damaged file", async t => {
  const dir = temp(t)
  const create = () => news.editNews({ revision: 0, action: "create", post })
  const results = await Promise.all([create(), create()])
  assert.equal(results.filter(x => x.revision === 1).length, 1)
  const file = path.join(dir, "news.json")
  fs.writeFileSync(file, "{")
  await assert.rejects(create())
  assert.equal(fs.readFileSync(file, "utf8"), "{")
})

test("search, topic and pagination", () => {
  const list = Array(10).fill(post)
  assert.equal(news.selectPosts(list, "ОТЧЕТ", "Налоги", "2").items.length, 1)
  assert.equal(news.selectPosts(list, "", "Право", "1").items.length, 0)
  assert.equal(news.selectPosts(list, "", "", "-1").items.length, 9)
})

test("missing sections use in-memory defaults, stored sections remain authoritative", async t => {
  const dir = temp(t)
  t.mock.method(process, "cwd", () => dir)
  const visibility = load("visibility-store", { "@/lib/cms-storage": store })
  const file = path.join(dir, "homepage-sections.json")
  const missing = await visibility.getHomepageSectionsConfig()
  assert.equal(missing.diagnostics.source, "default")
  assert.deepEqual(missing.config, visibility.DEFAULT_HOMEPAGE_SECTIONS)
  assert.equal(fs.existsSync(file), false)
  const config = '{"news":{"desktop":"draft","mobile":"published"},"hero":"draft"}'
  fs.writeFileSync(file, config)
  const saved = await visibility.getHomepageSectionsConfig()
  assert.equal(saved.diagnostics.source, "stored")
  assert.deepEqual(saved.config.news, { desktop: "draft", mobile: "published" })
  assert.equal(saved.config.hero.mobile, "draft")
  assert.equal(fs.readFileSync(file, "utf8"), config)
})

test("invalid sections and I/O errors never fall back to defaults or legacy data", async t => {
  const dir = temp(t)
  const file = path.join(dir, "homepage-sections.json")
  const visibility = load("visibility-store", { "@/lib/cms-storage": store })
  for (const raw of ["{", "null", "[]", '{"news":"invalid"}', '{"news":{"mobile":"draft"}}']) {
    fs.writeFileSync(file, raw)
    await assert.rejects(visibility.getHomepageSectionsConfig())
    assert.equal(fs.readFileSync(file, "utf8"), raw)
  }
  const denied = load("visibility-store", { "@/lib/cms-storage": {
    ...store, readCmsJson: async () => { throw Object.assign(new Error("denied"), { code: "EACCES" }) },
  } })
  await assert.rejects(denied.getHomepageSectionsConfig(), { code: "EACCES" })
})

const fields = load("news-fields")

test("local covers reject unsafe paths and stay private until published", async t => {
  temp(t)
  for (const cover of ["//host/a.svg", "https://host/a.png", "/news/covers/../a.jpg",
    "/news/covers/%2ea.jpg", "/news/covers/a.png?x", "/news/covers/a.svg#x",
    "/news/covers/a\\b.png", "/uploads/a.png", "/news/covers/a.html", "/news/covers/a.png\n"]) {
    assert.ok((await news.editNews({ revision: 0, action: "create", post: { ...post, cover } })).error, cover)
  }
  await news.editNews({ revision: 0, action: "create", post })
  await news.editNews({ revision: 1, action: "publish", post })
  const custom = { ...post, cover: "/news/covers/report_1-2.webp" }
  await news.editNews({ revision: 2, action: "save", post: custom })
  assert.equal((await news.getPostBySlug(post.slug)).cover, undefined)
  await news.editNews({ revision: 3, action: "publish", post: custom })
  assert.equal((await news.getPostBySlug(post.slug)).cover, custom.cover)
  await news.editNews({ revision: 4, action: "publish", post: { ...post, cover: "" } })
  assert.equal((await news.getPostBySlug(post.slug)).cover, "")
})

test("reading time counts Russian words and excludes Markdown link targets", () => {
  assert.equal(fields.readingMinutes(""), 1)
  const text = "из-за ".repeat(199) + "[ФНС](https://example.org/a)"
  assert.equal(fields.readingMinutes(text), 1)
  assert.equal(fields.readingMinutes(text + " ещё"), 2)
})

test("related articles prefer same topic, preserve recency and exclude current", () => {
  const other = { ...post, slug: "other", topic: "Кадры" }
  const same = { ...post, slug: "same" }
  assert.deepEqual(fields.relatedPosts([other, post, same, { ...other, slug: "old" }], post), [same, other])
  assert.deepEqual(fields.relatedPosts([post], post), [])
})

test("cards render one native link each, long Cyrillic titles and both local image formats", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  function component(name, deps = {}) {
    const file = path.join(__dirname, "..", "components", name + ".tsx")
    const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
      fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true, target: ts.ScriptTarget.ES2022 }
    }).outputText
    const exports = {}
    const modules = { "@/lib/news-fields": fields, "./news.module.css": {}, ...deps }
    new Function("require", "exports", js)(id => modules[id] || require(id), exports)
    return exports
  }
  const { NewsGrid } = component("news-card", { "./news-cover": component("news-cover") })
  const seen = new Set()
  for (const topic of fields.topics) {
    const title = "Я".repeat(160)
    const posts = [1, 2, 3].map(i => ({ ...post, topic, slug: "post-" + i, title,
      summary: "Ё".repeat(400), publishedAt: "2026-12-23T00:00:00Z" }))
    const html = renderToStaticMarkup(React.createElement(NewsGrid, { posts, heading: "h3" }))
    assert.equal(html.match(/<a /g).length, 3)
    assert.equal(html.match(/<h3/g).length, 3)
    assert.ok(html.includes(title))
    for (const [, src] of html.matchAll(/<img [^>]*src="([^"]+)"/g)) {
      assert.match(src, /^\/news\/[a-z-]+\.svg$/)
      assert.ok(fs.existsSync(path.join(__dirname, "..", "public", src)))
      seen.add(src)
    }
  }
  assert.equal(seen.size, 10)
})
