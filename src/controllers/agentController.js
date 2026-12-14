const nodemailer = require('nodemailer');
const { google } = require('googleapis');
const { encrypt, decrypt } = require('../services/encryptionService');
const { createOAuthClient } = require('../services/googleAuthService');
const {
    createTelegramLink,
    getBotUsername,
    getTelegramDeepLink,
    sendTelegramMessage
} = require('../services/telegramService');

const db = require('../config/database');

// Menampilkan katalog AI Agent


exports.showCatalog = async (req, res) => {
    try {
        const [agentTypes] = await db.query(
            `SELECT id, code, name, description, status
             FROM agent_types
             ORDER BY status, name ASC`
        );

        res.render('agents/catalog', {
            layout: 'layouts/main',

            pageTitle: 'Agent Catalog',
            pageSubtitle: 'Temukan AI Agent untuk kebutuhan Anda',
            activeMenu: 'catalog',
            pageCss: '/css/catalog.css',

            agentTypes,
            customer: req.session.customer
        });

    } catch (error) {
        console.error('Agent catalog error:', error);
        res.status(500).send('Gagal memuat katalog AI Agent.');
    }
};




const crypto = require('crypto');

// Memproses pemilihan AI Agent
exports.selectAgent = async (req, res) => {
    try {
        const customerId = req.session.customer.id;
        const agentTypeId = Number(req.params.id);

        if (!Number.isSafeInteger(agentTypeId) || agentTypeId <= 0) {
            return res.status(400).send('ID layanan tidak valid.');
        }

        // Pastikan layanan tersedia
        const [agentTypes] = await db.query(
            `SELECT id, name, status
             FROM agent_types
             WHERE id = ?
             LIMIT 1`,
            [agentTypeId]
        );

        if (agentTypes.length === 0) {
            return res.status(404).send('Layanan AI Agent tidak ditemukan.');
        }

        const agentType = agentTypes[0];

        if (agentType.status !== 'active') {
            return res.status(403).send('Layanan ini belum tersedia.');
        }

        // Cek apakah customer sudah memiliki agent jenis ini
        const [existingAgents] = await db.query(
            `SELECT id, status
            FROM agents
            WHERE customer_id = ?
            AND agent_type_id = ?
            LIMIT 1`,
            [customerId, agentType.id]
        );

        if (existingAgents.length > 0) {
            req.session.flashMessage = {
                type: 'warning',
                text: `Anda sudah memiliki ${agentType.name}.`
            };

            return res.redirect('/dashboard');
        }

        // Buat identitas unik agent
        const agentCode = crypto.randomUUID();

        // Simpan agent ke database
        const [result] = await db.query(
            `INSERT INTO agents
                (customer_id, agent_type_id, agent_name, agent_code, status)
             VALUES (?, ?, ?, ?, 'pending')`,
            [
                customerId,
                agentType.id,
                agentType.name,
                agentCode
            ]
        );

        // Arahkan customer kembali ke Dashboard
        req.session.flashMessage = {
            type: 'success',
            text: `${agentType.name} berhasil ditambahkan.`
        };

        return res.redirect('/dashboard');

    } catch (error) {
        console.error('Select agent error:', error);
        res.status(500).send('Gagal membuat AI Agent.');
    }
};


