import { newsletterDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json()

    if (!email) {
      return NextResponse.json({ error: 'Email обязателен' }, { status: 400 })
    }

    // Проверяем валидность email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Некорректный email адрес' }, { status: 400 })
    }

    const db = newsletterDatabase()
    if (!db) return unavailable()
    const supabase = createClient(db.url, db.key)
    const cleanEmail = email.toLowerCase().trim()

    // Проверяем, не подписан ли уже этот email
    const { data: existingSubscriber, error: checkError } = await supabase
      .from('newsletter_subscribers')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle()

    if (checkError) {
      console.error('Ошибка проверки существующего подписчика:')
      return NextResponse.json({ error: 'Ошибка проверки подписки' }, { status: 500 })
    }

    if (existingSubscriber) {
      return NextResponse.json({ error: 'Этот email уже подписан на рассылку' }, { status: 409 })
    }

    // Сохраняем email в базу данных
    const { data, error } = await supabase
      .from('newsletter_subscribers')
      .insert([
        {
          email: cleanEmail,
          subscribed_at: new Date().toISOString(),
          is_active: true
        }
      ])
      .select()

    if (error) {
      console.error('Ошибка сохранения подписки:')
      return NextResponse.json({ error: 'Ошибка сохранения подписки' }, { status: 500 })
    }

    return NextResponse.json({ 
      message: 'Подписка успешно оформлена!',
      data: data[0]
    }, { status: 201 })

  } catch (error) {
    console.error('Ошибка API newsletter:')
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  const denied = requirePermission(request, "subscribers.read")
  if (denied) return denied
  const db = newsletterDatabase()
  if (!db) return unavailable()
  try {
    const supabase = createClient(db.url, db.key)
    
    // Получаем список всех подписчиков (только для админа)
    const { data, error } = await supabase
      .from('newsletter_subscribers')
      .select('*')
      .eq('is_active', true)
      .order('subscribed_at', { ascending: false })

    if (error) {
      console.error('Ошибка получения подписчиков:')
      return NextResponse.json({ error: 'Ошибка получения данных' }, { status: 500 })
    }

    return NextResponse.json({ subscribers: data })

  } catch (error) {
    console.error('Ошибка API newsletter GET:')
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
