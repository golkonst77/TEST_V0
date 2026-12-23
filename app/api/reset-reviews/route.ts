import { adminDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Проверяем наличие переменных окружения
const db = adminDatabase()
const supabase = db ? createClient(db.url, db.key) : null

export async function POST(request: Request) {
  const denied = requirePermission(request, "reviews.reset")
  if (denied) return denied
  if (!supabase) return unavailable()

  try {
    console.log('🗑️  Начинаю сброс отзывов...')
    // Удаляем все отзывы
    const result = await supabase
      .from('reviews')
      .delete({ count: 'exact' })
      .not('id', 'is', null)
    const { error, count, status, statusText } = result
    if (error) {
      console.error('Ошибка при сбросе отзывов:')
      return NextResponse.json({ error: 'Failed to reset reviews' }, { status: 500 })
    }
    return NextResponse.json({
      success: true,
      message: 'Reviews reset successfully',
      deleted: count,
      status,
      statusText
    })
  } catch (error) {
    console.error('Ошибка в API сброса отзывов:');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
