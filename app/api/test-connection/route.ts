import { adminDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Проверяем наличие переменных окружения

export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()

  try {
    const supabase = createClient(db.url, db.key)
    
    const { data, error } = await supabase
      .from('reviews')
      .select('count')
      .limit(1)

    if (error) {
      console.error('Supabase connection error:')
      return NextResponse.json({ 
        error: 'Database connection failed',
        details: "Ошибка операции"
      }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Database connection successful',
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error('Test connection error:')
    return NextResponse.json({ 
      error: 'Internal server error',
      details: 'Unknown error'
    }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
