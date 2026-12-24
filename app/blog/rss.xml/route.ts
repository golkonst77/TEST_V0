import { base, getAllPosts } from "@/lib/news"

export const dynamic = "force-dynamic"
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

export async function GET() {
  const items = (await getAllPosts()).slice(0, 30).map(p => {
    const url = base + "/" + p.slug
    return "<item><title>" + xml(p.title) + "</title><link>" + url + "</link><guid>" + url +
      "</guid><pubDate>" + new Date(p.publishedAt).toUTCString() + "</pubDate><description>" +
      xml(p.summary) + "</description></item>"
  })
  return new Response('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>' +
    "<title>ПростоБюро</title><link>" + base + "</link><description>Новости для ИП и ООО</description>" +
    items.join("") + "</channel></rss>", { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } })
}
