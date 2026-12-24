const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const ts = require("typescript")

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8")
function load(file, deps = {}) {
  const js = ts.transpileModule(read(file), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const exports = {}
  new Function("require", "exports", js)(id => deps[id] ?? require(id), exports)
  return exports
}

const registry = load("lib/homepage-sections.ts")
const { navigationItems, visibleSections, sections, fittingCount } = registry
const { DEFAULT_HOMEPAGE_SECTIONS: defaults } = load("lib/visibility-store.ts", { "@/lib/cms-storage": {} })
const all = { ...defaults, team: { desktop: "published", mobile: "published" } }
const expected = "services pricing calculator reviews news contacts about guarantees technologies ai-documents trust team cases case-detailed comparison faq".split(" ")
const pageOrder = "about guarantees services technologies ai-documents pricing calculator trust team cases case-detailed comparison reviews news faq contacts".split(" ")
const keys = items => items.map(item => item.key)
const on = { desktop: "published", mobile: "published" }
const off = { desktop: "draft", mobile: "draft" }

test("CMS keys, homepage order and navigation are consistent and unique", () => {
  assert.deepEqual(keys(sections).sort(), Object.keys(defaults).sort())
  for (const device of ["desktop", "mobile"]) {
    const items = navigationItems(all, device)
    assert.deepEqual(keys(items), expected)
    assert.equal(new Set(items.map(item => item.href)).size, expected.length)
    assert.deepEqual(keys(visibleSections(all, device)).filter(k => !["hero", "cta-final"].includes(k)), pageOrder)
    assert.deepEqual(navigationItems({ hero: on, "cta-final": on, "risk-blob": on, "ausn-blob": on, unknown: on }, device), [])
  }
})

test("desktop and mobile change independently for each link, tablet follows desktop", () => {
  for (const key of expected) {
    const config = { [key]: { desktop: "published", mobile: "draft" } }
    for (const device of ["desktop", "tablet"]) assert.deepEqual(keys(navigationItems(config, device)), [key])
    assert.deepEqual(navigationItems(config, "mobile"), [])
    config[key] = { desktop: "draft", mobile: "published" }
    assert.deepEqual(navigationItems(config, "desktop"), [])
    assert.deepEqual(keys(navigationItems(config, "mobile")), [key])
  }
})

test("about and guarantees render independently", () => {
  for (const about of [on, off]) for (const guarantees of [on, off]) {
    const config = { about, guarantees }
    const result = Object.keys(config).filter(k => config[k] === on)
    assert.deepEqual(keys(visibleSections(config, "desktop")), result)
    assert.deepEqual(keys(navigationItems(config, "desktop")), result)
  }
})

test("each root-relative link resolves to the corresponding section or blog", () => {
  const files = { trust: "trust-section", about: "guarantees", pricing: "pricing-section",
    cases: "cases-section", "case-detailed": "case-detailed-section", comparison: "comparison-section" }
  for (const { key, href } of navigationItems(all, "desktop")) {
    if (key === "news") {
      assert.equal(href, "/blog")
      assert.ok(read("app/blog/page.tsx"))
      continue
    }
    assert.equal(new URL(href, "https://example.org/blog/post").href, "https://example.org/#" + key)
    const source = read("components/" + (files[key] || key) + ".tsx")
    assert.match(source, new RegExp('<section\\b[^>]*\\bid="' + key + '"'))
  }
})

test("fitting links reserve the measured trigger and gaps only for overflow", () => {
  assert.equal(fittingCount([], 0, 60, 8), 0)
  assert.equal(fittingCount([90, 110, 80], 296, 60, 8), 3)
  assert.equal(fittingCount([90, 110, 80], 295, 60, 8), 2)
  assert.equal(fittingCount([90, 110, 80], 275.9, 60, 8), 1)
  assert.equal(fittingCount([90, 110, 80], 157, 60, 8), 0)
})

test("CTA updates preserve old CMS fields and never replace them with submitted links", async () => {
  const data = { ctaText: "old", menuItems: [{ id: "legacy", children: [{ extra: true }] }], custom: 12 }
  const store = load("lib/header-config-store.ts", { "@/lib/cms-storage": {
    readCmsJson: async () => data,
    writeCmsJson: async (_, value) => value,
  } })
  const saved = await store.saveHeaderConfig({ ctaText: "new", menuItems: [] })
  assert.deepEqual(saved, { ...data, ctaText: "new" })
  assert.doesNotMatch(read("components/header.tsx"), /menuItems|ausn-risk|MENU_ITEMS/)
  assert.doesNotMatch(read("app/admin/header/page.tsx"), /menuItems|value="menu"/)
})

test("homepage renders a single ordered anchor per visible block while chunks load", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const config = { ...all, about: off, services: { desktop: "published", mobile: "draft" } }
  const deps = {
    "@/lib/homepage-sections": registry,
    "@/hooks/use-homepage-sections": { useHomepageSections: () => ({ sectionsConfig: config }) },
    "@/hooks/use-device-type": { useDeviceType: () => "mobile" },
    "next/dynamic": { default: (_, options) => options.loading },
  }
  for (const [file, name, id] of [
    ["hero", "Hero", "hero"], ["trust-section", "TrustSection", "trust"],
    ["cta-final-section", "CtaFinalSection", "cta-final"], ["cases-section", "CasesSection", "cases"],
    ["case-detailed-section", "CaseDetailedSection", "case-detailed"],
    ["comparison-section", "ComparisonSection", "comparison"],
  ]) deps["@/components/" + file] = { [name]: () => React.createElement("section", { id }) }
  const Page = load("app/page.tsx", deps).default
  const html = renderToStaticMarkup(React.createElement(Page))
  const ids = Array.from(html.matchAll(/ id="([^"]+)"/g), match => match[1])
  assert.deepEqual(ids, ["home-page", ...keys(visibleSections(config, "mobile"))])
})

