import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'

/**
 * Тестовый endpoint для проверки отправки email на Yandex
 * GET /api/test-yandex-email - проверяет настройки
 * POST /api/test-yandex-email - отправляет тестовое письмо
 */
export async function GET(request: Request) {
  const denied = requirePermission(request, "diagnostics.read")
  if (denied) return denied
  return NextResponse.json({ configured: Boolean(process.env.YANDEX_EMAIL?.trim() && process.env.YANDEX_PASSWORD?.trim()) })
}

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "diagnostics.test")
  if (denied) return denied
  try {
    const { to } = await request.json()
    const testEmail = to || process.env.YANDEX_EMAIL
    if (!testEmail) return NextResponse.json({ success: false }, { status: 400 })
    const { sendEmail } = await import('@/lib/email-service')

    console.log('🧪 [TEST] Начинаем тестовую отправку email...')

    const result = await sendEmail({
      to: testEmail,
      subject: '🧪 Тестовое письмо от квиза',
      html: `
        <h2>Тестовое письмо</h2>
        <p>Если вы видите это письмо, значит отправка на Yandex работает!</p>
        <p><strong>Время:</strong> ${new Date().toLocaleString('ru-RU')}</p>
        <p><strong>Получатель:</strong> ${testEmail}</p>
      `,
      text: `Тестовое письмо от квиза. Время: ${new Date().toLocaleString('ru-RU')}`
    })

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: 'Тестовое письмо отправлено успешно!',
        messageId: result.messageId,
        recipient: testEmail,
        note: 'Проверьте папку "Входящие" и "Спам" в Яндекс.Почте'
      })
    } else {
      return NextResponse.json({
        success: false,
        error: result.error,
        recipient: testEmail
      }, { status: 500 })
    }
  } catch (error) {
    console.error('❌ [TEST] Ошибка тестовой отправки:')
    return NextResponse.json({
      success: false,
      error: 'Неизвестная ошибка'
    }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
