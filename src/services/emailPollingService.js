const { google } = require('googleapis');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { listPop3Messages } = require('./pop3Service');

const db = require('../config/database');
const { decrypt } = require('./encryptionService');
const { createOAuthClient } = require('./googleAuthService');
const { processEmailWithAi } = require('./aiService');
const { sendPendingTelegramReports } = require('./telegramNotificationService');

let polling = false;

const ensureProcessingTable = async () => {
    await db.query(
        `CREATE TABLE IF NOT EXISTS email_processing_logs (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            agent_id BIGINT UNSIGNED NOT NULL,
            email_account_id BIGINT UNSIGNED NOT NULL,
            provider_message_id VARCHAR(255) NOT NULL,
            sender VARCHAR(255) DEFAULT NULL,
            subject VARCHAR(500) DEFAULT NULL,
            received_at DATETIME DEFAULT NULL,
            preview TEXT DEFAULT NULL,
            status ENUM('detected', 'processed', 'failed') NOT NULL DEFAULT 'detected',
            error_message TEXT DEFAULT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uk_email_processing_message (agent_id, provider_message_id),
            KEY idx_email_processing_status (agent_id, status),
            CONSTRAINT fk_email_processing_agent FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE CASCADE,
            CONSTRAINT fk_email_processing_account FOREIGN KEY (email_account_id) REFERENCES email_accounts (id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`
    );
};

const DEFAULT_SETTINGS = {
    process_unread_only: true,
    sender_filters: [],
    report_interval_minutes: 30,
    active_from: '08:00',
    active_until: '18:00'
};

const parseConfiguration = (value) => {
    try {
        return value ? JSON.parse(value) : {};
    } catch (error) {
        return {};
    }
};

const isWithinActiveHours = (from, until, now = new Date()) => {
    const current = now.getHours() * 60 + now.getMinutes();
    const toMinutes = value => {
        const [hour, minute] = String(value).split(':').map(Number);
        return hour * 60 + minute;
    };

    const start = toMinutes(from);
    const end = toMinutes(until);
    return start <= end
        ? current >= start && current <= end
        : current >= start || current <= end;
};

const matchesSenderFilter = (sender, filters) => {
    if (!filters.length) return true;
    const normalized = String(sender || '').toLowerCase();
    return filters.some(filter => normalized.includes(String(filter).toLowerCase()));
};

const getHeader = (headers, name) => {
    const header = headers.find(item => item.name.toLowerCase() === name.toLowerCase());
    return header?.value || '';
};

const extractEmailBody = async source => {
    const parsed = await simpleParser(source);
    const plainText = String(parsed.text || '').trim();
    if (plainText) return plainText.slice(0, 12000);

    const htmlText = String(parsed.html || '')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return htmlText.slice(0, 12000);
};

const getGmailAccounts = async () => {
    const [rows] = await db.query(
        `SELECT a.id AS agent_id, a.customer_id, a.configuration,
                ea.id AS email_account_id, ea.email_address,
                ea.google_refresh_token_encrypted
         FROM agents a
         JOIN email_accounts ea ON ea.agent_id = a.id
         JOIN agent_types at ON at.id = a.agent_type_id
         WHERE a.status = 'active'
           AND ea.provider = 'gmail'
           AND ea.connection_status = 'connected'
           AND at.code = 'email-assistant'`
    );
    return rows;
};

const getImapAccounts = async () => {
    const [rows] = await db.query(
        `SELECT a.id AS agent_id, a.customer_id, a.configuration,
                ea.id AS email_account_id, ea.email_address, ea.username,
                ea.password_encrypted, ea.imap_host, ea.imap_port, ea.imap_security,
                ea.incoming_protocol
         FROM agents a
         JOIN email_accounts ea ON ea.agent_id = a.id
         JOIN agent_types at ON at.id = a.agent_type_id
         WHERE a.status = 'active'
           AND ea.provider = 'imap_smtp'
           AND ea.connection_status = 'connected'
           AND at.code = 'email-assistant'`
    );
    return rows;
};

const saveDetectedEmail = async (account, email) => {
    const [result] = await db.query(
        `INSERT IGNORE INTO email_processing_logs
            (agent_id, email_account_id, provider_message_id, sender, subject,
             received_at, preview, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'detected')`,
        [
            account.agent_id,
            account.email_account_id,
            email.providerMessageId,
            email.sender || null,
            email.subject || null,
            email.receivedAt || null,
            email.preview || null
        ]
    );

    if (result.affectedRows === 1) {
        await db.query(
            `INSERT INTO activity_logs (customer_id, agent_id, activity, description)
             VALUES (?, ?, 'email_detected', ?)` ,
            [account.customer_id, account.agent_id, `Email baru terdeteksi: ${email.subject || '(tanpa subjek)'}`]
        );

        try {
            await processEmailWithAi({
                processingLogId: result.insertId,
                agentId: account.agent_id,
                email
            });
        } catch (error) {
            console.error(`Email AI processing failed for agent ${account.agent_id}:`, error.message);
            await db.query(
                `INSERT INTO activity_logs (customer_id, agent_id, activity, description)
                 VALUES (?, ?, 'email_ai_failed', ?)`,
                [account.customer_id, account.agent_id, error.message.slice(0, 500)]
            );
        }
    }
};

const recordPollingFailure = async (account, error) => {
    const description = error.message.slice(0, 500);
    const [recent] = await db.query(
        `SELECT id
         FROM activity_logs
         WHERE agent_id = ?
           AND activity = 'email_poll_failed'
           AND description = ?
           AND created_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
         LIMIT 1`,
        [account.agent_id, description]
    );

    if (recent.length === 0) {
        await db.query(
            `INSERT INTO activity_logs (customer_id, agent_id, activity, description)
             VALUES (?, ?, 'email_poll_failed', ?)`,
            [account.customer_id, account.agent_id, description]
        );
    }
};

