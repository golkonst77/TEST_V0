import { publicColumns, publicReview, published, validReview, invalidReview } from "@/lib/review-fields"
import { adminDatabase } from "@/lib/server-config"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Помечаем route как динамический (использует request.url)
export const dynamic = 'force-dynamic'

// Проверяем наличие переменных окружения
const db = adminDatabase()
const supabase = db ? createClient(db.url, db.key) : null

export async function GET(request: NextRequest) {
  // Если Supabase не настроен, возвращаем пустые данные
  if (!supabase) {
    return NextResponse.json([])
  }

  try {
    const { searchParams } = new URL(request.url)
    const featured = searchParams.get('featured')
    const limit = searchParams.get('limit')
    const source = searchParams.get('source')

    let query = supabase
      .from('reviews')
      .select(publicColumns)
      .eq('is_published', true)
      .order('created_at', { ascending: false })

    // Фильтр по рекомендуемым
    if (featured === 'true') {
      query = query.eq('is_featured', true)
    }

    // Фильтр по источнику
    if (source) {
      query = query.eq('source', source)
    }

    // Лимит результатов
    if (limit) {
      query = query.limit(parseInt(limit))
    }

    const { data: reviews, error } = await query

    if (error) {
      console.error('Error fetching reviews:')
      return NextResponse.json({ error: 'Operation failed' }, { status: 500 })
    }

    return NextResponse.json((reviews || []).filter(published).map(publicReview))
  } catch (error) {
    console.error('Error in reviews API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  if (!supabase) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
  }

  try {
    const body = await request.json().catch(() => null)
    if (!validReview(body, "submission") || !body.name || !body.rating || !body.text) return invalidReview()
    const { name, company, email, phone, rating, text } = body
    const { error } = await supabase.from("reviews").insert([{
      name, company, email, phone, rating: Number(rating), text,
      source: "manual", is_published: false, is_featured: false,
      published_at: null, created_at: new Date().toISOString(),
    }])
    if (error) return NextResponse.json({ error: "Operation failed" }, { status: 500 })
    return NextResponse.json({ success: true }, { status: 201 })
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
