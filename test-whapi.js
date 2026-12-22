const token = process.env.WHAPI_TOKEN
if (!token?.trim()) throw new Error("WHAPI_TOKEN is required")
import fetch from 'node-fetch';

const url = 'https://gate.whapi.cloud/messages/text';
const phone = '79106000612'; // <-- Тестовый номер
const message = 'Тестовое сообщение от WHAPI';

fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({
    to: phone,
    body: message
  })
})
  .then(res => res.json())
  .then(() => console.log("WHAPI request completed"))
  .catch(() => console.error("WHAPI request failed"));
