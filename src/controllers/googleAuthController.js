
const crypto = require('crypto');
const { google } = require('googleapis');

const db = require('../config/database');
const {
    generateAuthUrl,
    exchangeCode,
    createOAuthClient
} = require('../services/googleAuthService');

const {
    encrypt,
    decrypt
} = require('../services/encryptionService');

// Memulai proses Google OAuth
exports.connect = async (req, res) => {
    try {
        const agentId = Number(req.params.id);
        const customerId = req.session.customer.id;

        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).send('ID Agent tidak valid.');
        }

        // Pastikan agent milik customer yang login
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

        const state = crypto.randomBytes(32).toString('hex');

        req.session.googleOAuthState = {
            state,
            agentId,
            createdAt: Date.now()
        };

        const authUrl = generateAuthUrl(state);

        req.session.save(error => {
            if (error) {
                console.error('Session save error:', error);
                return res.status(500).send('Gagal memulai Google OAuth.');
            }

            res.redirect(authUrl);
        });

    } catch (error) {
        console.error('Google OAuth connect error:', error.message);
        res.status(500).send('Gagal memulai koneksi Google.');
    }
};


// Menangani callback Google OAuth
exports.callback = async (req, res) => {
    try {
        const savedState = req.session.googleOAuthState;
        const receivedState = String(req.query.state || '');

        if (
            !savedState ||
            !receivedState ||
            Date.now() - savedState.createdAt > 10 * 60 * 1000 ||
            savedState.state.length !== receivedState.length ||
            !crypto.timingSafeEqual(
                Buffer.from(savedState.state),
                Buffer.from(receivedState)
            )
        ) {
            return res.status(403).send('OAuth state tidak valid atau kedaluwarsa.');
        }

        const agentId = savedState.agentId;
        delete req.session.googleOAuthState;

        if (!req.session.customer) {
            return res.redirect('/auth/login');
        }

        if (req.query.error) {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Proses koneksi Google dibatalkan atau tidak disetujui.'
            };

            return res.redirect(`/agents/${agentId}/configure`);
        }

        const customerId = req.session.customer.id;

        // Periksa kembali kepemilikan agent
        const [agents] = await db.query(
            `SELECT id
             FROM agents
             WHERE id = ? AND customer_id = ?
             LIMIT 1`,
            [agentId, customerId]
        );

        if (agents.length === 0) {
            return res.status(404).send('Agent tidak ditemukan.');
        }

        // Tukar authorization code menjadi token
        const { tokens } = await exchangeCode(req.query.code);

        const oauth2Client = createOAuthClient();
        oauth2Client.setCredentials(tokens);

        // Ambil identitas akun Google
        const oauth2 = google.oauth2({
            version: 'v2',
            auth: oauth2Client
        });

        const { data: profile } = await oauth2.userinfo.get();

        if (!profile.id || !profile.email || !profile.verified_email) {
            throw new Error('Identitas akun Google tidak valid.');
        }

        // Uji akses Gmail
        const gmail = google.gmail({
            version: 'v1',
            auth: oauth2Client
        });

        await gmail.users.getProfile({
            userId: 'me'
        });

        // Cari refresh token lama jika akun sudah pernah terhubung
        const [existingAccounts] = await db.query(
            `SELECT provider, google_subject, google_refresh_token_encrypted
             FROM email_accounts
             WHERE agent_id = ?
             LIMIT 1`,
            [agentId]
        );


        if (existingAccounts.length > 0) {
            const existing = existingAccounts[0];

            const sameGoogleAccount =
                existing.provider === 'gmail' &&
                existing.google_subject === profile.id;

            if (!sameGoogleAccount) {
                req.session.flashMessage = {
                    type: 'warning',
                    text: 'Email Assistant sudah terhubung dengan akun email lain. Putuskan koneksi akun lama sebelum menggantinya.'
                };

                return res.redirect(`/agents/${agentId}/configure`);
            }
        }


        let encryptedRefreshToken;

        if (tokens.refresh_token) {
            encryptedRefreshToken = encrypt(tokens.refresh_token);
        } else if (
            existingAccounts.length > 0 &&
            existingAccounts[0].provider === 'gmail' &&
            existingAccounts[0].google_refresh_token_encrypted
        ) {
            encryptedRefreshToken =
                existingAccounts[0].google_refresh_token_encrypted;
        } else {
            throw new Error('Google tidak memberikan refresh token. Silakan ulangi persetujuan akses.');
        }

        // Simpan atau perbarui akun email
        await db.query(
            `INSERT INTO email_accounts (
                agent_id,
                provider,
                email_address,
                google_subject,
                google_refresh_token_encrypted,
                connection_status,
                last_tested_at
            )
            VALUES (?, 'gmail', ?, ?, ?, 'connected', NOW())
            ON DUPLICATE KEY UPDATE
                provider = 'gmail',
                email_address = VALUES(email_address),
                google_subject = VALUES(google_subject),
                google_refresh_token_encrypted = VALUES(google_refresh_token_encrypted),
                imap_host = NULL,
                smtp_host = NULL,
                username = NULL,
                password_encrypted = NULL,
                connection_status = 'connected',
                last_tested_at = NOW()`,
            [
                agentId,
                profile.email,
                profile.id,
                encryptedRefreshToken
            ]
        );

        req.session.flashMessage = {
            type: 'success',
            text: `Akun Gmail ${profile.email} berhasil dihubungkan.`
        };

        res.redirect(`/agents/${agentId}/configure`);

    } catch (error) {
        console.error('Google OAuth callback error:', error.message);

        req.session.flashMessage = {
            type: 'danger',
            text: 'Gagal menghubungkan Gmail. Silakan coba kembali.'
        };

        const agentId = req.session.googleOAuthState?.agentId;
        res.redirect(agentId ? `/agents/${agentId}/configure` : '/dashboard');
    }
};


