import { configured, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { getSettings } from '@/lib/settings-store'
import { sendEmail } from '@/lib/email-service'

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "integrations.execute")
  if (denied) return denied
  if (!configured(process.env.RESEND_API_KEY) &&
      !(configured(process.env.YANDEX_EMAIL) && configured(process.env.YANDEX_PASSWORD))) return unavailable()
  try {
    console.log('🚀 [API] Получен запрос на уведомление о завершении квиза')
    
    const { phone, discount, businessType, coupon, answers } = await request.json()

    const notificationText = `
Новый клиент завершил квиз!

📱 Телефон: ${phone}
💰 Скидка: ${discount.toLocaleString()} ₽
🏢 Тип бизнеса: ${businessType}
🎫 Купон: ${coupon}

📝 Ответы на вопросы:
${answers.map((answer: any, index: number) => {
  const questionText = getQuestionText(answer.questionId)
  return `${index + 1}. ${questionText}: ${answer.answer}`
}).join('\n')}

⏰ Время: ${new Date().toLocaleString('ru-RU')}
    `.trim()
    
    console.log('📝 [API] Текст уведомления сформирован')

    // Получаем email админа из настроек (приоритет: Яндекс)
    console.log('🔍 [API] Получаем email админа из настроек...')
    const settings = await getSettings()
    const adminEmail = process.env.YANDEX_EMAIL || settings.admin_email || process.env.ADMIN_EMAIL
    if (!configured(adminEmail)) return unavailable()

    // Отправляем email напрямую через email-service
    console.log('📤 [API] Отправляем email напрямую через email-service...')
    try {
      const emailResult = await sendEmail({
        to: adminEmail,
        subject: `📱 Квиз: ${phone} — купон ${coupon}`,
        html: notificationText.replace(/\n/g, '<br>'),
        text: notificationText
      })

      if (!emailResult.success) return unavailable()
    } catch {
      return unavailable()
    }

    // Fire-and-forget вызов интеграции с amoCRM; не блокируем ответ
    try {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
      await fetch(`${siteUrl}/api/integrations/amocrm/lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, discount, businessType, coupon, answers }),
        cache: 'no-store',
      })
    } catch (e) {
      console.error('Не удалось отправить данные в amoCRM (не критично):')
    }

    return NextResponse.json({ success: true, message: 'Уведомление отправлено' })
  } catch (error) {
    console.error('Ошибка в notify-quiz-completion:')
    return NextResponse.json(
      { error: 'Ошибка отправки уведомления' },
      { status: 500 }
    )
  }
}

function getQuestionText(questionId: number): string {
  const questions: { [key: number]: string } = {
    1: 'Статус бизнеса',
    2: 'Ведение бухгалтерии',
    3: 'Что беспокоит больше всего',
    4: 'Какие услуги актуальны'
  }
  return questions[questionId] || `Вопрос ${questionId}`
}
