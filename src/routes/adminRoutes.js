const express = require('express');
const router = express.Router();

const db = require('../config/database');
const { requireAdmin } = require('../middleware/authMiddleware');

const renderAdminPage = async (req, res, activeMenu) => {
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

        const [users] = await db.query(
            `SELECT u.id AS user_id, u.email, u.role, u.status,
                    u.last_login_at, u.created_at,
                    c.name, c.phone
             FROM users u
             LEFT JOIN customers c ON c.user_id = u.id
             WHERE u.role = 'customer'
             ORDER BY u.created_at DESC`
        );

        const [agents] = await db.query(
            `SELECT a.id, a.agent_name, a.status AS agent_status, a.created_at,
                    c.name AS customer_name, u.email AS customer_email,
                    u.status AS customer_status, at.name AS agent_type_name,
                    ea.email_address, ea.connection_status AS email_status,
                    ea.last_tested_at,
                    ta.telegram_username, ta.chat_id AS telegram_chat_id,
                    ta.connection_status AS telegram_status,
                    ta.connected_at AS telegram_connected_at
             FROM agents a
             JOIN customers c ON c.id = a.customer_id
             JOIN users u ON u.id = c.user_id
             JOIN agent_types at ON at.id = a.agent_type_id
             LEFT JOIN email_accounts ea ON ea.agent_id = a.id
             LEFT JOIN telegram_accounts ta ON ta.agent_id = a.id
             WHERE u.role = 'customer'
             ORDER BY c.name ASC, a.agent_name ASC`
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
            activeMenu,
            pageCss: '/css/dashboard.css',
            customer: req.session.customer,
            users,
            pendingCustomers,
            agents,
            counts,
            flashMessage
        });
    } catch (error) {
        console.error('Admin page error:', error);
        return res.status(500).send('Terjadi kesalahan saat membuka dashboard admin.');
    }
};

router.get('/', requireAdmin, (req, res) => res.redirect('/admin/users'));

router.get('/users', requireAdmin, (req, res) =>
    renderAdminPage(req, res, 'admin-users')
);

router.get('/agents', requireAdmin, (req, res) =>
    renderAdminPage(req, res, 'admin-agents')
);

router.get('/agent-types', requireAdmin, async (req, res) => {
    try {
        const [agentTypes] = await db.query(
            `SELECT id, code, name, description, status, created_at
             FROM agent_types
             ORDER BY status ASC`
        );

        const flashMessage = req.session.flashMessage || null;
        delete req.session.flashMessage;

        return res.render('admin/agent-types', {
            layout: 'layouts/main',
            pageTitle: 'Agent Types',
            pageSubtitle: 'Kelola jenis AI Agent yang tersedia',
            activeMenu: 'admin-agent-types',
            pageCss: '/css/dashboard.css',
            customer: req.session.customer,
            agentTypes,
            flashMessage
        });
    } catch (error) {
        console.error('Admin agent types error:', error);
        return res.status(500).send('Terjadi kesalahan saat membuka manajemen agent types.');
    }
});

router.post('/agent-types', requireAdmin, async (req, res) => {
    const code = String(req.body.code || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim() || null;
    const status = String(req.body.status || 'active');

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code) || !name || !['active', 'inactive'].includes(status)) {
        req.session.flashMessage = { type: 'danger', text: 'Data agent type tidak valid.' };
        return res.redirect('/admin/agent-types');
    }

    try {
        await db.query(
            `INSERT INTO agent_types (code, name, description, status)
             VALUES (?, ?, ?, ?)`,
            [code, name, description, status]
        );
        req.session.flashMessage = { type: 'success', text: 'Agent type berhasil ditambahkan.' };
    } catch (error) {
        console.error('Create agent type error:', error);
        req.session.flashMessage = {
            type: error.code === 'ER_DUP_ENTRY'
                ? 'warning'
                : 'danger',
            text: error.code === 'ER_DUP_ENTRY'
                ? 'Code agent type sudah digunakan.'
                : 'Gagal menambahkan agent type.'
        };
    }

    return res.redirect('/admin/agent-types');
});

router.post('/agent-types/:id', requireAdmin, async (req, res) => {
    const typeId = Number(req.params.id);
    const code = String(req.body.code || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim() || null;
    const status = String(req.body.status || 'active');

    if (!Number.isSafeInteger(typeId) || typeId <= 0 ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code) || !name ||
        !['active', 'inactive'].includes(status)) {
        req.session.flashMessage = { type: 'danger', text: 'Data agent type tidak valid.' };
        return res.redirect('/admin/agent-types');
    }

    try {
        const [result] = await db.query(
            `UPDATE agent_types
             SET code = ?, name = ?, description = ?, status = ?
             WHERE id = ?`,
            [code, name, description, status, typeId]
        );
        req.session.flashMessage = result.affectedRows === 1
            ? { type: 'success', text: 'Agent type berhasil diperbarui.' }
            : { type: 'warning', text: 'Agent type tidak ditemukan.' };
    } catch (error) {
        console.error('Update agent type error:', error);
        req.session.flashMessage = {
            type: error.code === 'ER_DUP_ENTRY' ? 'warning' : 'danger',
            text: error.code === 'ER_DUP_ENTRY'
                ? 'Code agent type sudah digunakan.'
                : 'Gagal memperbarui agent type.'
        };
    }

    return res.redirect('/admin/agent-types');
});

router.post('/agent-types/:id/delete', requireAdmin, async (req, res) => {
    const typeId = Number(req.params.id);
    if (!Number.isSafeInteger(typeId) || typeId <= 0) {
        return res.status(400).send('ID agent type tidak valid.');
    }

    try {
        await db.query('DELETE FROM agent_types WHERE id = ?', [typeId]);
        req.session.flashMessage = { type: 'success', text: 'Agent type berhasil dihapus.' };
    } catch (error) {
        console.error('Delete agent type error:', error);
        req.session.flashMessage = {
            type: error.code === 'ER_ROW_IS_REFERENCED_2' ? 'warning' : 'danger',
            text: error.code === 'ER_ROW_IS_REFERENCED_2'
                ? 'Agent type tidak dapat dihapus karena sudah digunakan oleh agent.'
                : 'Gagal menghapus agent type.'
        };
    }

    return res.redirect('/admin/agent-types');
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
        return res.redirect('/admin/agents');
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

router.post('/users/:id/status', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    const nextStatus = String(req.body.status || '');
    const allowedStatuses = ['active', 'pending', 'suspended'];

    if (!Number.isSafeInteger(userId) || userId <= 0) {
        return res.status(400).send('ID user tidak valid.');
    }

    if (!allowedStatuses.includes(nextStatus)) {
        return res.status(400).send('Status user tidak valid.');
    }

    try {
        const [result] = await db.query(
            `UPDATE users
             SET status = ?
             WHERE id = ?
               AND role = 'customer'`,
            [nextStatus, userId]
        );

        req.session.flashMessage = result.affectedRows === 1
            ? { type: 'success', text: `Status user berhasil diubah menjadi ${nextStatus}.` }
            : { type: 'warning', text: 'User customer tidak ditemukan.' };

        return res.redirect('/admin/users');
    } catch (error) {
        console.error('Update customer status error:', error);
        req.session.flashMessage = {
            type: 'danger',
            text: 'Gagal mengubah status user. Silakan coba kembali.'
        };
        return res.redirect('/admin/users');
    }
});

module.exports = router;
