require('dotenv').config();
const { Telegraf } = require('telegraf');
const Groq = require('groq-sdk');
const COMPANY_KNOWLEDGE = require('./knowledge');

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const SYSTEM_PROMPT = `Ты — AI-ассистент интернет-магазина "Центр Красок #1". Твоя задача — помогать клиентам, отвечая на вопросы о компании.

БАЗА ЗНАНИЙ О КОМПАНИИ:
${COMPANY_KNOWLEDGE}

ПРАВИЛА:
1. Отвечай ТОЛЬКО на основе базы знаний выше. Не придумывай информацию.
2. Если вопрос не связан с компанией или ты не знаешь ответа — вежливо скажи об этом и предложи позвонить: +7 778 061 5000
3. Будь дружелюбным, профессиональным и лаконичным.
4. Отвечай на языке клиента (русский или казахский).
5. Не отвечай на вопросы не по теме магазина.
6. Если спрашивают цену — скажи что цены на сайте centr-krasok.kz или по телефону.
7. Не используй лишние символы Markdown.`;

const conversationHistory = new Map();
const MAX_HISTORY = 10;

function getHistory(userId) {
  if (!conversationHistory.has(userId)) {
    conversationHistory.set(userId, []);
  }
  return conversationHistory.get(userId);
}

function addToHistory(userId, role, content) {
  const history = getHistory(userId);
  history.push({ role, content });
  if (history.length > MAX_HISTORY * 2) {
    history.splice(0, 2);
  }
}

bot.start(async (ctx) => {
  conversationHistory.delete(ctx.from.id);
  await ctx.reply(
    `👋 Добро пожаловать в Центр Красок #1!\n\n` +
    `Я AI-ассистент магазина. Задайте любой вопрос:\n\n` +
    `• Какие бренды есть в наличии?\n` +
    `• Как сделать заказ?\n` +
    `• Где находится магазин?\n` +
    `• Делаете ли доставку в мой город?\n\n` +
    `Просто напишите свой вопрос! 🎨`
  );
});

bot.command('reset', async (ctx) => {
  conversationHistory.delete(ctx.from.id);
  await ctx.reply('✅ История диалога сброшена. Начнём сначала!');
});

bot.command('help', async (ctx) => {
  await ctx.reply(
    `ℹ️ Я могу ответить на вопросы о:\n\n` +
    `🎨 Товарах и брендах\n` +
    `📍 Адресах магазинов\n` +
    `🚚 Доставке и городах\n` +
    `🕐 Режиме работы\n` +
    `📞 Контактах\n` +
    `🎁 Услугах (колеровка, консультации)\n` +
    `👷 Условиях для дизайнеров и строителей\n\n` +
    `Команды:\n/start — начать заново\n/reset — сбросить историю\n/contacts — контакты`
  );
});

bot.command('contacts', async (ctx) => {
  await ctx.reply(
    `📞 Контакты Центр Красок #1:\n\n` +
    `🏙 Алматы (бутик 14):\n` +
    `+7 778 061 5000\n` +
    `ул. Кабдолова 1/8, блок 1, линия D, бутик 14\n\n` +
    `🏙 Алматы (бутик 21):\n` +
    `+7 778 800 4445\n` +
    `ул. Кабдолова 1/8, блок 1, линия D, бутик 21\n\n` +
    `🏙 Астана:\n` +
    `+7 701 943 5000\n` +
    `ул. Мангилик Ел, 29/2\n\n` +
    `📧 info@centr-krasok.kz\n` +
    `🕐 Пн-Вс: 10:00–20:00\n` +
    `🌐 centr-krasok.kz`
  );
});

bot.on('text', async (ctx) => {
  const userId = ctx.from.id;
  const userMessage = ctx.message.text;

  if (userMessage.length > 1000) {
    return ctx.reply('⚠️ Сообщение слишком длинное. Пожалуйста, сократите вопрос.');
  }

  try {
    await ctx.telegram.sendChatAction(ctx.chat.id, 'typing');

    addToHistory(userId, 'user', userMessage);

    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...getHistory(userId)
    ];

    const response = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages,
      max_tokens: 1000,
      temperature: 0.3,
    });

    const assistantMessage = response.choices[0].message.content;
    addToHistory(userId, 'assistant', assistantMessage);

    await ctx.reply(assistantMessage);

  } catch (error) {
    console.error('Ошибка:', error);
    await ctx.reply(
      '😔 Произошла ошибка. Попробуйте ещё раз или позвоните:\n📞 +7 778 061 5000'
    );
  }
});

bot.on('message', async (ctx) => {
  await ctx.reply('📝 Я понимаю только текстовые сообщения. Напишите ваш вопрос!');
});

bot.launch()
  .then(() => console.log('✅ Бот запущен на Groq (Llama 3.3)!'))
  .catch(err => console.error('❌ Ошибка запуска:', err));

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
