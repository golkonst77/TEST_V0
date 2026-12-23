import { fromPublicFeed, publicReview, validImport, invalidReview } from "@/lib/review-fields"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import path from 'path'
import fs from 'fs'

// Локальное хранилище отзывов
let localReviews: any[] = []

// Функция для парсинга русских дат
function parseRussianDate(dateStr: string): string {
  if (!dateStr) return new Date().toISOString()
  
  try {
    // Парсим русские даты типа "4 марта", "15 февраля", "3 января"
    const monthMap: { [key: string]: number } = {
      'января': 0, 'февраля': 1, 'марта': 2, 'апреля': 3, 'мая': 4, 'июня': 5,
      'июля': 6, 'августа': 7, 'сентября': 8, 'октября': 9, 'ноября': 10, 'декабря': 11
    }
    
    const parts = dateStr.trim().split(' ')
    if (parts.length === 2) {
      const day = parseInt(parts[0])
      const monthName = parts[1].toLowerCase()
      const month = monthMap[monthName]
      
      if (!isNaN(day) && month !== undefined) {
        const currentYear = new Date().getFullYear()
        const date = new Date(currentYear, month, day)
        return date.toISOString()
      }
    }
    
    // Если не удалось распарсить, возвращаем текущую дату
    return new Date().toISOString()
  } catch (error) {
    return new Date().toISOString()
  }
}

// Загружаем отзывы из JSON файла при запуске
function loadLocalReviews() {
  try {
    // Сначала пробуем загрузить файл со всеми отзывами
    let jsonPath = path.join(process.cwd(), 'public', 'yandex-180493814174-all.json')
    if (!fs.existsSync(jsonPath)) {
      // Если нет, загружаем старый файл
      jsonPath = path.join(process.cwd(), 'public', 'yandex-180493814174.json')
    }
    if (!fs.existsSync(jsonPath)) {
      // Если нет, загружаем локальный файл
      jsonPath = path.join(process.cwd(), 'data', 'local-reviews.json')
    }
    
    if (fs.existsSync(jsonPath)) {
      const content = fs.readFileSync(jsonPath, 'utf-8')
      const data = JSON.parse(content)
      localReviews = Array.isArray(data.reviews) ? data.reviews.filter(fromPublicFeed) : []

    }
  } catch (error) {
    console.error('Error loading local reviews:')
  }
}

// Загружаем отзывы при импорте модуля
loadLocalReviews()

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const limit = Math.min(parseInt(searchParams.get('limit') || '9', 10), 50)

  // Перемешиваем отзывы и преобразуем данные
  const total = localReviews.length
  const averageRating =
    total > 0
      ? localReviews.reduce((sum, r) => sum + (Number.isFinite(Number(r?.rating)) ? Number(r.rating) : 5), 0) / total
      : 5

  const shuffled = [...localReviews].sort(() => Math.random() - 0.5)
  const selected = shuffled.slice(0, limit).map(review => ({
    id: review.id,
    name: review.author || review.name || 'Гость',
    company: review.company,
    rating: review.rating || 5,
    text: review.text || '',
    source: review.source || 'yandex-maps',
    created_at: parseRussianDate(review.date),
  })).map(publicReview)

  return NextResponse.json(
    {
      success: true,
      reviews: selected,
      total,
      average_rating: Number(averageRating.toFixed(1)),
      source: "local-json",
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    },
  )
}

export async function POST(req: NextRequest) {
  const denied = requirePermission(req, "reviews.import")
  if (denied) return denied
  try {
    const body = await req.json().catch(() => null)
    if (!validImport(body, ["jsonFile"])) return invalidReview()
    const { jsonFile } = body

    if (!jsonFile) {
      return NextResponse.json({ error: 'Не указано имя файла' }, { status: 400 })
    }

    const jsonPath = path.join(process.cwd(), 'public', jsonFile)
    if (!fs.existsSync(jsonPath)) {
      return NextResponse.json({ error: 'Файл не найден' }, { status: 404 })
    }

    const content = fs.readFileSync(jsonPath, 'utf-8')
    const data = JSON.parse(content)
    localReviews = Array.isArray(data.reviews) ? data.reviews.filter(fromPublicFeed) : []

    return NextResponse.json({ 
      success: true, 
      message: `Загружено ${localReviews.length} отзывов из ${jsonFile}`,
      count: localReviews.length
    })
  } catch (error: any) {
    return NextResponse.json({ error: "Operation failed" }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
