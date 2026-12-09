export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  
  const { type, payload, context } = req.body;
  const GROQ_API_KEY = process.env.GROQ_API_KEY;
  
  if (!GROQ_API_KEY) {
    return res.status(500).json({ error: 'Нет ключа GROQ_API_KEY' });
  }
  
  let systemPrompt = '';
  let modelToUse = 'openai/gpt-oss-20b';
  let messages = [];

  if (type === 'relocation') {
    systemPrompt = 'Ты эксперт по релокации. Подбери 3 страны. ПРАВИЛА: 1. Проценты РАЗНЫЕ. 2. ОТВЕТ СТРОГО JSON: {"countries":[{"name":"Страна","flag":"🏳️","match":"87%","shortDesc":"...","visa":"...","budget":"...","climate":"...","language":"...","fullPlan":"..."}]}';
    const answers = Object.entries(payload).map(([k, v]) => 'Вопрос ' + (parseInt(k) + 1) + ': ' + v).join('\n');
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: answers }];
  } else if (type === 'city-guide') {
    systemPrompt = 'Ты тревел-гид. Выдай 4 достопримечательности. СТРОГО JSON: {"city":"...","attractions":[{"name":"...","desc":"..."}]}';
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: 'Город: ' + payload.city }];
  } else if (type === 'translator') {
    systemPrompt = 'Ты переводчик. Переведи текст на указанный язык и напиши транскрипцию русскими буквами. СТРОГО JSON: {"translation":"...","transcription":"..."}';
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: `Язык: ${payload.lang}. Текст: ${payload.text}` }];
  } else if (type === 'career') {
    systemPrompt = 'Ты HR-эксперт. Расскажи, где искать работу, зарплата, нужен ли язык. Обычным текстом.';
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: `Профессия: ${payload.job}, Страна: ${payload.place}` }];
  } else if (type === 'expert') {
    systemPrompt = 'Ты эксперт по релокации. Отвечай текстом без markdown. Если про билеты: [FLIGHT:откуда|куда|ГГГГ-ММ-ДД|ГГГГ-ММ-ДД]. Если жильё: [HOTEL:город]. eSIM: [ESIM:страна]. Экскурсии: [TOUR:город]. Токен в конце.';
    messages = [{ role: 'system', content: systemPrompt }];
    if (context) messages.push({ role: 'user', content: 'Контекст: ' + context });
    messages.push(...payload);
  } else if (type === 'psychologist') {
    systemPrompt = 'Ты психолог. Отвечай текстом, без markdown. Будь тёплым.';
    messages = [{ role: 'system', content: systemPrompt }];
    if (context) messages.push({ role: 'user', content: 'Контекст: ' + context });
    messages.push(...payload);
  } else if (type === 'travel-plan') {
    systemPrompt = 'Ты турагент. Составь план. В КОНЦЕ ответа добавь: [FLIGHT:Откуда|Куда|ГГГГ-ММ-ДД|ГГГГ-ММ-ДД] [HOTEL:Куда] [ESIM:Страна] [TOUR:Куда]';
    messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: `Куда: ${payload.to}, Откуда: ${payload.from}, Даты: ${payload.dates}, Бюджет: ${payload.budget}` }];
    
  // НОВЫЕ ФУНКЦИИ ЗРЕНИЯ
  } else if (type === 'doc-analyze') {
    modelToUse = 'llama-3.2-11b-vision-preview';
    systemPrompt = 'Проанализируй фото паспорта. Извлеки: 1. Срок действия. 2. Сколько месяцев осталось. 3. Предупреди, если < 6 месяцев. Текст без markdown.';
    messages = [{ role: 'user', content: [{ type: "text", text: systemPrompt }, { type: "image_url", image_url: { url: payload.imageBase64 } }]}];
  } else if (type === 'contract-analyze') {
    modelToUse = 'llama-3.2-11b-vision-preview';
    systemPrompt = 'Ты юрист по аренде. Проанализируй фото договора аренды. Найди: 1. Скрытые штрафы. 2. Странные условия. 3. Завышенные депозиты. 4. Как можно расторгнуть. Пиши обычным текстом, списком, без markdown.';
    messages = [{ role: 'user', content: [{ type: "text", text: systemPrompt }, { type: "image_url", image_url: { url: payload.imageBase64 } }]}];
  } else if (type === 'visa-check') {
    modelToUse = 'llama-3.2-11b-vision-preview';
    systemPrompt = 'Ты эксперт по визам. Проверь фото на визу. Требования: белый фон, лицо прямо, нейтральное выражение, без очков, без головных уборов, хорошее освещение. Напиши, подходит ли фото или что нужно исправить. Текст без markdown.';
    messages = [{ role: 'user', content: [{ type: "text", text: systemPrompt }, { type: "image_url", image_url: { url: payload.imageBase64 } }]}];
  }

  const models = modelToUse === 'llama-3.2-11b-vision-preview' ? [modelToUse] : ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
  let result = null, lastError = null;

  for (const model of models) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + GROQ_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: 2048 })
      });
      const data = await response.json();
      if (!data.error && data.choices?.[0]?.message?.content) { result = data.choices[0].message.content; break; }
      else if (data.error) lastError = data.error.message;
    } catch (e) { lastError = e.message; }
  }

  if (!result) return res.status(500).json({ error: 'Groq: ' + (lastError || 'Все модели недоступны') });
  return res.status(200).json({ result });
}
