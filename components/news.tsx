"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import styles from "./news.module.css"
import { NewsGrid } from "./news-card"
import type { Card } from "@/lib/news-fields"

export function News() {
  const [posts, setPosts] = useState<Card[]>([])
  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/news", { signal: controller.signal, cache: "no-store" })
      .then(async r => { if (r.ok) setPosts((await r.json()).posts) })
      .catch(() => undefined)
    return () => controller.abort()
  }, [])
  return <section id="news" className={styles.wrap} aria-labelledby="news-heading">
    <div className={styles.heading}>
      <h2 id="news-heading" className={styles.title}>Новости и разборы</h2>
      <Link href="/blog" className={styles.action}>Все новости ↗</Link>
    </div>
    {posts.length > 0 && <NewsGrid posts={posts} heading="h3" />}
  </section>
}
