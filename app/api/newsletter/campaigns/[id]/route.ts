import { newsletterDatabase, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_KEY

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase environment variables not configured")
  }

  return createClient(supabaseUrl, supabaseKey)
}

// Получение конкретной кампании
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
  const denied = requirePermission(request, "campaigns.read")
  if (denied) return denied
  if (!newsletterDatabase()) return unavailable()
  try {
    const supabase = getSupabaseClient()
    const { data: campaign, error } = await supabase
      .from('newsletter_campaigns')
      .select('*')
      .eq('id', params.id)
      .single()

    if (error) {
      console.error('Supabase error:')
      return NextResponse.json({ error: 'Кампания не найдена' }, { status: 404 })
    }

    return NextResponse.json({ campaign })
  } catch (error) {
    console.error('Error fetching campaign:')
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
  }
}

// Обновление кампании
export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
  const denied = requirePermission(request, "campaigns.manage")
  if (denied) return denied
  if (!newsletterDatabase()) return unavailable()
  try {
    const supabase = getSupabaseClient()
    const { subject, content, scheduled_at, status } = await request.json()

    const { data: campaign, error } = await supabase
      .from('newsletter_campaigns')
      .update({
        subject,
        content,
        scheduled_at,
        status,
        updated_at: new Date().toISOString()
      })
      .eq('id', params.id)
      .select()
      .single()

    if (error) {
      console.error('Supabase error:')
      return NextResponse.json({ error: 'Ошибка обновления кампании' }, { status: 500 })
    }

    return NextResponse.json({ campaign })
  } catch (error) {
    console.error('Error updating campaign:')
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
  }
}

// Удаление кампании
export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  const denied = requirePermission(request, "campaigns.delete")
  if (denied) return denied
  if (!newsletterDatabase()) return unavailable()
  try {
    const supabase = getSupabaseClient()
    const { error } = await supabase
      .from('newsletter_campaigns')
      .delete()
      .eq('id', params.id)

    if (error) {
      console.error('Supabase error:')
      return NextResponse.json({ error: 'Ошибка удаления кампании' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting campaign:')
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
