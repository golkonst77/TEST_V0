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

// Получение списка кампаний
export async function GET(request: Request) {
  const denied = requirePermission(request, "campaigns.read")
  if (denied) return denied
  if (!newsletterDatabase()) return unavailable()
  try {
    const supabase = getSupabaseClient()
    
    const { data: campaigns, error } = await supabase
      .from('newsletter_campaigns')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Supabase error:')
      return NextResponse.json({ error: "Ошибка операции" }, { status: 500 })
    }

    return NextResponse.json(campaigns)
  } catch (error) {
    console.error('API error:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// Создание новой кампании
export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "campaigns.manage")
  if (denied) return denied
  if (!newsletterDatabase()) return unavailable()
  try {
    const supabase = getSupabaseClient()
    
    const { subject, content, scheduledAt } = await request.json()

    if (!subject || !content) {
      return NextResponse.json({ error: 'Subject and content are required' }, { status: 400 })
    }

    const campaignData: any = {
      subject,
      content,
      status: scheduledAt ? 'scheduled' : 'draft',
    }

    if (scheduledAt) {
      campaignData.scheduled_at = scheduledAt
    }

    const { data: campaign, error } = await supabase
      .from('newsletter_campaigns')
      .insert([campaignData])
      .select()
      .single()

    if (error) {
      console.error('Supabase error:')
      return NextResponse.json({ error: "Ошибка операции" }, { status: 500 })
    }

    return NextResponse.json(campaign)
  } catch (error) {
    console.error('API error:')
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export const dynamic = "force-dynamic"
