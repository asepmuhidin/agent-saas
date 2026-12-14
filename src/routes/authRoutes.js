
const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const googleAuthController = require('../controllers/googleAuthController');


router.get('/register', authController.showRegister);
router.post('/register', authController.register);

router.get('/login', authController.showLogin);
router.post('/login', authController.login);

router.get('/forgot-password', authController.showForgotPassword);
router.post('/forgot-password', authController.requestPasswordReset);
router.get('/reset-password/:token', authController.showResetPassword);
router.post('/reset-password', authController.resetPassword);


router.get(
    '/google/callback',
    googleAuthController.callback
);

router.post('/logout', authController.logout);

module.exports = router;
