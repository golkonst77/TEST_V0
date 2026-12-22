import { login } from "@/lib/auth"
import { adminConfig, unavailable } from "@/lib/server-config"

export async function POST(request: Request) {
  if (!adminConfig()) return unavailable()
  try {
    const body = await request.json()
    const token = login(body?.username, body?.password)
    if (!token) return Response.json({ success: false, message: "Неверные учётные данные" }, { status: 401 })
    return Response.json({ success: true, token }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return Response.json({ success: false, message: "Ошибка входа" }, { status: 400 })
  }
}
