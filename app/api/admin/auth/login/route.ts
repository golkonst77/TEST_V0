import { adminRequest } from "@/lib/auth"
import { unavailable } from "@/lib/server-config"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const context = adminRequest(request)
  if (context instanceof Response) return context
  // Only a trusted, isolated reverse proxy may supply this single address.
  const ip = context.local ? "127.0.0.1" : request.headers.get("x-real-ip")
  if (!ip) return unavailable()
  const headers = new Headers({ "Cache-Control": "no-store" })
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ success: false, message: "Ошибка входа" }, { status: 400, headers })
  }
  const result = await context.store.login(body?.username, body?.password, ip)
  if (result.status === 503) return unavailable()
  if (result.status === 429) {
    headers.set("Retry-After", String(result.retryAfter))
    return Response.json({ success: false, message: "Слишком много попыток. Попробуйте позже." }, { status: 429, headers })
  }
  if (result.status === 401) {
    return Response.json({ success: false, message: "Неверные учётные данные" }, { status: 401, headers })
  }
  headers.set("Set-Cookie", context.cookie(result.token, result.expires))
  return Response.json({ success: true }, { headers })
}
