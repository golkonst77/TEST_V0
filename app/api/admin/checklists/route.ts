import { requirePermission } from "@/lib/permissions"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { adminDatabase, unavailable } from "@/lib/server-config"

export async function GET(request: Request) {
  const denied = requirePermission(request, "checklists.read")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const { data: checklists, error } = await supabase
      .from("checklists")
      .select("*")
      .order("created_at", { ascending: false })

    if (error) throw error

    return NextResponse.json({ checklists })
  } catch (error) {
    console.error("Ошибка получения чек-листов:")
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 })
  }
}

// POST /api/admin/checklists
export async function POST(request: Request) {
  const denied = requirePermission(request, "checklists.manage")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const body = await request.json()
    const { name, file_url, quiz_result } = body

    if (!name || !file_url || !quiz_result) {
      return NextResponse.json(
        { error: "Не все обязательные поля заполнены" },
        { status: 400 }
      )
    }

    const { data: checklist, error } = await supabase
      .from("checklists")
      .insert([{ name, file_url, quiz_result }])
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({ success: true, checklist })
  } catch (error) {
    console.error("Ошибка создания чек-листа:")
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
