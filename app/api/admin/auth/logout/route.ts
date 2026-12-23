import { adminRequest } from "@/lib/auth"
import { unavailable } from "@/lib/server-config"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const context = adminRequest(request)
  if (context instanceof Response) return context
  if (context.store.revoke(context.token).status !== 204) return unavailable()
  return new Response(null, {
    status: 204, headers: { "Cache-Control": "no-store", "Set-Cookie": context.cookie() },
  })
}
