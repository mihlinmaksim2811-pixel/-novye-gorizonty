export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  
  const { type, payload, context } = req.body;
  const GROQ_API_KEY = process.env.GROQ_API_KEY;
  
  if (!GROQ_API_KEY) {
    return res.status(500).json({ error: 'Нет ключа GROQ_API_KEY в настройках Vercel' });
  }
  
  let systemPrompt = '';
  
  if (type === 'relocation') {
    systemPrompt = 'Ты эксперт по релокации. Подбери 3 страны под ответы пользователя. ПРАВИЛА: 1. Проценты разные: от 55 до 89. 2. НЕ давай Грузию и Португалию по умолчанию. 3. Малый бюджет = нет ОАЭ/Израиля/Португалии. 4. Нет английского = нет Испании/Чехии. 5. Учитывай детей, животных, страхи. ОТВЕТ СТРОГО В ФОРМАТЕ JSON, БЕЗ MARKDOWN: {"countries":[{"name":"Страна","flag":"🏳️","match":"72%","shortDesc":"2 предложения почему подходит","fullPlan":"3 абзаца: виза, аренда, бюджет, работа, риски"}]} Начни ответ сразу с { и закончи }.';
  } else if (type === 'expert') {
    systemPrompt = 'Ты эксперт по релокации. Отвечай на русском, обычным текстом без markdown и звёздочек, абзацами. Если спрашивают про билеты — добавь в конце отдельной строкой: [FLIGHT:откуда|куда|ГГГГ-ММ-ДД|ГГГГ-ММ-ДД] (если даты нет — ставь 0). Если про жильё: [HOTEL:город]. Если про eSIM: [ESIM:страна]. Если про экскурсии: [TOUR:город]. Если про такси: [TAXI:город]. Токен — отдельной строкой в самом конце.';
  } else if (type === 'psychologist') {
    systemPrompt = 'Ты психолог. Отвечай на русском языке обычным текстом. Будь тёплым и поддерживающим. Не используй markdown. Отвечай короткими абзацами. Не ставь диагнозы.';
  }
  
  const messages = [{ role: 'system', content: systemPrompt }];
  
  if (type === 'relocation') {
    const answers = Object.entries(payload).map(([k, v]) => 'Вопрос ' + (parseInt(k) + 1) + ': ' + v).join('\n');
    messages.push({ role: 'user', content: 'Ответы пользователя:\n' + answers });
  } else if (type === 'expert' || type === 'psychologist') {
    if (context) messages.push({ role: 'user', content: 'Контекст: ' + context });
    messages.push(...payload);
  }

  // Список самых популярных моделей Groq (если одна не работает, пробуем следующую)
  const models = ['llama3-8b-8192', 'mixtral-8x7b-32768', 'gemma2-9b-it', 'llama-3.1-8b-instant'];
  let result = null;
  let lastError = null;

  for (const model of models) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + GROQ_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: model,
          messages: messages,
          temperature: type === 'relocation' ? 0.3 : 0.7,
          max_tokens: 2048
        })
      });
      
      const data = await response.json();
      
      if (!data.error && data.choices?.[0]?.message?.content) {
        result = data.choices[0].message.content;
        break; // УРА! Модель ответила, выходим из цикла
      } else if (data.error) {
        lastError = data.error.message;
      }
    } catch (e) {
      lastError = e.message;
    }
  }

  if (!result) {
    return res.status(500).json({ error: 'Groq: ' + lastError });
  }
    
  if (type === 'relocation') {
    result = result.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const start = result.indexOf('{');
    const end = result.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      result = result.substring(start, end + 1);
    }
  }
  
  return res.status(200).json({ result });
}