const showEmailConfig = async (req, res) => {
    try {
        const customerId = req.session.customer.id;
        const agentId = Number(req.params.id);

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).send('ID Agent tidak valid.');
        }

        const [agents] = await db.query(
            `SELECT
                a.id,
                a.agent_name,
                a.status,
                ea.id AS email_account_id,
                ea.provider,
                ea.email_address,
                ea.imap_host,
                ea.imap_port,
                ea.imap_security,
                ea.smtp_host,
                ea.smtp_port,
                ea.smtp_security,
                ea.username,
                ea.connection_status,
                ta.connection_status AS telegram_connection_status,
                ta.telegram_username,
                ta.connected_at AS telegram_connected_at
             FROM agents a
             JOIN agent_types at ON at.id = a.agent_type_id
             LEFT JOIN email_accounts ea ON ea.agent_id = a.id
             LEFT JOIN telegram_accounts ta ON ta.agent_id = a.id
             WHERE a.id = ?
               AND a.customer_id = ?
               AND at.code = 'email-assistant'
             LIMIT 1`,
            [agentId, customerId]
        );

        if (agents.length === 0) {
            return res.status(404).send(
                'Email Assistant tidak ditemukan.'
            );
        }

        const flashMessage = req.session.flashMessage || null;
        delete req.session.flashMessage;

        res.render('agents/email-config', {
            layout: 'layouts/main',
            pageTitle: 'Email Assistant',
            pageSubtitle: 'Email Account Configuration',
            activeMenu: 'my-agents',
            pageCss: '/css/email-config.css',
            customer: req.session.customer,
            agent: agents[0],
            flashMessage
        });

    } catch (error) {
        console.error('Email config error:', error);
        res.status(500).send(
            'Gagal membuka konfigurasi Email Assistant.'
        );
    }
};

exports.showEmailConfig = showEmailConfig;

exports.showTelegramConnect = async (req, res) => {
    const customerId = req.session.customer.id;
    const agentId = Number(req.params.id);

    if (!Number.isSafeInteger(agentId) || agentId <= 0) {
        return res.status(400).send('ID Agent tidak valid.');
    }

    try {
        const [agents] = await db.query(
            `SELECT a.id, a.agent_name, ea.connection_status AS email_connection_status,
                    ta.connection_status AS telegram_connection_status,
                    ta.telegram_username, ta.chat_id, ta.link_token_expires_at,
                    ta.connected_at
             FROM agents a
             JOIN agent_types at ON at.id = a.agent_type_id
             LEFT JOIN email_accounts ea ON ea.agent_id = a.id
             LEFT JOIN telegram_accounts ta ON ta.agent_id = a.id
             WHERE a.id = ?
               AND a.customer_id = ?
               AND at.code = 'email-assistant'
             LIMIT 1`,
            [agentId, customerId]
        );

        if (agents.length === 0) {
            return res.status(404).send('Email Assistant tidak ditemukan.');
        }

        const agent = agents[0];
        if (agent.email_connection_status !== 'connected') {
            return res.redirect(`/agents/${agentId}/configure`);
        }

        let linkToken = null;
        if (agent.telegram_connection_status !== 'connected') {
            const telegramLink = createTelegramLink();
            linkToken = telegramLink.token;
            await db.query(
                `INSERT INTO telegram_accounts
                    (agent_id, link_token, link_token_expires_at, connection_status)
                 VALUES (?, ?, ?, 'pending')
                 ON DUPLICATE KEY UPDATE
                    link_token = VALUES(link_token),
                    link_token_expires_at = VALUES(link_token_expires_at),
                    connection_status = 'pending',
                    last_error = NULL`,
                [agentId, telegramLink.token, telegramLink.expiresAt]
            );
        }

        return res.render('agents/telegram-connect', {
            layout: 'layouts/main',
            pageTitle: 'Connect Telegram',
            pageSubtitle: 'Hubungkan Telegram ke Email Assistant',
            activeMenu: 'my-agents',
            pageCss: '/css/email-config.css',
            customer: req.session.customer,
            agent,
            botUsername: getBotUsername(),
            telegramLink: linkToken ? getTelegramDeepLink(linkToken) : null,
            linkExpiresAt: linkToken ? new Date(Date.now() + 15 * 60 * 1000) : null
        });
    } catch (error) {
        console.error('Telegram connect page error:', error);
        return res.status(500).send('Gagal membuka koneksi Telegram.');
    }
};