test("desktop row and expanded overflow together contain each link exactly once", () => {
  const React = require("react")
  const { renderToStaticMarkup } = require("react-dom/server")
  const items = navigationItems(all, "desktop")
  for (const count of [0, 3, items.length]) {
    const { DesktopNavigation } = load("components/desktop-navigation.tsx", {
      react: { ...React, useState: initial => [initial === 0 ? count : true, () => {}] },
      "@/lib/homepage-sections": registry,
      "@/components/ui/popover": { Popover: ({ children }) => children, PopoverTrigger: "button", PopoverContent: "div" },
    })
    const html = renderToStaticMarkup(React.createElement(DesktopNavigation, { items }))
    assert.deepEqual(Array.from(html.matchAll(/ href="([^"]+)"/g), m => m[1]), items.map(item => item.href))
    assert.equal(html.includes("<button"), count < items.length)
  }
})

test("an unreadable or damaged header file cannot be overwritten by CTA edits", async () => {
  for (const error of [new SyntaxError("invalid JSON"), Object.assign(new Error(), { code: "EACCES" })]) {
    const store = load("lib/header-config-store.ts", { "@/lib/cms-storage": {
      readCmsJson: async () => { throw error },
      writeCmsJson: () => assert.fail("unexpected write"),
    } })
    await assert.rejects(store.saveHeaderConfig({ ctaText: "new" }), error)
  }
})

test("STRUCTURE-001 publishes exactly ten ordered blocks and six primary links on both devices", () => {
  const demo = JSON.parse(read("config/structure-001/homepage-sections.json"))
  assert.deepEqual(Object.keys(demo).sort(), keys(sections).sort())
  assert.deepEqual(defaults.team, off)
  const order = "hero services pricing calculator trust team reviews news faq contacts".split(" ")
  for (const key of Object.keys(demo)) assert.deepEqual(demo[key], order.includes(key) ? on : off)
  for (const device of ["desktop", "mobile"]) {
    const visible = visibleSections(demo, device)
    assert.deepEqual(keys(visible), order)
    assert.deepEqual(visible.map(s => s.title), ["Главный экран", "Услуги", "Тарифы", "Калькулятор", "Почему мы", "Команда", "Отзывы", "Новости", "FAQ", "Контакты"])
    const links = navigationItems(demo, device)
    assert.deepEqual(keys(links), "services pricing calculator reviews news contacts trust team faq".split(" "))
    assert.equal(links[4].href, "/blog")
  }
})

function teamStore() {
  let stored
  const team = load("lib/team.ts", {
    "@/lib/cms-storage": {
      readCmsJson: async () => {
        if (!stored) throw Object.assign(Error(), { code: "ENOENT" })
        return stored
      },
      writeCmsJson: async (name, data) => { assert.equal(name, "team.json"); stored = data },
    },
    "@/lib/uploads-storage": { uploadFileExists: async name => name === "fixture.webp" },
  })
  return team
}

test("team CMS starts empty, keeps private rows and returns ordered public fields only", async () => {
  const { readTeam, saveTeam, publicMembers } = teamStore()
  assert.deepEqual(await readTeam(), { members: [] })
  const fields = { name: "A", position: "B", skills: "C", photo: "" }
  const members = [ { ...fields, visible: true, order: 2 },
    { ...fields, name: "hidden", visible: false, order: 0 },
    { ...fields, name: "D", photo: "/uploads/fixture.webp", visible: true, order: 1 } ]
  await saveTeam({ members })
  assert.deepEqual(await readTeam(), { members })
  assert.deepEqual(publicMembers(members), [{ ...fields, name: "D", photo: "/uploads/fixture.webp" }, fields])
  assert.deepEqual(members.map(m => m.order), [2, 0, 1])
})

test("team rejects external, unsafe and missing photos and invalid card fields", async () => {
  const { readTeam, saveTeam } = teamStore()
  const valid = { name: "A", position: "B", skills: "C", photo: "", order: 0, visible: false }
  for (const patch of [{ name: " " }, { visible: "false" }, { order: -1 }, { order: 0.1 },
    ...["//host/a.jpg", "https://host/a.png", "/uploads/../a.jpg", "/uploads/a.svg", "data:image/png,x"].map(photo => ({ photo }))])
    await assert.rejects(saveTeam({ members: [{ ...valid, ...patch }] }))
  assert.equal(await saveTeam({ members: [{ ...valid, photo: "/uploads/missing.png" }] }), null)
  assert.deepEqual(await readTeam(), { members: [] })
})
