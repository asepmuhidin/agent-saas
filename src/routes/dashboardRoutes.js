
const express = require('express');
const router = express.Router();

const db = require('../config/database');
const { requireAuth } = require('../middleware/authMiddleware');

router.get('/', requireAuth, async (req, res) => {
    try {
        const customerId = req.session.customer.id;

        const [agents] = await db.query(
            `SELECT
                a.id,
                a.agent_name,
                a.status,
                a.created_at,
                ea.email_address,
                ea.provider,
                ea.connection_status AS email_status
             FROM agents a
             LEFT JOIN email_accounts ea ON ea.agent_id = a.id
             WHERE a.customer_id = ?
             ORDER BY
                CASE a.status WHEN 'active' THEN 0 ELSE 1 END,
                a.agent_name ASC`,
            [customerId]
        );

        const totalAgents = agents.length;

        const activeAgents = agents.filter(
            agent => agent.status === 'active'
        ).length;

        const flashMessage = req.session.flashMessage || null;
        delete req.session.flashMessage;

        res.render('dashboard', {
            layout: 'layouts/main',

            pageTitle: 'Customer Dashboard',
            pageSubtitle: 'AI Agent Management Portal',
            activeMenu: 'dashboard',
            pageCss: '/css/dashboard.css',
            customer: req.session.customer,
            agents,
            totalAgents,
            activeAgents,
            flashMessage
        });

    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).send(
            'Terjadi kesalahan saat membuka Dashboard.'
        );
    }
});

module.exports = router;
