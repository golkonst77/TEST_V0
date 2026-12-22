const token = process.env.WHAPI_TOKEN
if (!token?.trim()) throw new Error("WHAPI_TOKEN is required")
const fetch = require('node-fetch');

async function testWhapi() {
  const payload = {
    to: '79106000612',
    media: 'https://qbjcdftphxredexkwsui.supabase.co/storage/v1/object/public/checklists/1751882441466_Kak-izbezhat-blokirovki-scheta.pdf',
    caption: 'Test PDF'
  };


  try {
    const response = await fetch('https://gate.whapi.cloud/messages/document', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const responseText = await response.text();

    if (!response.ok) {
      console.error('Error:');
    } else {
      console.log('Success!');
    }
  } catch (error) {
    console.error('Network error:');
  }
}

testWhapi(); 