exports.sendTelegramTest = async (req, res) => {
    const customerId = req.session.customer.id;
    const agentId = Number(req.params.id);

    if (!Number.isSafeInteger(agentId) || agentId <= 0) {
        return res.status(400).send('ID Agent tidak valid.');
    }

    try {
        const [accounts] = await db.query(
            `SELECT ta.chat_id
             FROM agents a
             JOIN agent_types at ON at.id = a.agent_type_id
             JOIN email_accounts ea ON ea.agent_id = a.id
             JOIN telegram_accounts ta ON ta.agent_id = a.id
             WHERE a.id = ?
               AND a.customer_id = ?
               AND at.code = 'email-assistant'
               AND ea.connection_status = 'connected'
               AND ta.connection_status = 'connected'
             LIMIT 1`,
            [agentId, customerId]
        );

        if (accounts.length === 0 || !accounts[0].chat_id) {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Telegram belum terhubung atau akun email belum connected.'
            };
            return res.redirect(`/agents/${agentId}/configure`);
        }

        await sendTelegramMessage(
            accounts[0].chat_id,
            'Pesan tes berhasil dikirim dari Email Assistant. Koneksi Telegram Anda aktif.'
        );

        req.session.flashMessage = {
            type: 'success',
            text: 'Pesan tes berhasil dikirim ke Telegram.'
        };
    } catch (error) {
        console.error('Telegram test message error:', error);
        req.session.flashMessage = {
            type: 'danger',
            text: 'Pesan tes gagal dikirim ke Telegram.'
        };
    }

    return res.redirect(`/agents/${agentId}/configure`);
};

