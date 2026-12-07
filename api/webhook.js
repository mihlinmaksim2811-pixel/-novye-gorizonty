export const config = {
  runtime: 'edge',
};

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response('OK', { status: 200 });
  }

  const token = process.env.BOT_TOKEN;
  const adminId = String(process.env.ADMIN_CHAT_ID || '');
  const tgApi = ['https://', 'api.', 'telegram.org', '/bot', token].join('');

  async function sendTg(chatId, text) {
    await fetch(`${tgApi}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
    });
  }

  try {
    const data = await req.json();

    if (data.source === 'housing_app') {
      const { city, budget, date, userId, username } = data;
      const clientTag = userId ? `[ID:${userId}]` : '';
      const msgToAdmin =
        `🏠 <b>Новая заявка на подбор жилья (Тариф 2 000 ₽)!</b> ${clientTag}\n\n` +
        `📍 <b>Город:</b> ${city || 'Не указан'}\n` +
        `💰 <b>Бюджет:</b> $${budget || 'Не указан'}/мес\n` +
        `📅 <b>Дата заезда:</b> ${date || 'Не указана'}\n` +
        `👤 <b>Контакт:</b> ${username || 'Через бота'}\n\n` +
        `<i>Сделайте «Ответить» (Reply) на это сообщение, чтобы написать клиенту от имени бота.</i>`;

      if (adminId) await sendTg(adminId, msgToAdmin);
      if (userId) {
        await sendTg(
          userId,
          `✅ <b>Ваша заявка на подбор жилья (${city}) принята!</b>\n\nСпециалист уже изучает локальные базы и пришлёт подборку проверенных вариантов прямо в этот чат.`
        );
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const msg = data.message;
    if (!msg || !msg.text) {
      return new Response('OK', { status: 200 });
    }

    const chatId = String(msg.chat.id);

    if (chatId === adminId) {
      const replyTo = msg.reply_to_message?.text || '';
      const match = replyTo.match(/\[ID:(\d+)\]/);
      if (match && match[1]) {
        const targetUserId = match[1];
        await sendTg(targetUserId, `💬 <b>Консьерж «Новые горизонты»:</b>\n\n${msg.text}`);
        await sendTg(adminId, `✅ Ответ отправлен клиенту [ID:${targetUserId}]`);
      } else {
        await sendTg(
          adminId,
          `ℹ️ Чтобы ответить клиенту анонимно, сделайте «Ответить» (Reply) на сообщение с меткой [ID:...].`
        );
      }
      return new Response('OK', { status: 200 });
    }

    if (msg.text === '/start') {
      await sendTg(
        chatId,
        `✈️ <b>Добро пожаловать в «Новые горизонты»!</b>\n\nНажмите кнопку <b>«Открыть»</b> внизу, чтобы подобрать страну, рассчитать бюджет или заказать подбор жилья.\n\nЕсли у вас есть вопрос специалисту — просто напишите его сюда в чат!`
      );
    } else {
      await sendTg(
        chatId,
        `📩 Ваше сообщение передано специалисту поддержки. Ответим вам прямо здесь в ближайшее время!`
      );
      if (adminId) {
        const name = msg.from?.first_name || 'Клиент';
        const uname = msg.from?.username ? `(@${msg.from.username})` : '';
        await sendTg(
          adminId,
          `✉️ <b>Сообщение от ${name} ${uname}</b> [ID:${chatId}]:\n\n${msg.text}\n\n<i>Сделайте Reply на это сообщение, чтобы ответить от имени бота.</i>`
        );
      }
    }

    return new Response('OK', { status: 200 });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), { status: 500 });
  }
}
