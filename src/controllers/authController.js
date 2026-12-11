
const bcrypt = require('bcrypt');
const db = require('../config/database');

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
