
const db = require('../config/database');

exports.requireAuth = async (req, res, next) => {
    if (!req.session.customer) {
        return res.redirect('/auth/login');
    }

    try {
        const customerId = req.session.customer.id;

        const [customers] = await db.query(
            `SELECT id, name, email, status
             FROM customers
             WHERE id = ?
             LIMIT 1`,
            [customerId]
        );

        if (
            customers.length === 0 ||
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
            email: customers[0].email
        };

        next();

    } catch (error) {
        console.error('Auth middleware error:', error);
        res.status(500).send('Gagal memverifikasi status akun.');
    }
};