// Memutuskan koneksi akun email
exports.disconnect = async (req, res) => {
    const agentId = Number(req.params.id);
    const customerId = req.session.customer.id;

    try {
        if (!Number.isSafeInteger(agentId) || agentId <= 0) {
            return res.status(400).send('ID Agent tidak valid.');
        }

        // Pastikan agent dimiliki customer yang login
        const [accounts] = await db.query(
            `SELECT
                ea.provider,
                ea.google_refresh_token_encrypted
             FROM agents a
             JOIN email_accounts ea ON ea.agent_id = a.id
             WHERE a.id = ?
               AND a.customer_id = ?
             LIMIT 1`,
            [agentId, customerId]
        );

        if (accounts.length === 0) {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Tidak ditemukan akun email yang terhubung.'
            };

            return res.redirect(`/agents/${agentId}/configure`);
        }

        const account = accounts[0];
        let revokeFailed = false;

        // Cabut izin Google jika menggunakan Gmail
        if (
            account.provider === 'gmail' &&
            account.google_refresh_token_encrypted
        ) {
            try {
                const refreshToken = decrypt(
                    account.google_refresh_token_encrypted
                );

                const oauth2Client = createOAuthClient();

                await oauth2Client.revokeToken(refreshToken);

            } catch (error) {
                revokeFailed = true;
                console.error(
                    'Google token revocation failed:',
                    error.message
                );
            }
        }

        // Hapus konfigurasi dan kredensial lokal
        await db.query(
            `DELETE FROM email_accounts
             WHERE agent_id = ?`,
            [agentId]
        );

        if (revokeFailed) {
            req.session.flashMessage = {
                type: 'warning',
                text: 'Koneksi email lokal berhasil diputus, tetapi Google belum mengonfirmasi pencabutan izin. Periksa akses aplikasi pada akun Google Anda.'
            };
        } else {
            req.session.flashMessage = {
                type: 'success',
                text: 'Koneksi akun email berhasil diputus. Anda sekarang dapat menghubungkan akun lain.'
            };
        }

        return res.redirect(`/agents/${agentId}/configure`);

    } catch (error) {
        console.error('Disconnect email error:', error.message);

        req.session.flashMessage = {
            type: 'danger',
            text: 'Gagal memutuskan koneksi email.'
        };

        return res.redirect(`/agents/${agentId}/configure`);
    }
};
