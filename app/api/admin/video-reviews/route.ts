import { adminVideoColumns, adminVideo, validReview, invalidReview } from "@/lib/review-fields"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from "@supabase/supabase-js"
import { adminDatabase, unavailable } from "@/lib/server-config"

export async function GET(request: NextRequest) {
  const denied = requirePermission(request, "reviews.read")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const { data, error } = await supabase
      .from('video_reviews')
      .select(adminVideoColumns)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Ошибка получения видеоотзывов:')
      return NextResponse.json({ 
        reviews: [],
        error: 'Ошибка получения отзывов' 
      })
    }

    return NextResponse.json({ 
      reviews: (data || []).map(adminVideo),
      success: true
    }, { headers: { "Cache-Control": "private, no-store" } })

  } catch (error) {
    console.error('Ошибка API видеоотзывов:')
    return NextResponse.json({ 
      reviews: [],
      error: 'Внутренняя ошибка сервера' 
    }, { status: 500 })
  }
}

// POST - создать новый видеоотзыв
export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "reviews.write")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const body = await request.json().catch(() => null)
    if (!validReview(body, "video")) return invalidReview()
    const { name, company, rating, text, video_url } = body

    if (!name || !text || !video_url) {
      return NextResponse.json({ 
        error: 'Заполните все обязательные поля' 
      }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('video_reviews')
      .insert([
        {
          name,
          company: company || null,
          rating: parseInt(rating) || 5,
          text,
          video_url,
          is_published: false,
          created_at: new Date().toISOString()
        }
      ])
      .select(adminVideoColumns)

    if (error) {
      console.error('Ошибка создания видеоотзыва:')
      return NextResponse.json({ 
        error: 'Ошибка сохранения отзыва' 
      }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      review: adminVideo(data[0])
    })

  } catch (error) {
    console.error('Ошибка API создания видеоотзыва:')
    return NextResponse.json({ 
      error: 'Внутренняя ошибка сервера' 
    }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
