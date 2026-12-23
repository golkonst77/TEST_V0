import { configured, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import nodemailer from 'nodemailer'

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "integrations.execute")
  if (denied) return denied
  const user = process.env.EMAIL_USER
  const pass = process.env.EMAIL_PASS
  if (!configured(user) || !configured(pass)) return unavailable()
  try {
    const { to, subject, html, text } = await request.json()

    if (!to || !subject) {
      return NextResponse.json({
        success: false,
        error: 'Отсутствуют обязательные поля: to, subject'
      }, { status: 400 })
    }

    // Создаем транспортер для Gmail (можно настроить под любой SMTP сервер)
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    })

    // Настройки письма
    const mailOptions = {
      from: user,
      to: to,
      subject: subject,
      html: html,
      text: text
    }

    // Отправляем email
    const info = await transporter.sendMail(mailOptions)

    return NextResponse.json({
      success: true,
      message: 'Email отправлен успешно',
      messageId: info.messageId
    })

  } catch (error) {
    console.error('❌ Ошибка отправки email:')
    
    return NextResponse.json({
      success: false,
      error: 'Ошибка отправки email',
    }, { status: 500 })
  }
}
