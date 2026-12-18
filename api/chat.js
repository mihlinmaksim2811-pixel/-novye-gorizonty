export const config = {
  api: { bodyParser: { sizeLimit: '4mb' } }
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Telegram-Init-Data');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { type, payload = {}, context } = req.body || {};
  const GROQ_API_KEY = process.env.GROQ_API_KEY;
  if (!GROQ_API_KEY) return res.status(500).json({ error: 'Нет GROQ_API_KEY в настройках Vercel' });

  let systemPrompt = '';
  let modelToUse = 'openai/gpt-oss-20b';
  let messages = [];
  let isJson = false;

  if (type === 'relocation') {
    isJson = true;
    systemPrompt = 'Ты эксперт по релокации. Подбери 3 страны под ответы пользователя. ПРАВИЛА: 1. Проценты совпадения СТРОГО РАЗНЫЕ (например 87%, 74%, 62%). 2. Предлагай разнообразные страны. 3. Учитывай бюджет, климат, язык. 4. ОТВЕТ СТРОГО В ФОРМАТЕ JSON, БЕЗ MARKDOWN. Формат: {"countries":[{"name":"Страна","flag":"🏳️","match":"87%","shortDesc":"2 предложения","visa":"Безвиз 90 дней","budget":"$1000-1500","climate":"Субтропики","language":"Английский","fullPlan":"3 абзаца: виза, аренда, бюджет, работа, риски"}]}';
    const answers = Object.entries(payload).map(([k, v]) => 'Вопрос ' + (parseInt(k) + 1) + ': ' + v).join('\n');
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: 'Ответы пользователя:\n' + answers }];

  } else if (type === 'city-guide') {
    isJson = true;
    systemPrompt = 'Ты опытный тревел-гид. Пользователь называет город. Выдай 4 достопримечательности. СТРОГО JSON без текста. Формат: {"city":"Город","attractions":[{"name":"Место","desc":"1-2 предложения"}]}';
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: 'Город: ' + payload.city }];

  } else if (type === 'translate') {
    isJson = true;
    systemPrompt = `Ты профессиональный переводчик. Переведи текст на язык: ${payload.lang}. СТРОГО JSON. Формат: {"original":"Исходный","translation":"Перевод","phonetic":"Транскрипция русскими буквами, как прочитать"}`;
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: payload.text }];

  } else if (type === 'career-advice') {
    systemPrompt = `Ты HR-эксперт по международному рынку. Профессия "${payload.profession}", Страна "${payload.country}". Дай: 1. Средняя зарплата. 2. 3 сайта для поиска работы (просто названия, без ссылок). 3. Совет по резюме. Обычным текстом, без markdown.`;
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: 'Помоги с поиском работы.' }];

  } else if (type === 'expert') {
    systemPrompt = 'Ты эксперт по релокации. Отвечай на русском, обычным текстом без markdown, абзацами. Не вставляй рекламные ссылки. Давай конкретные советы по визам, жилью, бюджету и жизни.';
    messages = [{ role: 'system', content: systemPrompt }];
    if (context) messages.push({ role: 'user', content: 'Контекст: ' + context });
    messages.push(...payload);

  } else if (type === 'psychologist') {
    systemPrompt = 'Ты психолог. Отвечай на русском языке обычным текстом. Будь тёплым и поддерживающим. Не используй markdown. Отвечай короткими абзацами. Не ставь диагнозы.';
    messages = [{ role: 'system', content: systemPrompt }];
    if (context) messages.push({ role: 'user', content: 'Контекст: ' + context });
    messages.push(...payload);

  } else if (type === 'travel-plan') {
    systemPrompt = 'Ты турагент. Составь подробный план поездки: маршрут по дням, что посмотреть, примерный бюджет, советы по транспорту и жилью. Без ссылок, без рекламы, обычным текстом, без markdown.';
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: `Куда: ${payload.to}, Откуда: ${payload.from}, Даты: ${payload.dates}, Бюджет: ${payload.budget}` }];

  } else if (type === 'doc-analyze') {
    modelToUse = 'llama-3.2-11b-vision-preview';
    systemPrompt = 'Проанализируй фото паспорта. Извлеки: 1. Срок действия. 2. Сколько месяцев осталось. 3. Предупреди, если меньше 6 месяцев. Пиши обычным текстом, без markdown.';
    messages = [{ role: 'user', content: [{ type: 'text', text: systemPrompt }, { type: 'image_url', image_url: { url: payload.imageBase64 } }] }];

  } else if (type === 'contract-analyze') {
    modelToUse = 'llama-3.2-11b-vision-preview';
    systemPrompt = 'Ты юридический ИИ-помощник. Проанализируй фото договора аренды. Найди: 1. Скрытые комиссии и штрафы. 2. Условия возврата залога. 3. Штраф за досрочное расторжение. Пиши на русском, без markdown.';
    messages = [{ role: 'user', content: [{ type: 'text', text: systemPrompt }, { type: 'image_url', image_url: { url: payload.imageBase64 } }] }];

  } else if (type === 'visa-check') {
    modelToUse = 'llama-3.2-11b-vision-preview';
    systemPrompt = 'Ты эксперт по визам. Проверь фото на визу. Требования: белый фон, лицо прямо, нейтральное выражение, без очков и головных уборов, хорошее освещение. Напиши, подходит ли фото или что исправить. Текст без markdown.';
    messages = [{ role: 'user', content: [{ type: 'text', text: systemPrompt }, { type: 'image_url', image_url: { url: payload.imageBase64 } }] }];
  }

  const models = modelToUse === 'llama-3.2-11b-vision-preview'
    ? [modelToUse]
    : ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];

  let result = null;
  let lastError = null;

  for (const model of models) {
    try {
      const requestBody = {
        model,
        messages,
        temperature: isJson ? 0.2 : 0.7,
        max_tokens: 2048
      };
      if (isJson) requestBody.response_format = { type: 'json_object' };

      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + GROQ_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      const data = await response.json();
      if (!data.error && data.choices?.[0]?.message?.content) {
        result = data.choices[0].message.content;
        break;
      } else if (data.error) {
        lastError = data.error.message;
      }
    } catch (e) {
      lastError = e.message;
    }
  }

  if (!result) return res.status(500).json({ error: 'Groq: ' + (lastError || 'Все модели недоступны') });

  if (type === 'relocation') {
    try {
      let clean = String(result).replace(/```json|```/g, '').trim();
      const s = clean.indexOf('{'), e = clean.lastIndexOf('}');
      if (s !== -1 && e !== -1) clean = clean.substring(s, e + 1);
      const parsed = JSON.parse(clean);
      for (const c of parsed.countries || []) {
        c.planPreview = (c.fullPlan || '').substring(0, 180).trim() + '…';
      }
      return res.status(200).json({ result: JSON.stringify(parsed) });
    } catch (e) {
      return res.status(200).json({ result });
    }
  }

  return res.status(200).json({ result });
}
