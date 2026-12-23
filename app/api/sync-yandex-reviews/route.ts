import { adminDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Проверяем наличие переменных окружения
const db = adminDatabase()
const supabase = db ? createClient(db.url, db.key) : null

export async function POST(request: Request) {
  const denied = requirePermission(request, "reviews.import")
  if (denied) return denied
  if (!supabase) return unavailable()

  try {
    console.log('🔄 Начинаю синхронизацию отзывов с Яндекс.Карт...')
    
    // 1. Получаем отзывы с Яндекс.Карт
    // Добавляем таймаут для fetch (40 секунд)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 40000)
    let yandexResponse
    try {
      yandexResponse = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/yandex-reviews`, { signal: controller.signal })
    } finally {
      clearTimeout(timeout)
    }
    
    if (!yandexResponse.ok) {
      throw new Error('Не удалось получить отзывы с Яндекс.Карт')
    }
    
    const yandexData = await yandexResponse.json()
    
    if (!yandexData.reviews || yandexData.reviews.length === 0) {
      return NextResponse.json({
        success: false,
        message: 'Отзывы с Яндекса не найдены'
      }, { 
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8'
        }
      })
    }

    // 2. Получаем существующие отзывы из БД
    const { data: existingReviews } = await supabase
      .from('reviews')
      .select('name, text, source')
      .eq('source', 'yandex')

    // 3. Фильтруем новые отзывы (избегаем дубликатов)
    const newReviews = yandexData.reviews.filter((yandexReview: any) => {
      const isDuplicate = existingReviews?.some((dbReview: any) => 
        dbReview.name === yandexReview.name &&
        dbReview.text === yandexReview.text
      )
      return !isDuplicate
    })

    if (newReviews.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'Все отзывы с Яндекса уже импортированы',
        imported: 0,
        total: yandexData.reviews.length
      }, { 
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8'
        }
      })
    }
    
    // 4. Форматируем отзывы для БД
    const reviewsToInsert = newReviews.map((review: any) => ({
      name: review.name || 'Гость',
      rating: Math.min(Math.max(parseInt(review.rating) || 5, 1), 5), // Убеждаемся что рейтинг 1-5
      text: review.text || 'Отзыв без текста',
      source: 'yandex',
      is_published: true, // Автоматически публикуем отзывы с Яндекса
      is_featured: false, // Рекомендуемые можно выбрать вручную
      published_at: new Date().toISOString(),
      admin_notes: `Импортировано с Яндекс.Карт ${new Date().toLocaleString('ru-RU')}`
    }))
    
    // 5. Сохраняем в БД
    const { data: insertedReviews, error } = await supabase
      .from('reviews')
      .insert(reviewsToInsert)
      .select('id')
    
    if (error) {
      console.error('❌ Ошибка при сохранении отзывов:')
      throw error
    }

    // 6. Статистика после импорта
    const { data: stats } = await supabase
      .from('reviews')
      .select('source, is_published')
    
    const totalReviews = stats?.length || 0
    const yandexReviews = stats?.filter((r: any) => r.source === 'yandex').length || 0
    const publishedReviews = stats?.filter((r: any) => r.is_published).length || 0
    
    return NextResponse.json({
      success: true,
      message: `Успешно импортировано ${insertedReviews?.length} новых отзывов`,
      imported: insertedReviews?.length || 0,
      total: yandexData.reviews.length,
      skipped: yandexData.reviews.length - newReviews.length,
      stats: {
        totalReviews,
        yandexReviews,
        publishedReviews
      }
    }, { 
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      }
    })
    
  } catch (error) {
    console.error('❌ Ошибка синхронизации отзывов:')
    return NextResponse.json({
      success: false,
      error: 'Неизвестная ошибка'
    }, { 
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      }
    })
  }
} 