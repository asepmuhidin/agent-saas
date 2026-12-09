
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

// Memproses registrasi customer
exports.register = async (req, res) => {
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

        // Simpan customer ke database
        await db.query(
            `INSERT INTO customers (name, email, password, phone, status)
             VALUES (?, ?, ?, ?, 'pending')`,
            [
                name.trim(),
                normalizedEmail,
                hashedPassword,
                phone ? phone.trim() : null
            ]
        );

        return res.render('register', {
            error: null,
            success: 'Registrasi berhasil. Akun Anda menunggu aktivasi.',
            old: {}
        });

    } catch (error) {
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
    }
};


// Menampilkan halaman login
exports.showLogin = (req, res) => {
    res.render('login', {
        error: null,
        old: {}
    });
};

// Memproses login customer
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

        const [customers] = await db.query(
            'SELECT id, name, email, password, status FROM customers WHERE email = ? LIMIT 1',
            [normalizedEmail]
        );

        if (customers.length === 0) {
            return res.status(401).render('login', {
                error: 'Email atau password salah.',
                old: { email }
            });
        }

        const customer = customers[0];

        const passwordMatch = await bcrypt.compare(
            password,
            customer.password
        );

        if (!passwordMatch) {
            return res.status(401).render('login', {
                error: 'Email atau password salah.',
                old: { email }
            });
        }

        if (customer.status !== 'active') {
            const message = customer.status === 'pending'
                ? 'Akun Anda masih menunggu aktivasi.'
                : 'Akun Anda sedang ditangguhkan.';

            return res.status(403).render('login', {
                error: message,
                old: { email }
            });
        }

        // Regenerasi session untuk mencegah session fixation
        req.session.regenerate((err) => {
            if (err) {
                console.error(err);
                return res.status(500).render('login', {
                    error: 'Terjadi kesalahan pada server.',
                    old: { email }
                });
            }

            req.session.customer = {
                id: customer.id,
                name: customer.name,
                email: customer.email
            };

            res.redirect('/dashboard');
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