import { publicColumns, publicReview, published, adminColumns, adminReview, validReview, invalidReview } from "@/lib/review-fields"
import { adminDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Проверяем наличие переменных окружения
const db = adminDatabase()
const supabase = db ? createClient(db.url, db.key) : null

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  if (!supabase) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
  }

  try {
    const { data: review, error } = await supabase
      .from('reviews')
      .select(publicColumns)
      .eq('is_published', true)
      .eq('id', params.id)
      .single()

    if (error || !review || !published(review)) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 })
    }

    return NextResponse.json({ review: publicReview(review) })
  } catch (error) {
    console.error('Error in review GET API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requirePermission(request, "reviews.moderate")
  if (denied) return denied
  if (!supabase) return unavailable()

  try {
    const body = await request.json().catch(() => null)
    if (!validReview(body, "edit")) return invalidReview()
    const { name, company, email, phone, rating, text, source, is_published, is_featured, admin_notes } = body

    // Валидация обязательных полей
    if (!name || !rating || !text) {
      return NextResponse.json({ error: 'Name, rating, and text are required' }, { status: 400 })
    }

    if (rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Rating must be between 1 and 5' }, { status: 400 })
    }

    const updateData: any = {
      name,
      company,
      email,
      phone,
      rating,
      text,
      source,
      is_published,
      is_featured,
      admin_notes
    }

    // Если отзыв публикуется впервые, устанавливаем published_at
    if (is_published) {
      const { data: currentReview } = await supabase
        .from('reviews')
        .select('is_published, published_at')
        .eq('id', params.id)
        .single()

      if (currentReview && !currentReview.is_published && !currentReview.published_at) {
        updateData.published_at = new Date().toISOString()
      }
    } else if (is_published === false) {
      updateData.published_at = null
    }

    const { data: review, error } = await supabase
      .from('reviews')
      .update(updateData)
      .eq('id', params.id)
      .select(adminColumns)
      .single()

    if (error) {
      console.error('Error updating review:')
      return NextResponse.json({ error: 'Failed to update review' }, { status: 500 })
    }

    return NextResponse.json({ review: adminReview(review) })
  } catch (error) {
    console.error('Error in review PUT API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requirePermission(request, "reviews.moderate")
  if (denied) return denied
  if (!supabase) return unavailable()

  try {
    const { id } = params
    const updates = await request.json().catch(() => null)
    if (!validReview(updates, "moderation")) return invalidReview()
    if ("is_published" in updates) updates.published_at = updates.is_published ? new Date().toISOString() : null

    const { data: review, error } = await supabase
      .from('reviews')
      .update(updates)
      .eq('id', id)
      .select(adminColumns)
      .single()

    if (error) {
      console.error('Error updating review:')
      return NextResponse.json({ error: "Ошибка операции" }, { status: 500 })
    }

    return NextResponse.json(adminReview(review))
  } catch (error) {
    console.error('Error in reviews PATCH API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requirePermission(request, "reviews.delete")
  if (denied) return denied
  if (!supabase) return unavailable()

  try {
    const { id } = params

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
    console.error('Error in reviews DELETE API:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
export const dynamic = "force-dynamic"
