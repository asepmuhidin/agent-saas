const db = require('../config/database');
const { sendTelegramMessage } = require('./telegramService');

const parseConfiguration = value => {
    try { return value ? JSON.parse(value) : {}; } catch (error) { return {}; }
};

const escapeHtml = value => String(value || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const cleanSender = value => String(value || '-')
    .replace(/\[([^\]]+)\]\(mailto:([^\)]+)\)/gi, '$1 <$2>')
    .replace(/mailto:/gi, '').trim();

const priorityLabel = priority => ({
    low: '🟢 LOW', medium: '🟡 MEDIUM', high: '🟠 HIGH', urgent: '🔴 URGENT'
}[String(priority || 'medium').toLowerCase()] || '🟡 MEDIUM');

const formatDate = value => value
    ? `${new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta'
    }).format(new Date(value))} WIB`
    : '-';

const getAnalysis = rawResponse => {
    try {
        const parsed = JSON.parse(rawResponse || '{}');
        if (parsed.analysis) return parsed.analysis;
        const content = parsed.choices?.[0]?.message?.content || '';
        return JSON.parse(String(content).replace(/^```json\s*|\s*```$/gi, '').trim());
    } catch (error) { return {}; }
};

const formatReport = (agentName, results) => {
    const lines = [
        `<b>📬 Laporan Email — ${formatDate(new Date())}</b>`,
        '',
        `<b>${results.length} email baru</b> sejak laporan terakhir dari <b>${escapeHtml(agentName)}</b>:`,
        ''
    ];

    results.forEach((result, index) => {
        const analysis = getAnalysis(result.raw_response);
        lines.push('━━━━━━━━━━━━━━');
        lines.push(`<b>${index + 1}. [${priorityLabel(result.priority)}] ${escapeHtml(String(result.subject || '(Tanpa subjek)').slice(0, 250))}</b>`);
        lines.push(`Pengirim: ${escapeHtml(cleanSender(result.sender))}`);
        lines.push(`Kategori: ${escapeHtml(result.category || 'Informasi')}`);
        lines.push(`Waktu: ${formatDate(result.received_at)}`);
        lines.push('');
        lines.push(`<b>📝 Ringkasan</b>\n${escapeHtml(String(result.summary || '-').slice(0, 700))}`);
        lines.push('');
        lines.push(`<b>Prioritas:</b> ${escapeHtml(analysis.priority_reason || 'Berdasarkan isi dan urgensi email.')}`);
        lines.push(`<b>Perlu balasan:</b> ${result.requires_reply ? 'Ya' : 'Tidak'}${analysis.reply_reason ? ` (${escapeHtml(analysis.reply_reason)})` : ''}`);
        lines.push('');
    });

    const notes = results.map(result => getAnalysis(result.raw_response).notes).filter(Boolean);
    lines.push('<b>Catatan:</b>');
    lines.push(escapeHtml(notes.length
        ? notes.join(' ')
        : 'Tidak ada tindakan email yang dilakukan. Baseline laporan diperbarui.'));

    return lines.join('\n').slice(0, 3900);
};

const sendPendingTelegramReports = async () => {
    const [agents] = await db.query(
        `SELECT a.id AS agent_id, a.customer_id, a.agent_name, a.configuration, ta.chat_id
         FROM agents a
         JOIN telegram_accounts ta ON ta.agent_id = a.id
         JOIN agent_types at ON at.id = a.agent_type_id
         WHERE a.status = 'active' AND at.code = 'email-assistant'
           AND ta.connection_status = 'connected' AND ta.chat_id IS NOT NULL`
    );

    for (const agent of agents) {
        const settings = parseConfiguration(agent.configuration).email || {};
        const intervalMinutes = Number(settings.report_interval_minutes || 30);
        const reportMode = settings.report_mode || 'digest';
        const [lastSentRows] = await db.query(
            `SELECT created_at FROM activity_logs
             WHERE agent_id = ? AND activity = 'telegram_report_sent'
             ORDER BY created_at DESC LIMIT 1`, [agent.agent_id]
        );
        const lastSentAt = lastSentRows[0]?.created_at;
        if (reportMode !== 'realtime' && lastSentAt &&
            Date.now() - new Date(lastSentAt).getTime() < intervalMinutes * 60000) continue;

        const [results] = await db.query(
            `SELECT r.id, l.sender, l.subject, l.received_at, r.summary, r.priority,
                    r.category, r.requires_reply, r.raw_response
             FROM email_ai_results r
             JOIN email_processing_logs l ON l.id = r.email_processing_log_id
             WHERE r.agent_id = ? AND r.status = 'completed'
               AND (? IS NULL OR r.created_at > ?)
             ORDER BY r.created_at ASC LIMIT 20`,
            [agent.agent_id, lastSentAt || null, lastSentAt || null]
        );
        if (results.length === 0) continue;

        try {
            await sendTelegramMessage(agent.chat_id, formatReport(agent.agent_name, results), { parse_mode: 'HTML' });
            await db.query(
                `INSERT INTO activity_logs (customer_id, agent_id, activity, description)
                 VALUES (?, ?, 'telegram_report_sent', ?)`,
                [agent.customer_id, agent.agent_id, `AI result IDs: ${results.map(result => result.id).join(',')}`]
            );
        } catch (error) {
            console.error(`Telegram report failed for agent ${agent.agent_id}:`, error.message);
            await db.query(
                `INSERT INTO activity_logs (customer_id, agent_id, activity, description)
                 VALUES (?, ?, 'telegram_report_failed', ?)`,
                [agent.customer_id, agent.agent_id, error.message.slice(0, 500)]
            );
        }
    }
};

module.exports = { sendPendingTelegramReports };
