
const bcrypt = require('bcrypt');
const db = require('../config/database');
const { createResetToken, hashToken, sendResetEmail } = require('../services/passwordResetService');

// Menampilkan halaman registrasi
exports.showRegister = (req, res) => {
    res.render('register', {
        error: null,
        success: null,
        old: {}
    });
};

// Memproses registrasi user dan profil customer
exports.register = async (req, res) => {
    let connection;
    try {
        const { name, email, phone, password, confirmPassword } = req.body;

        // Validasi input
        if (!name || !email || !password || !confirmPassword) {
            return res.status(400).render('register', {
                error: 'Nama, email, dan password wajib diisi.',
                success: null,
                old: { name, email, phone }
            });
        }

        if (password.length < 8) {
            return res.status(400).render('register', {
                error: 'Password minimal 8 karakter.',
                success: null,
                old: { name, email, phone }
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).render('register', {
                error: 'Konfirmasi password tidak cocok.',
                success: null,
                old: { name, email, phone }
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 12);

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [userResult] = await connection.query(
            `INSERT INTO users (email, password, role, status)
             VALUES (?, ?, 'customer', 'pending')`,
            [normalizedEmail, hashedPassword]
        );

        await connection.query(
            `INSERT INTO customers (user_id, name, phone)
             VALUES (?, ?, ?)`,
            [userResult.insertId, name.trim(), phone ? phone.trim() : null]
        );

        await connection.commit();

        return res.render('register', {
            error: null,
            success: 'Registrasi berhasil. Akun Anda menunggu aktivasi.',
            old: {}
        });

    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error('Registration rollback error:', rollbackError);
            }
        }
        console.error('Registration error:', error);

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).render('register', {
                error: 'Email tersebut sudah terdaftar.',
                success: null,
                old: {
                    name: req.body.name,
                    email: req.body.email,
                    phone: req.body.phone
                }
            });
        }

        return res.status(500).render('register', {
            error: 'Terjadi kesalahan pada server. Silakan coba kembali.',
            success: null,
            old: {
                name: req.body.name,
                email: req.body.email,
                phone: req.body.phone
            }
        });
    } finally {
        if (connection) connection.release();
    }
};


// Menampilkan halaman login
exports.showLogin = (req, res) => {
    res.render('login', {
        error: null,
        old: {}
    });
};

exports.showForgotPassword = (req, res) => {
    res.render('forgot-password', { error: null, success: null, old: {} });
};

exports.requestPasswordReset = async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();

    if (!email) {
        return res.status(400).render('forgot-password', {
            error: 'Email wajib diisi.',
            success: null,
            old: { email }
        });
    }

    try {
        const [users] = await db.query(
            `SELECT id, email FROM users WHERE email = ? LIMIT 1`,
            [email]
        );

        if (users.length === 0) {
            return res.status(404).render('forgot-password', {
                error: 'Email tidak terdaftar.',
                success: null,
                old: { email }
            });
        }

        const reset = createResetToken();
        await db.query(
            `DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL`,
            [users[0].id]
        );
        await db.query(
            `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
             VALUES (?, ?, ?)`,
            [users[0].id, reset.tokenHash, reset.expiresAt]
        );
        await sendResetEmail({ email: users[0].email, token: reset.token });

        return res.render('forgot-password', {
            error: null,
            success: 'Email berhasil dikirim. Silakan periksa inbox atau folder spam untuk link reset password.',
            old: {}
        });
    } catch (error) {
        console.error('Password reset request error:', error);
        return res.status(500).render('forgot-password', {
            error: 'Email reset password gagal dikirim. Periksa konfigurasi email server.',
            success: null,
            old: { email }
        });
    }
};

exports.showResetPassword = async (req, res) => {
    const token = String(req.params.token || '');
    const tokenHash = hashToken(token);

    try {
        const [tokens] = await db.query(
            `SELECT id FROM password_reset_tokens
             WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
             LIMIT 1`,
            [tokenHash]
        );

        return res.render('reset-password', {
            token,
            valid: tokens.length > 0,
            error: null,
            success: null
        });
    } catch (error) {
        console.error('Show reset password error:', error);
        return res.status(500).render('reset-password', {
            token,
            valid: false,
            error: 'Link reset password tidak dapat diproses.',
            success: null
        });
    }
};

