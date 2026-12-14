const express = require('express');
const crypto = require('crypto');

const db = require('../config/database');
const { sendTelegramMessage } = require('../services/telegramService');

const router = express.Router();

const isValidWebhookSecret = (req) => {
    const configuredSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!configuredSecret) return true;

    const receivedSecret = String(req.get('x-telegram-bot-api-secret-token') || '');
    const expected = Buffer.from(configuredSecret);
    const received = Buffer.from(receivedSecret);
    return expected.length === received.length && crypto.timingSafeEqual(expected, received);
};

router.post('/webhook', async (req, res) => {
    if (!isValidWebhookSecret(req)) {
        return res.sendStatus(401);
    }

    const message = req.body?.message;
    const text = String(message?.text || '').trim();
    const chat = message?.chat;
    const telegramUser = message?.from;

    if (!chat || !telegramUser || !text.startsWith('/start')) {
        return res.sendStatus(200);
    }

    const token = text.replace(/^\/start(?:@\w+)?\s*/, '').trim();
    if (!token) {
        await sendTelegramMessage(chat.id, 'Link koneksi tidak ditemukan. Silakan buka kembali link Connect Telegram dari aplikasi.');
        return res.sendStatus(200);
    }

    try {
        const [accounts] = await db.query(
            `SELECT id, agent_id
             FROM telegram_accounts
             WHERE link_token = ?
               AND connection_status = 'pending'
               AND link_token_expires_at > NOW()
             LIMIT 1`,
            [token]
        );

        if (accounts.length === 0) {
            await sendTelegramMessage(chat.id, 'Link koneksi tidak valid atau sudah kedaluwarsa. Silakan minta link baru dari aplikasi.');
            return res.sendStatus(200);
        }

        const [result] = await db.query(
            `UPDATE telegram_accounts
             SET telegram_user_id = ?, telegram_username = ?, chat_id = ?,
                 connection_status = 'connected', connected_at = NOW(),
                 link_token = NULL, link_token_expires_at = NULL,
                 last_error = NULL
             WHERE id = ? AND connection_status = 'pending'`,
            [
                String(telegramUser.id),
                telegramUser.username || null,
                String(chat.id),
                accounts[0].id
            ]
        );

        if (result.affectedRows !== 1) {
            await sendTelegramMessage(chat.id, 'Koneksi Telegram sedang diproses. Silakan cek statusnya di aplikasi.');
            return res.sendStatus(200);
        }

        await sendTelegramMessage(
            chat.id,
            'Telegram berhasil terhubung ke Email Assistant. Anda akan menerima laporan email melalui chat ini.'
        );
        return res.sendStatus(200);
    } catch (error) {
        console.error('Telegram webhook error:', error);
        try {
            await sendTelegramMessage(chat.id, 'Koneksi Telegram gagal diproses. Silakan coba kembali dari aplikasi.');
        } catch (telegramError) {
            console.error('Telegram error response failed:', telegramError);
        }
        return res.sendStatus(200);
    }
});

module.exports = router;
