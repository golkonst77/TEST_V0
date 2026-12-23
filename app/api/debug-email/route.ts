import { requireAdmin } from "@/lib/auth"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'

/**
 * Диагностический API для проверки настроек email
 * GET /api/debug-email - проверить настройки (без отправки)
 * POST /api/debug-email - тестовая отправка email
 */
export async function GET(request: NextRequest) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  return NextResponse.json({
    configured: Boolean(process.env.YANDEX_EMAIL?.trim() && process.env.YANDEX_PASSWORD?.trim()),
  })
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  try {
    const { sendEmail } = await import('@/lib/email-service')
    
    const yandexEmail = process.env.YANDEX_EMAIL
    
    if (!yandexEmail) {
      return NextResponse.json({
        success: false,
        error: 'YANDEX_EMAIL не установлен в переменных окружения'
      }, { status: 500 })
    }

    console.log('🧪 [DEBUG] Начинаем тестовую отправку email...')
    const startTime = Date.now()

    const result = await sendEmail({
      to: yandexEmail,
      subject: '🧪 Тест email с продакшна',
      html: `<h1>Тестовое письмо</h1><p>Отправлено: ${new Date().toLocaleString('ru-RU')}</p>`,
      text: `Тестовое письмо. Отправлено: ${new Date().toLocaleString('ru-RU')}`
    })

    const duration = Date.now() - startTime

    return NextResponse.json({
      success: result.success,
      messageId: result.messageId,
      error: result.error,
      duration: `${duration}ms`,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    console.error('❌ [DEBUG] Ошибка:')
    return NextResponse.json({
      success: false,
      error: 'Неизвестная ошибка',
    }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
