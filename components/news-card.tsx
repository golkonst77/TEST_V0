import Link from "next/link"
import { newsDate, type Card } from "@/lib/news-fields"
import { NewsCover } from "./news-cover"
import styles from "./news.module.css"

type Heading = "h2" | "h3"

export function NewsMeta({ post, minutes }: { post: Card; minutes?: number }) {
  return <div className={styles.meta}>
    <b data-topic={post.topic}>{post.topic}</b>
    <time dateTime={post.publishedAt}>{newsDate(post.publishedAt)}</time>
    {minutes && <span>{minutes} мин на чтение</span>}
  </div>
}

export function NewsCard({ post, feature = false, heading: Title }: {
  post: Card
  feature?: boolean
  heading: Heading
}) {
  return <article className={feature ? styles.lead : styles.small}>
    {feature && <NewsCover topic={post.topic} cover={post.cover} wide />}
    <div className={styles.copy}>
      <NewsMeta post={post} />
      <Title><Link href={"/blog/" + post.slug}>{post.title}</Link></Title>
      <p>{post.summary}</p>
      <span className={styles.action} aria-hidden="true">{feature ? "Читать разбор" : "Читать"} →</span>
    </div>
    {!feature && <NewsCover topic={post.topic} cover={post.cover} />}
  </article>
}

export function NewsGrid({ posts, heading = "h2" }: { posts: Card[]; heading?: Heading }) {
  const [first, ...rest] = posts
  if (!first) return null
  const card = (post: Card) => <NewsCard key={post.slug} post={post} heading={heading} />
  return <div>
    <div className={styles.grid}>
      <NewsCard feature post={first} heading={heading} />
      {!!rest.length && <div className={styles.side}>{rest.slice(0, 2).map(card)}</div>}
    </div>
    {rest.length > 2 && <div className={styles.archive}>{rest.slice(2).map(card)}</div>}
  </div>
}
