const db = require('../config/database');

const AI_BASE_URL = String(process.env.AI_BASE_URL || 'http://127.0.0.1:8645/v1').replace(/\/$/, '');
const AI_API_KEY = process.env.AI_API_KEY || 'hermes-local';
const AI_MODEL = process.env.AI_MODEL || 'upstage/solar-mini-4-5:free';

const extractJson = content => {
    const text = String(content || '').trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
    return JSON.parse(text);
};

const analyzeEmail = async email => {
    const response = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${AI_API_KEY}`
        },
        body: JSON.stringify({
            model: AI_MODEL,
            stream: false,
            temperature: 0.2,
            messages: [
                {
                    role: 'system',
                    content: 'Anda adalah Email Assistant. Analisis email secara ringkas dan objektif. Jangan mengarang fakta. Jangan gunakan Markdown, link mailto, atau format HTML dalam nilai JSON.'
                },
                {
                    role: 'user',
                    content: `Analisis email berikut dan balas HANYA JSON valid dengan struktur:
{"summary":"ringkasan maksimal 2-3 kalimat","priority":"low|medium|high|urgent","priority_reason":"alasan prioritas singkat","category":"Informasi|Permintaan|Tagihan|Notifikasi|Keluhan|Lainnya","suggested_action":"tindakan singkat","requires_reply":true|false,"reply_reason":"alasan perlu/tidak perlu balasan","notes":"catatan konteks penting, atau kosong jika tidak ada"}

Aturan:
- Ringkasan maksimal 2-3 kalimat dan hanya berdasarkan isi email.
- suggested_action maksimal 1 kalimat.
- priority_reason dan reply_reason maksimal 1 kalimat.
- notes maksimal 2 kalimat dan hanya berisi konteks yang didukung email.
- Gunakan kategori yang paling sesuai dari daftar.
- Jangan menulis Markdown, link, atau tag HTML.

From: ${email.sender || '-'}
Subject: ${email.subject || '-'}
Content:
${email.preview || '-'}`
                }
            ]
        })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(payload.error?.message || `AI provider error: ${response.status}`);
    }

    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error('Respons AI tidak berisi content.');
    return { result: extractJson(content), rawResponse: payload };
};

const processEmailWithAi = async ({ processingLogId, agentId, email }) => {
    let resultId;
    try {
        const [existing] = await db.query(
            `SELECT id FROM email_ai_results WHERE email_processing_log_id = ? LIMIT 1`,
            [processingLogId]
        );

        if (existing.length > 0 && ['completed', 'processing'].includes(existing[0].status)) return;

        if (existing.length > 0) {
            resultId = existing[0].id;
            await db.query(
                `UPDATE email_ai_results
                 SET status = 'processing', error_message = NULL, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?`,
                [resultId]
            );
        } else {
            const [inserted] = await db.query(
                `INSERT INTO email_ai_results (email_processing_log_id, agent_id, status)
                 VALUES (?, ?, 'processing')`,
                [processingLogId, agentId]
            );
            resultId = inserted.insertId;
        }

        const { result, rawResponse } = await analyzeEmail(email);
        const allowedPriorities = ['low', 'medium', 'high', 'urgent'];
        const priority = allowedPriorities.includes(result.priority) ? result.priority : 'medium';

        await db.query(
            `UPDATE email_ai_results
             SET status = 'completed', summary = ?, priority = ?, category = ?,
                 suggested_action = ?, requires_reply = ?, model = ?, raw_response = ?,
                 processed_at = NOW(), error_message = NULL
             WHERE id = ?`,
            [
                String(result.summary || '').slice(0, 10000),
                priority,
                String(result.category || '').slice(0, 100),
                String(result.suggested_action || '').slice(0, 10000),
                result.requires_reply === true ? 1 : 0,
                AI_MODEL,
                JSON.stringify({ analysis: result, provider: rawResponse }),
                resultId
            ]
        );

        await db.query(
            `UPDATE email_processing_logs SET status = 'processed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [processingLogId]
        );
    } catch (error) {
        if (resultId) {
            await db.query(
                `UPDATE email_ai_results SET status = 'failed', error_message = ? WHERE id = ?`,
                [error.message.slice(0, 1000), resultId]
            );
        }
        await db.query(
            `UPDATE email_processing_logs SET status = 'failed', error_message = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
            [error.message.slice(0, 1000), processingLogId]
        );
        throw error;
    }
};

module.exports = { processEmailWithAi };