exports.resetPassword = async (req, res) => {
    const token = String(req.body.token || '');
    const password = String(req.body.password || '');
    const confirmPassword = String(req.body.confirmPassword || '');
    const renderError = (error) => res.status(400).render('reset-password', {
        token,
        valid: true,
        error,
        success: null
    });

    if (password.length < 8) return renderError('Password minimal 8 karakter.');
    if (password !== confirmPassword) return renderError('Konfirmasi password tidak cocok.');

    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        const [tokens] = await connection.query(
            `SELECT id, user_id FROM password_reset_tokens
             WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
             LIMIT 1 FOR UPDATE`,
            [hashToken(token)]
        );

        if (tokens.length === 0) {
            await connection.rollback();
            return res.status(400).render('reset-password', {
                token, valid: false, error: 'Link reset password tidak valid atau sudah kedaluwarsa.', success: null
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        await connection.query('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, tokens[0].user_id]);
        await connection.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [tokens[0].id]);
        await connection.commit();

        return res.render('reset-password', {
            token: '', valid: false, error: null,
            success: 'Password berhasil diubah. Silakan login kembali.'
        });
    } catch (error) {
        if (connection) await connection.rollback().catch(() => {});
        console.error('Reset password error:', error);
        return renderError('Password gagal diubah. Silakan coba kembali.');
    } finally {
        if (connection) connection.release();
    }
};

// Memproses login user lalu mengarahkan sesuai role
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).render('login', {
                error: 'Email dan password wajib diisi.',
                old: { email }
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [users] = await db.query(
            `SELECT u.id AS user_id, u.email, u.password, u.role, u.status,
                    c.id AS customer_id, c.name
             FROM users u
             LEFT JOIN customers c ON c.user_id = u.id
             WHERE u.email = ?
             LIMIT 1`,
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(401).render('login', {
                error: 'Email atau password salah.',
                old: { email }
            });
        }

        const user = users[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).render('login', {
                error: 'Email atau password salah.',
                old: { email }
            });
        }

        if (user.status !== 'active') {
            const message = user.status === 'pending'
                ? 'Akun Anda masih menunggu aktivasi.'
                : 'Akun Anda sedang ditangguhkan.';

            return res.status(403).render('login', {
                error: message,
                old: { email }
            });
        }

        if (user.role === 'customer' && !user.customer_id) {
            return res.status(403).render('login', {
                error: 'Profil customer tidak ditemukan. Hubungi administrator.',
                old: { email }
            });
        }

        await db.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.user_id]);

        // Regenerasi session untuk mencegah session fixation
        req.session.regenerate((err) => {
            if (err) {
                console.error(err);
                return res.status(500).render('login', {
                    error: 'Terjadi kesalahan pada server.',
                    old: { email }
                });
            }

            req.session.user = {
                id: user.user_id,
                role: user.role,
                email: user.email
            };

            if (user.role === 'admin') {
                req.session.customer = {
                    name: user.email,
                    email: user.email,
                    role: 'admin'
                };
                return res.redirect('/admin');
            }

            req.session.customer = {
                id: user.customer_id,
                name: user.name,
                email: user.email,
                role: 'customer'
            };

            return res.redirect('/dashboard');
        });

    } catch (error) {
        console.error('Login error:', error);

        res.status(500).render('login', {
            error: 'Terjadi kesalahan pada server.',
            old: { email: req.body.email }
        });
    }
};

// Memproses logout customer
exports.logout = (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            console.error('Logout error:', error);
            return res.status(500).send(
                'Terjadi kesalahan saat logout.'
            );
        }

        // Hapus cookie session
        res.clearCookie('connect.sid', {
            path: '/'
        });

        return res.redirect('/auth/login');
    });
};
