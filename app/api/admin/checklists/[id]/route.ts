import { requirePermission } from "@/lib/permissions"
import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { adminDatabase, unavailable } from "@/lib/server-config"

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const denied = requirePermission(request, "checklists.manage")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const body = await request.json()
    const { quiz_result, is_active } = body

    const updateData: any = {}
    
    if (quiz_result !== undefined) {
      updateData.quiz_result = quiz_result
    }
    
    if (is_active !== undefined) {
      updateData.is_active = is_active
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "Не указаны данные для обновления" },
        { status: 400 }
      )
    }

    const { data: checklist, error } = await supabase
      .from("checklists")
      .update(updateData)
      .eq("id", params.id)
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({ success: true, checklist })
  } catch (error) {
    console.error("Ошибка обновления чек-листа:")
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 })
  }
}

// DELETE /api/admin/checklists/[id]
export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const denied = requirePermission(request, "checklists.delete")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const { error } = await supabase
      .from("checklists")
      .delete()
      .eq("id", params.id)

    if (error) throw error

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Ошибка удаления чек-листа:")
    return NextResponse.json({ error: "Ошибка сервера" }, { status: 500 })
  }
} 