import { NextResponse } from "next/server"
import { requirePermission } from "@/lib/permissions"
import { readTeam, saveTeam, teamSchema } from "@/lib/team"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const denied = requirePermission(request, "cms.read")
  if (denied) return denied
  try {
    return NextResponse.json(await readTeam(), { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return NextResponse.json({ error: "Не удалось прочитать состав команды" }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  const denied = requirePermission(request, "cms.publish")
  if (denied) return denied
  const data = teamSchema.safeParse(await request.json().catch(() => null))
  if (!data.success) return NextResponse.json({ error: "Проверьте поля карточек" }, { status: 400 })
  try {
    const saved = await saveTeam(data.data)
    if (!saved) return NextResponse.json({ error: "Фотография не найдена в локальных загрузках" }, { status: 400 })
    return NextResponse.json(saved)
  } catch {
    return NextResponse.json({ error: "Не удалось сохранить команду" }, { status: 500 })
  }
}
