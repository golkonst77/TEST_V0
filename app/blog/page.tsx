// Adapted from Vercel Next.js blog-starter v14.2.16. See docs/news-license.txt.
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"
import { NewsletterSubscription } from "@/components/newsletter-subscription"
import styles from "@/components/news.module.css"
import { NewsGrid } from "@/components/news-card"
import { base, getAllPosts, selectPosts } from "@/lib/news"
import { topics } from "@/lib/news-fields"

export const dynamic = "force-dynamic"
type Props = { searchParams: Record<string, string | string[] | undefined> }
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || ""

const readPosts = cache(getAllPosts)

async function listing(s: Props["searchParams"]) {
  const page = s.page ?? "1"
  if (typeof page !== "string" || !/^[1-9]\d*$/.test(page)) notFound()
  const q = first(s.q).slice(0, 100)
  const topic = topics.find(x => x === first(s.topic)) || ""
  const posts = await readPosts()
  const result = selectPosts(posts, q, topic, page)
  if (Number(page) > result.pages) notFound()
  if (s.page === "1" && !s.q && !s.topic) redirect("/blog")
  return { ...result, q, topic, posts }
}

export async function generateMetadata({ searchParams: s }: Props) {
  const { current } = await listing(s)
  const filtered = !!(s.q || s.topic)
  const url = base + (!filtered && current > 1 ? "?page=" + current : "")
  const title = "Новости для ИП и ООО — ПростоБюро"
  const description = "Налоги, отчётность, кадры и право. Что изменилось и что сделать предпринимателю."
  return { title, description, robots: { index: !filtered, follow: true }, openGraph: { title, description, url },
    alternates: { canonical: url, types: { "application/rss+xml": base + "/rss.xml" } } }
}

export default async function Blog({ searchParams: s }: Props) {
  const { posts, q, topic, current, pages, items } = await listing(s)
  const href = (page: number) => page === 1 && !q && !topic ? "/blog" : "/blog?" + new URLSearchParams({
    ...(q && { q }), ...(topic && { topic }), page: String(page),
  })
  return <main className={styles.wrap + " space-y-8"}>
    <div className={styles.nav + " flex justify-between"}><Link href="/">← Главная</Link><a href="/blog/rss.xml">RSS</a></div>
    <h1 className={styles.title}>Новости для ИП и ООО</h1>
    <form action="/blog" method="get" className="flex flex-wrap items-center gap-3">
      <input aria-label="Поиск по новостям" defaultValue={q} name="q" maxLength={100}
        placeholder="Поиск по новостям" className="min-w-0 flex-auto basis-64 rounded-lg border p-3" />
      <select aria-label="Рубрика" name="topic" defaultValue={topic} className="rounded-lg border bg-white p-3">
        <option value="">Все рубрики</option>{topics.map(t => <option key={t}>{t}</option>)}
      </select>
      <button className="rounded-lg bg-blue-800 px-6 py-3 text-white">Найти</button>
      {(q || topic) && <a href="/blog" className="underline">Сбросить</a>}
    </form>
    {items.length ? <NewsGrid posts={items} /> : <p>{posts.length ? "Материалов по этому запросу нет. Попробуйте другую рубрику." : "Готовим первые публикации."}</p>}
    {pages > 1 && <nav aria-label="Страницы новостей" className={styles.nav + " flex flex-wrap justify-center gap-5"}>
      {current > 1 && <Link href={href(current - 1)}>← Назад</Link>}
      <span>{current} из {pages}</span>
      {current < pages && <Link href={href(current + 1)}>Дальше →</Link>}
    </nav>}
    <NewsletterSubscription />
  </main>
}
