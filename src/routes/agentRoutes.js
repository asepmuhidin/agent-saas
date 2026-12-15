
const express = require('express');
const router = express.Router();

const agentController = require('../controllers/agentController');
const { requireAuth } = require('../middleware/authMiddleware');
const googleAuthController = require('../controllers/googleAuthController');


router.get('/catalog', requireAuth, agentController.showCatalog);

router.post('/select/:id', requireAuth, agentController.selectAgent);

router.get(
    '/:id/configure',
    requireAuth,
    agentController.showEmailConfig
);

router.get(
    '/:id/telegram/connect',
    requireAuth,
    agentController.showTelegramConnect
);

router.post(
    '/:id/telegram/test',
    requireAuth,
    agentController.sendTelegramTest
);

router.post(
    '/:id/telegram/disconnect',
    requireAuth,
    agentController.disconnectTelegram
);


router.get(
    '/:id/google/connect',
    requireAuth,
    googleAuthController.connect
);

router.post(
    '/:id/disconnect',
    requireAuth,
    googleAuthController.disconnect
);



router.post(
    '/:id/configure',
    requireAuth,
    agentController.saveEmailConfig
);

router.post(
    '/:id/email-settings',
    requireAuth,
    agentController.saveEmailAssistantSettings
);

router.post(
    '/:id/test-connection',
    requireAuth,
    agentController.testEmailConnection
);

router.post(
    '/:id/send-test-email',
    requireAuth,
    agentController.sendTestEmail
);


module.exports = router;
