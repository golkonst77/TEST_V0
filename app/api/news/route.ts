import { getAllPosts } from "@/lib/news"

export const dynamic = "force-dynamic"

export async function GET() {
  const posts = (await getAllPosts()).slice(0, 3).map(({ slug, title, summary, topic, publishedAt, cover }) =>
    ({ slug, title, summary, topic, publishedAt, cover }))
  return Response.json({ posts }, { headers: { "Cache-Control": "no-store" } })
}
