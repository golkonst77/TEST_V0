import { adminDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const db = adminDatabase()
const supabase = db ? createClient(db.url, db.key) : null

export async function GET(req: NextRequest) {
  const denied = requirePermission(req, "diagnostics.read")
  if (denied) return denied
  if (!supabase) return unavailable()

  try {
    // Пробуем получить данные из таблицы reviews
    const { data, error } = await supabase
      .from('reviews')
      .select('count')
      .limit(1)

    if (error) {
      return NextResponse.json({ 
        exists: false, 
        error: "Ошибка операции",
        code: error.code 
      })
    }

    return NextResponse.json({ 
      exists: true, 
      message: 'Таблица reviews существует',
      data: data 
    })
  } catch (error: any) {
    return NextResponse.json({ 
      exists: false, 
      error: String(error) 
    })
  }
}

export const dynamic = "force-dynamic"
