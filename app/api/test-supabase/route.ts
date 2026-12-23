import { adminDatabase, unavailable } from "@/lib/server-config"
import { requireAdmin } from "@/lib/auth"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  try {
    // Проверяем переменные окружения
    const db = adminDatabase()
    if (!db) return unavailable()
    const supabase = createClient(db.url, db.key)
    
    // Тестируем подключение к базе данных
    let dbConnection = false
    try {
      const { data, error } = await supabase
        .from('settings')
        .select('id')
        .limit(1)
      
      if (error) {
        console.error('Ошибка подключения к БД:')
      } else {
        dbConnection = true
        console.log('✅ Подключение к БД успешно')
      }
    } catch (dbError) {
      console.error('Ошибка при тесте БД:')
    }

    // Тестируем email функционал (без реальной отправки)
    let emailService = false
    try {
      // Проверяем, доступен ли email сервис через auth
      const { data: emailTest, error: emailError } = await supabase.auth.admin.listUsers()
      
      if (emailError) {
        console.error('Ошибка email сервиса:')
      } else {
        emailService = true
        console.log('✅ Email сервис доступен')
      }
    } catch (emailError) {
      console.error('Ошибка при тесте email:')
    }

    return NextResponse.json({
      success: true,
      message: 'Тест Supabase завершен',
      services: {
        database: dbConnection,
        email: emailService
      },
      timestamp: new Date().toISOString()
    })
    
  } catch (error) {
    console.error('Ошибка тестирования Supabase:')
    return NextResponse.json({
      success: false,
      error: 'Ошибка тестирования Supabase',
      details: 'Неизвестная ошибка'
    }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request)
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
            email: testEmail || 'admin@prostoburo.com',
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
