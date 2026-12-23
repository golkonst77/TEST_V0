import { adminDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { tableStatus } from "@/lib/diagnostics"

export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  return tableStatus("settings")
}

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "diagnostics.test")
  if (denied) return denied
  try {
    const { testEmail } = await request.json()
    
    const db = adminDatabase()
    if (!db) return unavailable()
    const supabase = createClient(db.url, db.key)
    
    // В Supabase 2.x нет встроенного метода sendRawEmail
    // Вместо этого создадим запись в базе данных для логирования
    try {
      const { data, error } = await supabase
        .from('quiz_notifications')
        .insert([
          {
            email: testEmail || 'admin@example.invalid',
            subject: '🧪 Тест email от Supabase',
            content: 'Это тестовое сообщение от Supabase email сервиса.',
            status: 'pending',
            created_at: new Date().toISOString()
          }
        ])
        .select()
      
      if (error) {
        console.error('Ошибка создания записи:')
        return NextResponse.json({
          success: false,
          error: 'Ошибка создания записи в БД',
          details: "Ошибка операции",
          suggestion: 'Нужно создать таблицу quiz_notifications или использовать Edge Function'
        }, { status: 400 })
      }
      
      return NextResponse.json({
        success: true,
        message: 'Тестовое уведомление сохранено в БД',
        data: data,
        note: 'Для реальной отправки email нужно настроить Edge Function или использовать внешний сервис'
      })
      
    } catch (dbError) {
      console.error('Ошибка при работе с БД:')
      return NextResponse.json({
        success: false,
        error: 'Ошибка при работе с БД',
        details: 'Неизвестная ошибка',
        suggestion: 'Проверьте структуру БД или создайте таблицу quiz_notifications'
      }, { status: 500 })
    }
    
  } catch (error) {
    console.error('Ошибка обработки запроса:')
    return NextResponse.json({
      success: false,
      error: 'Ошибка обработки запроса'
    }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
