const express = require('express');
const router = express.Router();

const db = require('../config/database');
const { requireAdmin } = require('../middleware/authMiddleware');

router.get('/', requireAdmin, async (req, res) => {
    try {
        const [pendingCustomers] = await db.query(
            `SELECT u.id AS user_id, u.email, u.created_at,
                    c.name, c.phone
             FROM users u
             JOIN customers c ON c.user_id = u.id
             WHERE u.role = 'customer'
               AND u.status = 'pending'
             ORDER BY u.created_at ASC`
        );

        const [agents] = await db.query(
            `SELECT a.id, a.agent_name, a.status AS agent_status, a.created_at,
                    c.name AS customer_name, u.email AS customer_email,
                    u.status AS customer_status, at.name AS agent_type_name
             FROM agents a
             JOIN customers c ON c.id = a.customer_id
             JOIN users u ON u.id = c.user_id
             JOIN agent_types at ON at.id = a.agent_type_id
             WHERE u.role = 'customer'
             ORDER BY
                CASE a.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
                a.created_at DESC`
        );

        const [[counts]] = await db.query(
            `SELECT
                SUM(status = 'pending') AS pending_count,
                SUM(status = 'active') AS active_count,
                SUM(status = 'suspended') AS suspended_count
             FROM users
             WHERE role = 'customer'`
        );

        const flashMessage = req.session.flashMessage || null;
        delete req.session.flashMessage;

        return res.render('admin/dashboard', {
            layout: 'layouts/main',
            pageTitle: 'Admin Dashboard',
            pageSubtitle: 'Kelola akun customer',
            activeMenu: 'admin-dashboard',
            pageCss: '/css/dashboard.css',
            customer: req.session.customer,
            pendingCustomers,
            agents,
            counts,
            flashMessage
        });
    } catch (error) {
        console.error('Admin dashboard error:', error);
        return res.status(500).send('Terjadi kesalahan saat membuka dashboard admin.');
    }
});

router.post('/agents/:id/status', requireAdmin, async (req, res) => {
    const agentId = Number(req.params.id);
    const currentStatus = String(req.body.current_status || '');
    const nextStatus = String(req.body.status || '');
    const allowedTransitions = {
        pending: ['active'],
        active: ['stopped'],
        stopped: ['active']
    };

    if (!Number.isSafeInteger(agentId) || agentId <= 0) {
        return res.status(400).send('ID Agent tidak valid.');
    }
    if (!allowedTransitions[currentStatus]?.includes(nextStatus)) {
        return res.status(400).send('Perubahan status agent tidak valid.');
    }

    try {
        const [result] = await db.query(
            `UPDATE agents a
             JOIN customers c ON c.id = a.customer_id
             JOIN users u ON u.id = c.user_id
             SET a.status = ?
             WHERE a.id = ?
               AND a.status = ?
               AND u.role = 'customer'
               AND u.status = 'active'`,
            [nextStatus, agentId, currentStatus]
        );

        req.session.flashMessage = result.affectedRows === 1
            ? { type: 'success', text: `Status agent berhasil diubah menjadi ${nextStatus}.` }
            : { type: 'warning', text: 'Agent tidak ditemukan, pemilik belum aktif, atau statusnya sudah berubah.' };
        return res.redirect('/admin');
    } catch (error) {
        console.error('Update agent status error:', error);
        req.session.flashMessage = {
            type: 'danger',
            text: 'Gagal mengubah status agent. Silakan coba kembali.'
        };
        return res.redirect('/admin');
    }
});

router.post('/users/:id/approve', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
        return res.status(400).send('ID user tidak valid.');
    }

    try {
        const [result] = await db.query(
            `UPDATE users u
             JOIN customers c ON c.user_id = u.id
             SET u.status = 'active'
             WHERE u.id = ?
               AND u.role = 'customer'
               AND u.status = 'pending'`,
            [userId]
        );

        req.session.flashMessage = result.affectedRows === 1
            ? { type: 'success', text: 'Akun customer berhasil disetujui.' }
            : { type: 'warning', text: 'Akun tidak ditemukan atau sudah diproses.' };

        return res.redirect('/admin');
    } catch (error) {
        console.error('Approve customer error:', error);
        req.session.flashMessage = {
            type: 'danger',
            text: 'Gagal menyetujui akun. Silakan coba kembali.'
        };
        return res.redirect('/admin');
    }
});

module.exports = router;
