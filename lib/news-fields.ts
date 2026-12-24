export const topics = ["Налоги", "Отчётность", "Кадры", "Право", "Новости бюро"] as const
export const services = { services: "Услуги бюро", calculator: "Рассчитать стоимость", pricing: "Тарифы" }
export type Draft = {
  slug: string
  title: string
  summary: string
  topic: typeof topics[number]
  body: string
  cover?: string
  source: string
  service: keyof typeof services
}
export type Post = Draft & { publishedAt: string; updatedAt: string }
export type Edition = { revision: number; posts: { draft: Draft; live: Post | null }[] }
export type Card = Pick<Post, "title" | "slug" | "summary" | "topic" | "publishedAt" | "cover">
export const newsDate = (date: string) => new Date(date).toLocaleDateString("ru-RU", {
  day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow",
})

export function validCover(path: string) {
  return /^\/news\/covers\/[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}\.(?:svg|png|jpe?g|webp|avif)$/.test(path)
}

export function readingMinutes(body: string) {
  const text = body.replace(/\]\([^)]+\)/g, "]")
  const words = text.match(/[\p{L}\p{N}]+(?:[-‑][\p{L}\p{N}]+)*/gu)
  return Math.max(1, Math.ceil((words?.length ?? 0) / 200))
}

export function relatedPosts(posts: Post[], current: Post) {
  return posts.filter(p => p.slug !== current.slug)
    .sort((a, b) => Number(b.topic === current.topic) - Number(a.topic === current.topic))
    .slice(0, 2)
}
