import { requireAdmin } from "@/lib/auth"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  try {
    // Проверяем переменные окружения
    const envCheck = {
      supabaseUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
      serviceRoleKey: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      adminEmailConfigured: Boolean(process.env.ADMIN_EMAIL?.trim())
    }

    return NextResponse.json({
      success: true,
      message: 'Тест API email доступен',
      environment: envCheck,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    console.error('Ошибка в тестовом API:')
    return NextResponse.json(
      { error: 'Ошибка тестирования' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  try {
    const body = await request.json()
    
    // Простая проверка без реальной отправки email
    const testResult = {
      received: body,
      timestamp: new Date().toISOString(),
      status: 'test_success'
    }

    return NextResponse.json({
      success: true,
      message: 'Тестовый запрос обработан успешно',
      result: testResult
    })
  } catch (error) {
    console.error('Ошибка обработки тестового запроса:')
    return NextResponse.json(
      { error: 'Ошибка обработки запроса' },
      { status: 500 }
    )
  }
}

export const dynamic = "force-dynamic"
