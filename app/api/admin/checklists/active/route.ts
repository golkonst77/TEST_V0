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
    const { data: checklist, error } = await supabase
      .from("checklists")
      .select("*")
      .eq("is_active", true)
      .single()

    if (error) {
      console.error("Ошибка получения активного чек-листа:")
      return NextResponse.json(
        { error: "Активный чек-лист не найден" },
        { status: 404 }
      )
    }

    return NextResponse.json({ checklist })
  } catch (error) {
    console.error("Ошибка сервера:")
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
