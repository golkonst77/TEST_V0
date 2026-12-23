import { requirePermission } from "@/lib/permissions"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { adminDatabase, unavailable } from "@/lib/server-config"

export async function PUT(request: Request) {
  const denied = requirePermission(request, "checklists.publish")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const body = await request.json()
    const { checklistId } = body

    if (!checklistId) {
      return NextResponse.json(
        { error: "Не указан ID чек-листа" },
        { status: 400 }
      )
    }

    // Сначала сбрасываем is_active для всех чек-листов
    const { error: resetError } = await supabase
      .from("checklists")
      .update({ is_active: false })
      .neq("is_active", true) // просто чтобы был WHERE, иначе PostgREST ругается

    if (resetError) throw resetError

    // Затем устанавливаем is_active = true для выбранного чек-листа
    const { data: checklist, error } = await supabase
      .from("checklists")
      .update({ is_active: true })
      .eq("id", checklistId)
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({ success: true, checklist })
  } catch (error) {
    console.error("Ошибка установки активного чек-листа:")
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 })
  }
} 