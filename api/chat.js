export const config = {
  runtime: 'edge',
};

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200 });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  try {
    const { type, payload } = await req.json();
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      throw new Error('Missing GROQ_API_KEY environment variable');
    }

    let messages = [];
    const requestBody = {
      model: 'openai/gpt-oss-120b',
      temperature: type === 'relocation' ? 0.2 : 0.7,
      max_tokens: type === 'relocation' ? 2000 : 500,
    };

    if (type === 'relocation') {
      messages = [
        {
          role: 'system',
          content: `Ты — ведущий эксперт по международной миграции, визовому законодательству и финансовому планированию 2026 года. 
          Твоя задача — проанализировать ответы пользователя и подобрать 3 идеальные страны.
          
          ВАЖНО: Ты должен вернуть ответ СТРОГО в формате JSON без лишнего текста.
          Структура JSON:
          {
            "countries": [
              {
                "flag": "эмодзи флага",
                "name": "Название страны",
                "match": "процент совпадения (например '98%')",
                "shortDesc": "Краткое описание для бесплатного превью (максимум 2 предложения, почему это подходит).",
                "fullPlan": "Подробный HTML-форматированный текст (<ul><li>...) содержащий: пошаговый план переезда, список документов для апостиля/легализации и детальную смету расходов на первые 3 месяца (аренда, еда, страховка)."
              }
            ]
          }`
        },
        {
          role: 'user',
          content: `Анализируй эти данные пользователя: ${JSON.stringify(payload)}. Подбери лучшие варианты.`
        }
      ];
      requestBody.response_format = { type: "json_object" };
    } else if (type === 'psychologist') {
      messages = [
        {
          role: 'system',
          content: `Ты — эмпатичный ИИ-психолог, специализирующийся на адаптации экспатов, преодолении культурного шока и тревожности при переезде. 
          Твой стиль: поддерживающий, спокойный, без политических оценок. 
          Давай конкретные, маленькие шаги для улучшения состояния. Не дави. Слушай.`
        },
        ...payload
      ];
    } else {
      throw new Error('Invalid type');
    }

    requestBody.messages = messages;

    const apiUrl = ['https://', 'api.', 'groq.com', '/openai/v1/chat/completions'].join('');

    const groqResponse = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    if (!groqResponse.ok) {
      const errText = await groqResponse.text();
      throw new Error(`Groq API Error: ${groqResponse.status} - ${errText}`);
    }

    const data = await groqResponse.json();
    const content = data.choices[0].message.content;

    return new Response(JSON.stringify({ result: content }), {
      headers: { 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error(error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}
