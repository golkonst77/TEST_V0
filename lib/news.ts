// Adapted from Vercel Next.js blog-starter v14.2.16. See docs/news-license.txt.
import { mkdir, open, unlink } from "fs/promises"
import { z } from "zod"
import { getCmsStorageDir, getCmsStoragePath, readCmsJson, writeCmsJson } from "./cms-storage"
import { topics, validCover, type Edition, type Post } from "./news-fields"

const file = "news.json"
const str = (max: number) => z.string().trim().max(max).regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f]*$/)
const draft = z.object({
  slug: str(96).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: str(160).min(1), summary: str(400), body: str(50000), topic: z.enum(topics),
  service: z.enum(["services", "pricing", "calculator"]),
  cover: z.string().max(120).refine(path => !path || validCover(path)).optional(),
  source: z.union([z.literal(""), str(1000).url().regex(/^https:\/\/[^/\s@]+(\/[^\s]*)?$/i)]),
}).strict()
const revision = z.number().int().nonnegative()
const live = draft.extend({ publishedAt: z.string().datetime(), updatedAt: z.string().datetime() })
const schema = z.object({ revision, posts: z.array(z.object({ draft, live: live.nullable() }).strict()) }).strict()
const input = z.object({ revision, action: z.enum(["create", "save", "publish", "withdraw"]), post: draft }).strict()
export const base = "https://prostoburo.com/blog"

export async function readEdition(): Promise<Edition> {
  try {
    return schema.parse(await readCmsJson(file))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { revision: 0, posts: [] }
    throw e
  }
}

export async function editNews(data: unknown) {
  const parsed = input.safeParse(data)
  if (!parsed.success) return { error: "Проверьте поля, адрес статьи, путь обложки и HTTPS-ссылку на источник." }
  const { action, post, revision } = parsed.data
  await mkdir(getCmsStorageDir(), { recursive: true })
  const path = getCmsStoragePath(file + ".lock")
  const lock = await open(path, "wx").catch(e => {
    if (e.code !== "EEXIST") throw e
    return null
  })
  if (!lock) return { error: "Идёт запись. Повторите через несколько секунд." }
  try {
    const state = await readEdition()
    if (revision !== state.revision) return { error: "Данные изменились. Скопируйте текст и обновите страницу." }
    const row = state.posts.find(x => x.draft.slug === post.slug)
    if (action === "create") {
      if (row) return { error: "Адрес уже занят." }
      state.posts.unshift({ draft: post, live: null })
    } else {
      if (!row) return { error: "Сначала создайте черновик." }
      if (action === "publish") {
        if (!post.summary || !post.body || (!post.source && post.topic !== "Новости бюро"))
          return { error: "Нужны анонс, текст и для отраслевых новостей источник." }
        const now = new Date().toISOString()
        row.live = { ...post, publishedAt: row.live?.publishedAt || now, updatedAt: now }
      }
      if (action === "withdraw") row.live = null
      row.draft = post
    }
    state.revision++
    await writeCmsJson(file, state)
    return state
  } finally {
    await lock.close()
    await unlink(path)
  }
}

export async function getAllPosts(): Promise<Post[]> {
  const { posts } = await readEdition()
  return posts.flatMap(x => x.live ? [x.live] : []).sort((a,b) => b.publishedAt.localeCompare(a.publishedAt))
}

export async function getPostBySlug(slug: string) {
  return (await getAllPosts()).find(post => post.slug === slug)
}

export function selectPosts(posts: Post[], q: string, topic: string, page: string) {
  const needle = q.trim().toLowerCase().replace(/ё/g, "е")
  const hits = posts.filter(p => (!topic || topic === p.topic) &&
    [p.title, p.summary, p.body].join(" ").toLowerCase().replace(/ё/g, "е").includes(needle))
  const pages = Math.max(1, Math.ceil(hits.length / 9))
  const current = Math.min(pages, Math.max(1, Math.floor(Number(page)) || 1))
  return { pages, current, items: hits.slice((current - 1) * 9, current * 9) }
}
