import { requirePermission } from "@/lib/permissions"
import { editNews, readEdition } from "@/lib/news"

export const dynamic = "force-dynamic"
const headers = { "Cache-Control": "no-store" }

export async function GET(request: Request) {
  const denial = requirePermission(request, "cms.read")
  if (denial) return denial
  return Response.json(await readEdition(), { headers })
}

export async function POST(request: Request) {
  const denial = requirePermission(request, "cms.publish")
  if (denial) return denial
  const data = await editNews(await request.json().catch(() => null))
  return Response.json(data, { headers, status: "error" in data ? 400 : 200 })
}
