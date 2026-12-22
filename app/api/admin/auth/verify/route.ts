import { verifyToken } from "@/lib/auth"
import { adminConfig, unavailable } from "@/lib/server-config"

export async function POST(request: Request) {
  if (!adminConfig()) return unavailable()
  try {
    const user = verifyToken((await request.json())?.token)
    if (user) return Response.json({ valid: true, user }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    // Never log a request body or a token parsing error.
  }
  return Response.json({ valid: false }, { status: 401 })
}
