
const db = require('../config/database');

exports.requireAuth = async (req, res, next) => {
    if (req.session.user && req.session.user.role === 'admin') {
        return res.redirect('/admin');
    }

    if (!req.session.customer) {
        return res.redirect('/auth/login');
    }

    try {
        const customerId = req.session.customer.id;

        const [customers] = await db.query(
            `SELECT c.id, c.name, u.id AS user_id, u.email, u.role, u.status
             FROM customers c
             JOIN users u ON u.id = c.user_id
             WHERE c.id = ?
             LIMIT 1`,
            [customerId]
        );

        if (
            customers.length === 0 ||
            customers[0].role !== 'customer' ||
            customers[0].status !== 'active'
        ) {
            return req.session.destroy((error) => {
                if (error) {
                    console.error('Session destroy error:', error);
                }

                res.clearCookie('connect.sid');
                return res.redirect('/auth/login');
            });
        }

        // Perbarui informasi session
        req.session.customer = {
            id: customers[0].id,
            name: customers[0].name,
            email: customers[0].email,
            role: customers[0].role
        };
        req.session.user = {
            id: customers[0].user_id,
            role: customers[0].role,
            email: customers[0].email
        };

        next();

    } catch (error) {
        console.error('Auth middleware error:', error);
        res.status(500).send('Gagal memverifikasi status akun.');
    }
};

exports.requireAdmin = async (req, res, next) => {
    if (!req.session.user || req.session.user.role !== 'admin') {
        if (req.session.customer && req.session.customer.role === 'customer') {
            return res.redirect('/dashboard');
        }
        return res.redirect('/auth/login');
    }

    try {
        const [users] = await db.query(
            `SELECT id, email, role, status
             FROM users
             WHERE id = ?
             LIMIT 1`,
            [req.session.user.id]
        );

        if (users.length === 0 || users[0].role !== 'admin' || users[0].status !== 'active') {
            return req.session.destroy(error => {
                if (error) console.error('Admin session destroy error:', error);
                res.clearCookie('connect.sid');
                return res.redirect('/auth/login');
            });
        }

        req.session.user = {
            id: users[0].id,
            role: users[0].role,
            email: users[0].email
        };
        req.session.customer = {
            name: users[0].email,
            email: users[0].email,
            role: 'admin'
        };

        next();
    } catch (error) {
        console.error('Admin auth middleware error:', error);
        res.status(500).send('Gagal memverifikasi status administrator.');
    }
};
