const token = process.env.WHAPI_TOKEN
if (!token?.trim()) throw new Error("WHAPI_TOKEN is required")
const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

async function testWhatsAppAPI() {
  console.log('🧪 Тестируем WhatsApp API...\n');
  
  // Тест 1: Проверка текстового сообщения
  console.log('1️⃣ Тестируем отправку текстового сообщения...');
  try {
         const response = await fetch('https://gate.whapi.cloud/messages/text', {
       method: 'POST',
       headers: {
         'Content-Type': 'application/json',
         'Authorization': `Bearer ${token}`,
       },
      body: JSON.stringify({
        to: '79106000612', // Тестовый номер
        body: 'Тестовое сообщение от API',
      }),
    });
    
    const result = await response.text();
    
    if (response.ok) {
      console.log('✅ Текстовое сообщение отправлено успешно!\n');
    } else {
      console.log('❌ Ошибка отправки текстового сообщения\n');
    }
  } catch (error) {
  }
  
  // Тест 2: Проверка статуса API
  console.log('2️⃣ Проверяем статус API...');
  try {
         const response = await fetch('https://gate.whapi.cloud/status', {
       method: 'GET',
       headers: {
         'Authorization': `Bearer ${token}`,
       },
    });
    
    const result = await response.text();
    
    if (response.ok) {
      console.log('✅ API доступен!\n');
    } else {
      console.log('❌ API недоступен\n');
    }
  } catch (error) {
  }
  
  // Тест 3: Проверка баланса
  console.log('3️⃣ Проверяем баланс...');
  try {
         const response = await fetch('https://gate.whapi.cloud/balance', {
       method: 'GET',
       headers: {
         'Authorization': `Bearer ${token}`,
       },
    });
    
    const result = await response.text();
    
    if (response.ok) {
      console.log('✅ Баланс получен!\n');
    } else {
      console.log('❌ Не удалось получить баланс\n');
    }
  } catch (error) {
  }
  
  console.log('🏁 Тестирование завершено!');
}

testWhatsAppAPI().catch(() => console.error("WHAPI request failed"));
