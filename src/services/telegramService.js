const crypto = require('crypto');

const LINK_TOKEN_TTL_MS = 15 * 60 * 1000;

const createTelegramLink = () => ({
    token: crypto.randomBytes(32).toString('hex'),
    expiresAt: new Date(Date.now() + LINK_TOKEN_TTL_MS)
});

const getBotUsername = () => String(process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '');

const getTelegramDeepLink = (token) => {
    const username = getBotUsername();
    return username
        ? `https://t.me/${encodeURIComponent(username)}?start=${encodeURIComponent(token)}`
        : null;
};

const callTelegramApi = async (method, payload) => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
        throw new Error('TELEGRAM_BOT_TOKEN belum dikonfigurasi.');
    }

    const response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const result = await response.json();

    if (!response.ok || !result.ok) {
        throw new Error(result.description || `Telegram API error: ${response.status}`);
    }

    return result.result;
};

const sendTelegramMessage = (chatId, text, options = {}) =>
    callTelegramApi('sendMessage', { chat_id: chatId, text, ...options });

module.exports = {
    createTelegramLink,
    getBotUsername,
    getTelegramDeepLink,
    sendTelegramMessage
};
