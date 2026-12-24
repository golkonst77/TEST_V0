import { base, getAllPosts } from "@/lib/news"

export const dynamic = "force-dynamic"

export default async function sitemap() {
  return [{ url: base }, ...(await getAllPosts()).map(p => ({
    url: base + "/" + p.slug, lastModified: p.updatedAt,
  }))]
}