const recordPollingRecovery = async account => {
    const [lastFailure] = await db.query(
        `SELECT created_at
         FROM activity_logs
         WHERE agent_id = ? AND activity = 'email_poll_failed'
         ORDER BY created_at DESC
         LIMIT 1`,
        [account.agent_id]
    );

    if (lastFailure.length === 0) return;

    const [lastRecovery] = await db.query(
        `SELECT created_at
         FROM activity_logs
         WHERE agent_id = ? AND activity = 'email_poll_recovered'
         ORDER BY created_at DESC
         LIMIT 1`,
        [account.agent_id]
    );

    if (lastRecovery.length === 0 ||
        new Date(lastFailure[0].created_at) > new Date(lastRecovery[0].created_at)) {
        await db.query(
            `INSERT INTO activity_logs (customer_id, agent_id, activity, description)
             VALUES (?, ?, 'email_poll_recovered', 'Koneksi email kembali normal.')`,
            [account.customer_id, account.agent_id]
        );
    }
};

const pollGmailAccount = async (account, settings) => {
    const oauth2Client = createOAuthClient();
    oauth2Client.setCredentials({
        refresh_token: decrypt(account.google_refresh_token_encrypted)
    });

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const response = await gmail.users.messages.list({
        userId: 'me',
        q: settings.process_unread_only ? 'is:unread' : undefined,
        maxResults: 25
    });

    for (const message of response.data.messages || []) {
        const detail = await gmail.users.messages.get({
            userId: 'me',
            id: message.id,
            format: 'raw'
        });
        const source = Buffer.from(detail.data.raw, 'base64url');
        const parsed = await simpleParser(source);
        const sender = parsed.from?.text || '';
        if (!matchesSenderFilter(sender, settings.sender_filters)) continue;

        await saveDetectedEmail(account, {
            providerMessageId: `gmail:${message.id}`,
            sender,
            subject: parsed.subject || '',
            receivedAt: parsed.date || null,
            preview: await extractEmailBody(source)
        });
    }
};

const pollImapAccount = async (account, settings) => {
    const client = new ImapFlow({
        host: account.imap_host,
        port: Number(account.imap_port),
        secure: account.imap_security === 'ssl',
        doSTARTTLS: account.imap_security === 'starttls',
        auth: {
            user: account.username,
            pass: decrypt(account.password_encrypted)
        },
        logger: false
    });

    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
        const search = settings.process_unread_only ? { seen: false } : { all: true };
        for await (const message of client.fetch(search, {
            uid: true,
            envelope: true,
            source: true
        })) {
            const sender = message.envelope?.from?.[0]?.address || '';
            if (!matchesSenderFilter(sender, settings.sender_filters)) continue;

            const source = message.source?.toString('utf8') || '';
            await saveDetectedEmail(account, {
                providerMessageId: `imap:${account.imap_host}:${message.uid}`,
                sender,
                subject: message.envelope?.subject || '',
                receivedAt: message.envelope?.date || null,
                preview: await extractEmailBody(source)
            });
        }
    } finally {
        lock.release();
        await client.logout();
    }
};

const getRawHeader = (source, name) => {
    const match = source.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'));
    return match ? match[1].trim() : '';
};

const pollPop3Account = async (account, settings) => {
    const messages = await listPop3Messages({
        host: account.imap_host,
        port: account.imap_port,
        security: account.imap_security,
        username: account.username,
        password: decrypt(account.password_encrypted)
    });

    for (const message of messages) {
        const sender = getRawHeader(message.source, 'From');
        if (!matchesSenderFilter(sender, settings.sender_filters)) continue;

        await saveDetectedEmail(account, {
            providerMessageId: `pop3:${account.imap_host}:${message.uid}`,
            sender,
            subject: getRawHeader(message.source, 'Subject'),
            receivedAt: new Date(getRawHeader(message.source, 'Date')),
            preview: await extractEmailBody(message.source)
        });
    }
};

const pollAccount = async account => {
    const configuration = parseConfiguration(account.configuration);
    const settings = { ...DEFAULT_SETTINGS, ...(configuration.email || {}) };
    if (!isWithinActiveHours(settings.active_from, settings.active_until)) return;

    if (account.google_refresh_token_encrypted) {
        await pollGmailAccount(account, settings);
    } else if (account.incoming_protocol === 'pop3') {
        await pollPop3Account(account, settings);
    } else {
        await pollImapAccount(account, settings);
    }

    await recordPollingRecovery(account);
};

const pollEmailAccounts = async () => {
    if (polling) return;
    polling = true;
    try {
        await ensureProcessingTable();
        const accounts = [
            ...(await getGmailAccounts()),
            ...(await getImapAccounts())
        ];

        for (const account of accounts) {
            try {
                await pollAccount(account);
            } catch (error) {
                console.error(`Email polling failed for agent ${account.agent_id}:`, error.message);
                await recordPollingFailure(account, error);
            }
        }

        await sendPendingTelegramReports();
    } finally {
        polling = false;
    }
};

const startEmailPolling = (intervalMs = 60 * 1000) => {
    pollEmailAccounts().catch(error => console.error('Initial email polling failed:', error));
    return setInterval(() => {
        pollEmailAccounts().catch(error => console.error('Scheduled email polling failed:', error));
    }, intervalMs);
};

module.exports = { startEmailPolling, pollEmailAccounts };
