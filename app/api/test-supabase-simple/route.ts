import { adminDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'


export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()

  try {
    const supabase = createClient(db.url, db.key)
    
    // Простой запрос для проверки подключения
    const { data, error } = await supabase
      .from('reviews')
      .select('id')
      .limit(1)

    if (error) {
      return NextResponse.json({ 
        success: false, 
        error: "Ошибка операции",
        code: error.code,
        details: error.details,
        hint: error.hint
      })
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Supabase connection successful',
      data: data,
      count: data?.length || 0
    })

  } catch (error: any) {
    return NextResponse.json({ 
      success: false, 
      error: "Ошибка операции",
    })
  }
}

export const dynamic = "force-dynamic"
