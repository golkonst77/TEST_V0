import { requirePermission } from "@/lib/permissions"
import { NextRequest } from 'next/server';
import { configured, unavailable } from "@/lib/server-config"

export async function POST(request: NextRequest) {
  const denied = requirePermission(request, "integrations.execute")
  if (denied) return denied
  const token = process.env.WHAPI_TOKEN
  if (!configured(token)) return unavailable()
  try {
    const { phone, filePath, caption } = await request.json();

    // Приводим номер к формату 79XXXXXXXXX
    const cleanPhone = phone.replace(/\D/g, '').replace(/^8/, '7');
    if (cleanPhone.length !== 11) {
      return new Response(JSON.stringify({ error: 'Неверный формат номера' }), { 
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Проверяем доступность файла
    try {
      const fileCheck = await fetch(filePath, { method: 'HEAD' });
      if (!fileCheck.ok) {
        return new Response(JSON.stringify({ error: 'Файл недоступен' }), { 
          status: 404,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    } catch (error) {
      return new Response(JSON.stringify({ error: 'Файл недоступен' }), { 
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Отправляем запрос в WHAPI
    
    const payload = {
      to: cleanPhone,
      media: filePath,
      caption: caption || ''
    };

    // Используем правильный URL согласно документации
    const requestBody = JSON.stringify(payload);
    
    const whapiResponse = await fetch('https://gate.whapi.cloud/messages/document', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: requestBody
    });

    // Получаем текст ответа для анализа
    const responseText = await whapiResponse.text();

    if (!whapiResponse.ok) {
      return new Response(JSON.stringify({ error: 'Ошибка отправки в WhatsApp', status: whapiResponse.status }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    try {
      JSON.parse(responseText);
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (error) {
      return new Response(JSON.stringify({ error: 'Ошибка обработки ответа сервера' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Внутренняя ошибка сервера' }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
} 