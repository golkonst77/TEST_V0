// Adapted from Vercel Next.js blog-starter v14.2.16. See docs/news-license.txt.
import { cache } from "react"
import { notFound } from "next/navigation"
import Link from "next/link"
import Markdown from "react-markdown"
import { base, getAllPosts } from "@/lib/news"
import { newsDate, services, readingMinutes, relatedPosts } from "@/lib/news-fields"
import { NewsCard, NewsMeta } from "@/components/news-card"
import { NewsCover } from "@/components/news-cover"
import styles from "@/components/news.module.css"

export const dynamic = "force-dynamic"
type Props = { params: { slug: string } }
const readPosts = cache(getAllPosts)
const find = async (slug: string) => (await readPosts()).find(p => p.slug === slug)

export async function generateMetadata({ params }: Props) {
  const post = await find(params.slug)
  if (!post) notFound()
  const url = base + "/" + post.slug
  const title = post.title + " — ПростоБюро"
  return { title, description: post.summary, alternates: { canonical: url },
    openGraph: { type: "article", title, url, description: post.summary,
      publishedTime: post.publishedAt, modifiedTime: post.updatedAt } }
}

export default async function Article({ params }: Props) {
  const post = await find(params.slug)
  if (!post) notFound()
  const related = relatedPosts(await readPosts(), post)
  return <main className={styles.wrap + " " + styles.story}>
    <Link href="/blog" className={styles.action}>← Все новости</Link>
    <article>
      <NewsMeta post={post} minutes={readingMinutes(post.body)} />
      <h1>{post.title}</h1>
      <p className={styles.intro}>{post.summary}</p>
      <NewsCover topic={post.topic} cover={post.cover} wide />
      <div className={styles.prose}>
        <Markdown skipHtml disallowedElements={["img"]} components={{ h1: props => <h2>{props.children}</h2> }}>{post.body}</Markdown>
      </div>
      <footer className={styles.meta}>
        {post.source && <a className={styles.action} href={post.source} rel="noreferrer">Первоисточник ↗</a>}
        {newsDate(post.updatedAt) !== newsDate(post.publishedAt) &&
          <span>Обновлено <time dateTime={post.updatedAt}>{newsDate(post.updatedAt)}</time></span>}
      </footer>
    </article>
    <aside className={styles.offer} aria-label="Помощь бюро">
      <Link href={"/#" + post.service}>{services[post.service]}</Link>
      <Link href="/#contacts">Обсудить ситуацию с бюро →</Link>
    </aside>
    {!!related.length && <section>
      <h2 className={styles.title}>Читайте также</h2>
      {related.map(item => <NewsCard key={item.slug} post={item} heading="h3" />)}
    </section>}
  </main>
}
