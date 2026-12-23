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
    
    // Проверяем существование таблицы settings
    const { data, error } = await supabase
      .from('settings')
      .select('*')
      .limit(1)

    if (error) {
      console.error('Settings table error:')
      return NextResponse.json({ 
        error: 'Settings table not found or error',
        details: "Ошибка операции"
      }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Settings table exists',
      data: data,
      count: data?.length || 0
    })

  } catch (error) {
    console.error('Test settings table error:')
    return NextResponse.json({ 
      error: 'Internal server error',
      details: 'Unknown error'
    }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
