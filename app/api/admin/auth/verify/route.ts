import { verifyAdmin } from "@/lib/auth"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const user = verifyAdmin(request)
  if (user instanceof Response) return user
  return Response.json({ valid: true, user }, { headers: { "Cache-Control": "no-store" } })
}
