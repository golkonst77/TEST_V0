"use client"

import { validCover, type Card } from "@/lib/news-fields"
import styles from "./news.module.css"

const artwork = {
  "Налоги": "taxes",
  "Кадры": "staff",
  "Отчётность": "reports",
  "Право": "law",
  "Новости бюро": "bureau",
} satisfies Record<Card["topic"], string>

export function NewsCover({ topic, cover, wide = false }: Pick<Card, "topic" | "cover"> & {
  wide?: boolean
}) {
  const fallback = "/news/" + artwork[topic] + (wide ? "-wide" : "") + ".svg"
  const src = cover && validCover(cover) ? cover : fallback
  return <img className={styles.cover} alt="" width={wide ? 550 : 110} height={wide ? 171 : 110}
    src={src} onError={({ currentTarget }) => {
      if (currentTarget.getAttribute("src") !== fallback) currentTarget.src = fallback
    }} />
}
