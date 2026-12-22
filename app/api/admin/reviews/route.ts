import { requireAdmin } from "@/lib/auth"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from "@supabase/supabase-js"
import { adminDatabase, unavailable } from "@/lib/server-config"

export async function GET(request: Request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)

  try {
    const { data: reviews, error } = await supabase
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching reviews:')
      return NextResponse.json({ error: "Ошибка операции" }, { status: 500 })
    }

    // Calculate stats
    const total = reviews.length
    const published = reviews.filter(r => r.is_published).length
    const featured = reviews.filter(r => r.is_featured).length
    const avgRating = reviews.length > 0 ? 
      Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10 : 0

    return NextResponse.json({
      reviews,
      stats: {
        total,
        published,
        featured,
        avgRating
      }
    }, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      }
    })
  } catch (error) {
    console.error('Error in admin reviews API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)

  try {
    const { id, updates } = await request.json()

    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 })
    }

    // Специальная логика для публикации отзыва
    if (updates.is_published === true) {
      // Проверяем, не был ли отзыв уже опубликован
      const { data: currentReview } = await supabase
        .from('reviews')
        .select('is_published, published_at')
        .eq('id', id)
        .single()

      if (currentReview && !currentReview.is_published && !currentReview.published_at) {
        updates.published_at = new Date().toISOString()
      }
    } else if (updates.is_published === false) {
      updates.published_at = null
    }

    const { data: review, error } = await supabase
      .from('reviews')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      console.error('Error updating review:')
      return NextResponse.json({ error: "Ошибка операции" }, { status: 500 })
    }

    return NextResponse.json({ review })
  } catch (error) {
    console.error('Error in admin reviews PATCH API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)

  try {
    const { id } = await request.json()

    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 })
    }

    const { error } = await supabase
      .from('reviews')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Error deleting review:')
      return NextResponse.json({ error: "Ошибка операции" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error in admin reviews DELETE API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
