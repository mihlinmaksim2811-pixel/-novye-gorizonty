export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4mb'
    }
  }
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Telegram-Init-Data');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { type, payload = {}, context } = req.body || {};
  const GROQ_API_KEY = process.env.GROQ_API_KEY;

  if (!GROQ_API_KEY) {
    console.error('❌ GROQ_API_KEY не задан в переменных окружения Vercel');
    return res.status(500).json({ error: 'Нет GROQ_API_KEY в переменных окружения Vercel' });
  }

  const TEXT_MODELS = ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile'];
  const VISION_MODEL = 'llama-3.2-11b-vision-preview';

  let systemPrompt = '';
  let messages = [];
  let modelToUse = TEXT_MODELS;
  let isVision = false;
  let needJson = false;

  switch (type) {
    case 'relocation': {
      needJson = true;
      systemPrompt = 'Ты эксперт по релокации. Подбери 3 страны. ПРАВИЛА: 1. Проценты совпадения РАЗНЫЕ. 2. Ответ ТОЛЬКО валидный JSON, без ```json и без текста вокруг. Начни с { и закончи }. Формат: {"countries":[{"name":"Страна","flag":"🏳️","match":"87%","shortDesc":"2 предложения","visa":"Безвиз 90 дней","budget":"$1000-1500","climate":"Субтропики","language":"Английский","fullPlan":"3 абзаца: виза, аренда, бюджет, работа, риски"}]}';
      const answers = Object.entries(payload).map(([k, v]) => `Вопрос ${parseInt(k) + 1}: ${v}`).join('\n');
      messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: 'Ответы пользователя:\n' + answers }
      ];
      break;
    }

    case 'city-guide': {
      needJson = true;
      if (!payload.city) return res.status(400).json({ error: 'city не указан' });
      systemPrompt = 'Ты опытный тревел-гид. Выдай 4 достопримечательности города. СТРОГО JSON без текста. Формат: {"city":"Город","attractions":[{"name":"Место","desc":"1-2 предложения"}]}';
      messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: 'Город: ' + payload.city }
      ];
      break;
    }

    case 'translate': {
      needJson = true;
      if (!payload.text) return res.status(400).json({ error: 'text пуст' });
      if (!payload.lang) return res.status(400).json({ error: 'lang не указан' });
      systemPrompt = `Ты профессиональный переводчик. Переведи текст на язык: ${payload.lang}. СТРОГО JSON без текста. Формат: {"original":"Исходный текст","translation":"Перевод","phonetic":"Транскрипция русскими буквами"}`;
      messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: payload.text }
      ];
      break;
    }

    case 'career-advice': {
      if (!payload.profession || !payload.country) return res.status(400).json({ error: 'profession и country обязательны' });
      systemPrompt = `Ты HR-эксперт. Профессия: "${payload.profession}", Страна: "${payload.country}". Дай ответ обычным текстом, без markdown: 1. Средняя зарплата. 2. Топ-3 сайта для поиска работы. 3. Совет по резюме под местный рынок.`;
      messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: 'Помоги с поиском работы.' }
      ];
      break;
    }

    case 'expert': {
      systemPrompt = 'Ты эксперт по релокации. Отвечай текстом без markdown. Если пользователь спрашивает про билеты — добавь в конце: [FLIGHT:откуда|куда|ГГГГ-ММ-ДД|ГГГГ-ММ-ДД]. Если про жильё: [HOTEL:город]. Если про связь: [ESIM:страна]. Если про экскурсии: [TOUR:город]. Ссылки добавляй только если пользователь явно спрашивает об этом.';
      messages = [{ role: 'system', content: systemPrompt }];
      if (context) messages.push({ role: 'user', content: 'Контекст: ' + context });
      if (Array.isArray(payload)) messages.push(...payload);
      else messages.push({ role: 'user', content: String(payload) });
      break;
    }

    case 'psychologist': {
      systemPrompt = 'Ты тёплый, эмпатичный психолог. Отвечай текстом, без markdown. Поддержи, задай уточняющий вопрос, не давай готовых решений.';
      messages = [{ role: 'system', content: systemPrompt }];
      if (context) messages.push({ role: 'user', content: 'Контекст: ' + context });
      const recentMessages = Array.isArray(payload) ? payload.slice(-20) : [payload];
      messages.push(...recentMessages);
      break;
    }

    case 'travel-plan': {
      if (!payload.from || !payload.to || !payload.dates) return res.status(400).json({ error: 'from, to, dates обязательны' });
      const dateRegex = /(\d{1,2})[.\s\/\-]+(\w+)[.\s\/\-]+(\d{2,4})/g;
      const dates = [...payload.dates.matchAll(dateRegex)];
      let d1 = '2026-06-01', d2 = '2026-06-10';
      if (dates.length >= 2) {
        const parseDate = (m) => {
          const day = m[1].padStart(2, '0');
          const monthNames = {
            'января':'01','февраля':'02','марта':'03','апреля':'04','мая':'05','июня':'06',
            'июля':'07','августа':'08','сентября':'09','октября':'10','ноября':'11','декабря':'12',
            'jan':'01','feb':'02','mar':'03','apr':'04','may':'05','jun':'06',
            'jul':'07','aug':'08','sep':'09','oct':'10','nov':'11','dec':'12'
          };
          const month = monthNames[m[2].toLowerCase()] || '01';
          const year = m[3].length === 2 ? '20' + m[3] : m[3];
          return `${year}-${month}-${day}`;
        };
        d1 = parseDate(dates[0]);
        d2 = parseDate(dates[1]);
      }
      systemPrompt = `Ты турагент. Составь детальный план поездки. ОБЯЗАТЕЛЬНО в конце ответа добавь эти ссылки в точном формате:
[FLIGHT:${payload.from}|${payload.to}|${d1}|${d2}]
[HOTEL:${payload.to}]
[ESIM:${payload.to}]
[TOUR:${payload.to}]
Это нужно для работы сервиса. Не пропускай этот блок.`;
      messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Куда: ${payload.to}, Откуда: ${payload.from}, Даты: ${payload.dates}, Бюджет: ${payload.budget || 'не указан'}` }
      ];
      break;
    }

    case 'doc-analyze': {
      isVision = true;
      if (!payload.imageBase64) return res.status(400).json({ error: 'imageBase64 не передан' });
      systemPrompt = 'Проанализируй фото паспорта. Извлеки: 1. Срок действия паспорта. 2. Сколько месяцев осталось до окончания. 3. Предупреди, если осталось меньше 6 месяцев (с таким паспортом не пустят в Европу). Отвечай текстом.';
      messages = [{
        role: 'user',
        content: [
          { type: 'text', text: systemPrompt },
          { type: 'image_url', image_url: { url: payload.imageBase64 } }
        ]
      }];
      modelToUse = [VISION_MODEL];
      break;
    }

    case 'contract-analyze': {
      isVision = true;
      if (!payload.imageBase64) return res.status(400).json({ error: 'imageBase64 не передан' });
      systemPrompt = 'Ты юрист. Проанализируй фото договора аренды. Найди: 1. Скрытые штрафы и комиссии. 2. Странные условия. 3. Завышенные депозиты. 4. Условия возврата залога. Пиши текстом, без markdown.';
      messages = [{
        role: 'user',
        content: [
          { type: 'text', text: systemPrompt },
          { type: 'image_url', image_url: { url: payload.imageBase64 } }
        ]
      }];
      modelToUse = [VISION_MODEL];
      break;
    }

    case 'visa-check': {
      isVision = true;
      if (!payload.imageBase64) return res.status(400).json({ error: 'imageBase64 не передан' });
      systemPrompt = 'Проверь фото на соответствие требованиям визы Шенгена: 1. Белый/светлый фон. 2. Лицо прямо, анфас. 3. Без очков и головных уборов. 4. Хорошее освещение. Напиши, подходит ли фото, и если нет — что исправить. Текстом.';
      messages = [{
        role: 'user',
        content: [
          { type: 'text', text: systemPrompt },
          { type: 'image_url', image_url: { url: payload.imageBase64 } }
        ]
      }];
      modelToUse = [VISION_MODEL];
      break;
    }

    default:
      return res.status(400).json({ error: 'Неизвестный type: ' + type });
  }

  let result = null;
  let lastError = '';

  for (const model of modelToUse) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25000);

      const body = {
        model,
        messages,
        temperature: needJson ? 0.2 : 0.7,
        max_tokens: isVision ? 1024 : 3000
      };
      if (needJson) body.response_format = { type: 'json_object' };

      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + GROQ_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      clearTimeout(timeout);
      const data = await response.json();

      if (data.choices?.[0]?.message?.content) {
        result = data.choices[0].message.content;
        console.log(`✅ Groq OK [${model}]`, result.length, 'chars');
        break;
      }

      lastError = data.error?.message || `HTTP ${response.status}`;
      console.error(`❌ Groq fail [${model}]:`, lastError);
    } catch (e) {
      lastError = e.name === 'AbortError' ? 'Таймаут 25с' : e.message;
      console.error(`❌ Groq exception [${model}]:`, lastError);
    }
  }

  if (!result) {
    return res.status(502).json({ error: 'Groq: ' + (lastError || 'Все модели недоступны') });
  }

  return res.status(200).json({ result });
}
