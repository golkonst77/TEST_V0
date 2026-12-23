import { newsletterDatabase, sendsayConfigured, unavailable } from "@/lib/server-config"
import { requirePermission } from "@/lib/permissions"
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSendsayService } from "@/lib/sendsay-service";

function getSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase environment variables not configured");
  }

  return createClient(supabaseUrl, supabaseKey);
}

export async function POST(request: Request) {
  const denied = requirePermission(request, "integrations.execute")
  if (denied) return denied
  if (!newsletterDatabase() || !sendsayConfigured()) return unavailable()
  try {
    console.log('🔄 Начинаем синхронизацию подписчиков с Sendsay...');
    
    const supabase = getSupabaseClient();
    
    // Получаем сервис Sendsay
    const sendsayService = getSendsayService();
    
    // Проверяем соединение
    const isConnected = await sendsayService.verifyConnection();
    if (!isConnected) {
      return NextResponse.json({ 
        error: 'Не удается подключиться к Sendsay',
        mode: 'simulation'
      }, { status: 500 });
    }
    
    // Получаем всех подписчиков из базы данных
    const { data: subscribers, error: subscribersError } = await supabase
      .from('newsletter_subscribers')
      .select('*');
    
    if (subscribersError) {
      console.error('Ошибка получения подписчиков:');
      return NextResponse.json({ error: 'Ошибка получения подписчиков' }, { status: 500 });
    }
    
    if (!subscribers || subscribers.length === 0) {
      return NextResponse.json({ 
        message: 'Нет подписчиков для синхронизации',
        synced: 0,
        errors: 0
      });
    }
    
    let syncedCount = 0;
    let errorsCount = 0;
    const results = [];

    // Синхронизируем каждого подписчика
    for (const subscriber of subscribers) {
      try {
        if (subscriber.is_active) {
          // Добавляем активного подписчика
          const success = await sendsayService.addSubscriber(subscriber.email);
          if (success) {
            syncedCount++;
            results.push({
              email: subscriber.email,
              action: 'added',
              success: true
            });
          } else {
            errorsCount++;
            results.push({
              email: subscriber.email,
              action: 'add_failed',
              success: false
            });
          }
        } else {
          // Удаляем неактивного подписчика
          const success = await sendsayService.removeSubscriber(subscriber.email);
          if (success) {
            syncedCount++;
            results.push({
              email: subscriber.email,
              action: 'removed',
              success: true
            });
          } else {
            errorsCount++;
            results.push({
              email: subscriber.email,
              action: 'remove_failed',
              success: false
            });
          }
        }
        
        // Небольшая задержка между запросами
        await new Promise(resolve => setTimeout(resolve, 100));
        
      } catch (error) {
        console.error("[app/api/newsletter/sync-sendsay] Operation failed");
        errorsCount++;
        results.push({
          email: subscriber.email,
          action: 'error',
          success: false,
          error: 'Неизвестная ошибка'
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: `Синхронизация завершена: обработано ${subscribers.length} подписчиков`,
      total: subscribers.length,
      synced: syncedCount,
      errors: errorsCount,
      results: results.slice(0, 10), // Показываем только первые 10 результатов
      mode: results.length > 0 && results[0].email ? 'sendsay' : 'simulation'
    });
    
  } catch (error) {
    console.error('Ошибка синхронизации с Sendsay:');
    return NextResponse.json({ 
      error: 'Ошибка синхронизации с Sendsay',
      details: 'Неизвестная ошибка'
    }, { status: 500 });
  }
}

// Получение статуса синхронизации
export async function GET(request: Request) {
  const denied = requirePermission(request, "integrations.read")
  if (denied) return denied
  if (!newsletterDatabase() || !sendsayConfigured()) return unavailable()
  try {
    const supabase = getSupabaseClient();
    const sendsayService = getSendsayService();
    
    // Проверяем соединение
    const isConnected = await sendsayService.verifyConnection();
    
    // Получаем количество подписчиков
    const { data: subscribers, error } = await supabase
      .from('newsletter_subscribers')
      .select('is_active');
    
    if (error) {
      return NextResponse.json({ error: 'Ошибка получения данных' }, { status: 500 });
    }
    
    const activeCount = subscribers?.filter(s => s.is_active).length || 0;
    const inactiveCount = subscribers?.filter(s => !s.is_active).length || 0;
    
    return NextResponse.json({
      connected: isConnected,
      total_subscribers: subscribers?.length || 0,
      active_subscribers: activeCount,
      inactive_subscribers: inactiveCount,
      last_sync: null, // Можно добавить в базу данных время последней синхронизации
      mode: isConnected ? 'sendsay' : 'simulation'
    });
    
  } catch (error) {
    console.error('Ошибка получения статуса:');
    return NextResponse.json({ error: 'Ошибка получения статуса' }, { status: 500 });
  }
}

export const dynamic = "force-dynamic"
