import { adminVideoColumns, adminVideo, validReview, invalidReview } from "@/lib/review-fields"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from "@supabase/supabase-js"
import { adminDatabase, unavailable } from "@/lib/server-config"

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requirePermission(request, "reviews.moderate")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const id = params.id
    const body = await request.json().catch(() => null)
    if (!validReview(body, "videoEdit")) return invalidReview()
    
    const { data, error } = await supabase
      .from('video_reviews')
      .update(body)
      .eq('id', id)
      .select(adminVideoColumns)

    if (error) {
      console.error('Ошибка обновления видеоотзыва:')
      return NextResponse.json({ 
        error: 'Ошибка обновления отзыва' 
      }, { status: 500 })
    }

    if (!data || data.length === 0) {
      return NextResponse.json({ 
        error: 'Отзыв не найден' 
      }, { status: 404 })
    }

    return NextResponse.json({ 
      success: true, 
      review: adminVideo(data[0])
    })

  } catch (error) {
    console.error('Ошибка API обновления видеоотзыва:')
    return NextResponse.json({ 
      error: 'Внутренняя ошибка сервера' 
    }, { status: 500 })
  }
}

// DELETE - удалить видеоотзыв
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requirePermission(request, "reviews.delete")
  if (denied) return denied
  const db = adminDatabase()
  if (!db) return unavailable()
  const supabase = createClient(db.url, db.key)
  try {
    const id = params.id
    
    const { data, error } = await supabase
      .from('video_reviews')
      .delete()
      .eq('id', id)
      .select(adminVideoColumns)

    if (error) {
      console.error('Ошибка удаления видеоотзыва:')
      return NextResponse.json({ 
        error: 'Ошибка удаления отзыва' 
      }, { status: 500 })
    }

    if (!data || data.length === 0) {
      return NextResponse.json({ 
        error: 'Отзыв не найден' 
      }, { status: 404 })
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Отзыв удален' 
    })

  } catch (error) {
    console.error('Ошибка API удаления видеоотзыва:')
    return NextResponse.json({ 
      error: 'Внутренняя ошибка сервера' 
    }, { status: 500 })
  }
} 