import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from 'next/server'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getSendsayService } from '@/lib/sendsay-service'

import { newsletterDatabase, sendsayConfigured, unavailable } from "@/lib/server-config"

const logEmailResults = async (supabase: SupabaseClient, campaignId: string, emails: string[], success: boolean) => {
  const logs = emails.map(email => ({
    campaign_id: campaignId,
    email: email,
    status: success ? 'sent' : 'failed',
    error_message: success ? null : 'Ошибка отправки',
    sent_at: new Date().toISOString()
  }));
  
  if (logs.length > 0) {
    const { error } = await supabase
      .from('newsletter_logs')
      .insert(logs);
    
    if (error) {
      console.error('Ошибка записи логов:');
    }
  }
};

// Отправка кампании
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const denied = requirePermission(request, "campaigns.send")
  if (denied) return denied
  try {
    const campaignId = params.id
    
    // Получаем кампанию
    const db = newsletterDatabase()
    if (!db || !sendsayConfigured()) return unavailable()
    const supabase = createClient(db.url, db.key)
    const { data: campaign, error: campaignError } = await supabase
      .from('newsletter_campaigns')
      .select('*')
      .eq('id', campaignId)
      .single()

    if (campaignError || !campaign) {
      return NextResponse.json({ error: 'Кампания не найдена' }, { status: 404 })
    }

    if (campaign.status === 'sent') {
      return NextResponse.json({ error: 'Кампания уже отправлена' }, { status: 400 })
    }

    // Получаем активных подписчиков
    const { data: subscribers, error: subscribersError } = await supabase
      .from('newsletter_subscribers')
      .select('*')
      .eq('is_active', true)

    if (subscribersError) {
      console.error('Ошибка получения подписчиков:')
      return NextResponse.json({ error: 'Ошибка получения подписчиков' }, { status: 500 })
    }

    if (!subscribers || subscribers.length === 0) {
      return NextResponse.json({ error: 'Нет активных подписчиков' }, { status: 400 })
    }

    try {
      // Получаем сервис Sendsay
      const sendsayService = getSendsayService()
      
      // Подготавливаем данные для отправки
      const emailCampaign = {
        subject: campaign.subject,
        content: campaign.content,
        recipients: subscribers.map(sub => sub.email).filter(Boolean)
      }
      
      // Отправляем через Sendsay
      const sendResult = await sendsayService.sendCampaign(emailCampaign)
      
      if (!sendResult.success || sendResult.mode !== "sendsay") return unavailable()

      // Логируем результаты
      await logEmailResults(
        supabase,
        campaignId, 
        emailCampaign.recipients, 
        sendResult.success
      )
      
      // Обновляем статус кампании
      const { error: updateError } = await supabase
        .from('newsletter_campaigns')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          sent_count: sendResult.sent,
          failed_count: sendResult.failed
        })
        .eq('id', campaignId)

      if (updateError) {
        console.error('Ошибка обновления кампании:')
      }
      
      const message = "Кампания отправлена через Sendsay"
      return NextResponse.json({
        success: true,
        message,
        sent_count: sendResult.sent,
        failed_count: sendResult.failed,
        mode: sendResult.mode,
        campaign_id: campaignId,
      })
      
    } catch (sendError) {
      console.error('Ошибка отправки кампании:')
      
      // Логируем неудачную отправку
      await logEmailResults(
        supabase,
        campaignId, 
        subscribers.map(sub => sub.email).filter(Boolean), 
        false
      )
      
      // Обновляем статус на ошибку
      await supabase
        .from('newsletter_campaigns')
        .update({
          status: 'draft', // Возвращаем в черновик при ошибке
          failed_count: subscribers.length
        })
        .eq('id', campaignId)
      
      return NextResponse.json({ 
        error: 'Ошибка отправки кампании',
      }, { status: 500 })
    }
    
  } catch (error) {
    console.error('Общая ошибка API:')
    return NextResponse.json({ error: 'Внутренняя ошибка сервера' }, { status: 500 })
  }
} 