// Menyimpan konfigurasi Email Manual
exports.saveEmailConfig = async (req, res) => {
    try {
        const customerId = req.session.customer.id;
        const agentId = Number(req.params.id);

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).send('ID Agent tidak valid.');
        }

        // Pastikan agent milik customer yang sedang login
        const [agents] = await db.query(
            `SELECT a.id
             FROM agents a
             JOIN agent_types at ON at.id = a.agent_type_id
             WHERE a.id = ?
               AND a.customer_id = ?
               AND at.code = 'email-assistant'
             LIMIT 1`,
            [agentId, customerId]
        );

        if (agents.length === 0) {
            return res.status(404).send('Email Assistant tidak ditemukan.');
        }

        const {
            email_address,
            username,
            email_password,
            imap_host,
            imap_port,
            imap_security,
            smtp_host,
            smtp_port,
            smtp_security
        } = req.body;

        // Validasi input wajib
        const requiredFields = [
            email_address,
            username,
            imap_host,
            imap_port,
            imap_security,
            smtp_host,
            smtp_port,
            smtp_security
        ];

        if (requiredFields.some(value => !String(value || '').trim())) {
            return res.status(400).send('Semua konfigurasi email wajib diisi.');
        }

        const email = String(email_address).trim().toLowerCase();
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(email) || email.length > 190) {
            return res.status(400).send('Alamat email tidak valid.');
        }

        const validSecurity = ['ssl', 'starttls', 'none'];

        if (
            !validSecurity.includes(imap_security) ||
            !validSecurity.includes(smtp_security)
        ) {
            return res.status(400).send('Pilihan keamanan email tidak valid.');
        }

        const imapPort = Number(imap_port);
        const smtpPort = Number(smtp_port);

        if (
            !Number.isInteger(imapPort) || imapPort < 1 || imapPort > 65535 ||
            !Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535
        ) {
            return res.status(400).send('Port email tidak valid.');
        }

        // Cek apakah agent sudah memiliki akun email
        const [existingAccounts] = await db.query(
            `SELECT id, password_encrypted
             FROM email_accounts
             WHERE agent_id = ?
             LIMIT 1`,
            [agentId]
        );

        let encryptedPassword;

        if (email_password && email_password.trim()) {
            encryptedPassword = encrypt(email_password);
        } else if (existingAccounts.length > 0) {
            // Pertahankan password lama jika tidak diganti
            encryptedPassword = existingAccounts[0].password_encrypted;
        } else {
            return res.status(400).send('Password email wajib diisi.');
        }

        if (existingAccounts.length > 0) {

            // Perbarui akun yang sudah ada
            await db.query(
                `UPDATE email_accounts
                 SET provider = 'imap_smtp',
                     email_address = ?,
                     google_subject = NULL,
                     google_refresh_token_encrypted = NULL,
                     imap_host = ?,
                     imap_port = ?,
                     imap_security = ?,
                     smtp_host = ?,
                     smtp_port = ?,
                     smtp_security = ?,
                     username = ?,
                     password_encrypted = ?,
                     connection_status = 'pending',
                     last_tested_at = NULL
                 WHERE agent_id = ?`,
                [
                    email,
                    imap_host.trim(),
                    imapPort,
                    imap_security,
                    smtp_host.trim(),
                    smtpPort,
                    smtp_security,
                    username.trim(),
                    encryptedPassword,
                    agentId
                ]
            );

        } else {

            // Buat akun email baru
            await db.query(
                `INSERT INTO email_accounts (
                    agent_id,
                    provider,
                    email_address,
                    imap_host,
                    imap_port,
                    imap_security,
                    smtp_host,
                    smtp_port,
                    smtp_security,
                    username,
                    password_encrypted,
                    connection_status
                 ) VALUES (?, 'imap_smtp', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
                [
                    agentId,
                    email,
                    imap_host.trim(),
                    imapPort,
                    imap_security,
                    smtp_host.trim(),
                    smtpPort,
                    smtp_security,
                    username.trim(),
                    encryptedPassword
                ]
            );
        }

        req.session.flashMessage = {
            type: 'success',
            text: 'Konfigurasi email berhasil disimpan. Silakan lakukan pengujian koneksi.'
        };

        return res.redirect(`/agents/${agentId}/configure`);

    } catch (error) {
        console.error('Save email config error:', error);
        return res.status(500).send(
            'Terjadi kesalahan saat menyimpan konfigurasi email.'
        );
    }
};

// Menguji koneksi SMTP Email Manual
exports.testEmailConnection = async (req, res) => {
    const customerId = req.session.customer.id;
    const agentId = Number(req.params.id);

    let transporter = null;
    let emailAccount = null;

    try {
        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).send('ID Agent tidak valid.');
        }

        // Pastikan agent milik customer yang sedang login
        const [accounts] = await db.query(
            `SELECT
                ea.id,
                ea.agent_id,
                ea.provider,
                ea.email_address,
                ea.username,
                ea.password_encrypted,
                ea.smtp_host,
                ea.smtp_port,
                ea.smtp_security
             FROM email_accounts ea
             JOIN agents a ON a.id = ea.agent_id
             JOIN agent_types at ON at.id = a.agent_type_id
             WHERE a.id = ?
               AND a.customer_id = ?
               AND at.code = 'email-assistant'
             LIMIT 1`,
            [agentId, customerId]
        );

        if (accounts.length === 0) {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Konfigurasi akun email tidak ditemukan.'
            };

            return res.redirect(`/agents/${agentId}/configure`);
        }

        emailAccount = accounts[0];

        // Pengujian ini hanya untuk Email Manual
        if (emailAccount.provider !== 'imap_smtp') {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Pengujian ini hanya berlaku untuk Email Manual.'
            };

            return res.redirect(`/agents/${agentId}/configure`);
        }

        // Dekripsi password email
        const password = decrypt(emailAccount.password_encrypted);

        // Membuat transporter SMTP
        transporter = nodemailer.createTransport({
            host: emailAccount.smtp_host,
            port: Number(emailAccount.smtp_port),

            secure: emailAccount.smtp_security === 'ssl',

            requireTLS: emailAccount.smtp_security === 'starttls',

            auth: {
                user: emailAccount.username,
                pass: password
            },

            connectionTimeout: 15000,
            greetingTimeout: 15000,
            socketTimeout: 20000
        });

        // Menguji koneksi dan autentikasi SMTP
        await transporter.verify();

        // Jika berhasil, ubah status menjadi connected
        await db.query(
            `UPDATE email_accounts
             SET connection_status = 'connected',
                 last_tested_at = NOW()
             WHERE id = ?
               AND agent_id = ?`,
            [emailAccount.id, agentId]
        );

        req.session.flashMessage = {
            type: 'success',
            text: 'Koneksi email berhasil diuji. Akun email sudah terhubung.'
        };

    } catch (error) {

        console.error('SMTP connection test failed:', error);

        // Jika gagal, status tetap Pending
        if (emailAccount) {
            await db.query(
                `UPDATE email_accounts
                 SET connection_status = 'pending',
                     last_tested_at = NOW()
                 WHERE id = ?
                   AND agent_id = ?`,
                [emailAccount.id, agentId]
            );
        }

        req.session.flashMessage = {
            type: 'danger',
            text: 'Koneksi email gagal. Periksa kembali konfigurasi SMTP dan password email Anda.'
        };

    } finally {
        if (transporter) {
            transporter.close();
        }
    }

    return res.redirect(`/agents/${agentId}/configure`);
};

// Mengirim email tes ke alamat akun yang sudah terhubung
exports.sendTestEmail = async (req, res) => {
    const customerId = req.session.customer.id;
    const agentId = Number(req.params.id);
    let transporter = null;

    try {
        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).send('ID Agent tidak valid.');
        }

        const [accounts] = await db.query(
            `SELECT ea.id, ea.provider, ea.email_address, ea.username,
                    ea.password_encrypted, ea.google_refresh_token_encrypted,
                    ea.smtp_host, ea.smtp_port, ea.smtp_security,
                    ea.connection_status
             FROM email_accounts ea
             JOIN agents a ON a.id = ea.agent_id
             JOIN agent_types at ON at.id = a.agent_type_id
             WHERE a.id = ?
               AND a.customer_id = ?
               AND at.code = 'email-assistant'
             LIMIT 1`,
            [agentId, customerId]
        );

        if (accounts.length === 0) {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Konfigurasi akun email tidak ditemukan.'
            };
            return res.redirect(`/agents/${agentId}/configure`);
        }

        const emailAccount = accounts[0];
        if (!['imap_smtp', 'gmail'].includes(emailAccount.provider) ||
            emailAccount.connection_status !== 'connected') {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Email tes hanya dapat dikirim melalui akun email yang sudah terhubung.'
            };
            return res.redirect(`/agents/${agentId}/configure`);
        }

        const subject = 'Email tes - Email Assistant';
        const body = 'Email tes berhasil dikirim. Konfigurasi akun Anda siap digunakan oleh Email Assistant.';

        if (emailAccount.provider === 'gmail') {
            if (!emailAccount.google_refresh_token_encrypted) {
                throw new Error('Refresh token Gmail tidak tersedia.');
            }

            const oauth2Client = createOAuthClient();
            oauth2Client.setCredentials({
                refresh_token: decrypt(emailAccount.google_refresh_token_encrypted)
            });

            const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
            const rawMessage = [
                `To: ${emailAccount.email_address}`,
                `From: ${emailAccount.email_address}`,
                `Subject: ${subject}`,
                'MIME-Version: 1.0',
                'Content-Type: text/plain; charset="UTF-8"',
                'Content-Transfer-Encoding: 8bit',
                '',
                body
            ].join('\r\n');

            await gmail.users.messages.send({
                userId: 'me',
                requestBody: {
                    raw: Buffer.from(rawMessage, 'utf8').toString('base64url')
                }
            });
        } else {
            transporter = nodemailer.createTransport({
                host: emailAccount.smtp_host,
                port: Number(emailAccount.smtp_port),
                secure: emailAccount.smtp_security === 'ssl',
                requireTLS: emailAccount.smtp_security === 'starttls',
                auth: {
                    user: emailAccount.username,
                    pass: decrypt(emailAccount.password_encrypted)
                },
                connectionTimeout: 15000,
                greetingTimeout: 15000,
                socketTimeout: 20000
            });

            await transporter.sendMail({
                from: emailAccount.email_address,
                to: emailAccount.email_address,
                subject,
                text: body
            });
        }

        req.session.flashMessage = {
            type: 'success',
            text: `Email tes berhasil dikirim ke ${emailAccount.email_address}.`
        };
    } catch (error) {
        console.error('Test email send failed:', error);
        req.session.flashMessage = {
            type: 'danger',
            text: 'Email tes gagal dikirim. Periksa koneksi akun email dan coba lagi.'
        };
    } finally {
        if (transporter) transporter.close();
    }

    return res.redirect(`/agents/${agentId}/configure`);
};
