const crypto = require('crypto');
const nodemailer = require('nodemailer');

const TOKEN_TTL_MS = 60 * 60 * 1000;

const hashToken = (token) =>
    crypto.createHash('sha256').update(token).digest('hex');

const createResetToken = () => {
    const token = crypto.randomBytes(32).toString('hex');
    return {
        token,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS)
    };
};

const createTransporter = () => {
    const port = Number(process.env.SMTP_PORT || 587);
    if (!process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
        throw new Error('Konfigurasi akun Gmail SMTP belum lengkap.');
    }

    return nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD
        }
    });
};

const sendResetEmail = async ({ email, token }) => {
    const baseUrl = (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
    const resetUrl = `${baseUrl}/auth/reset-password/${token}`;
    const transporter = createTransporter();

    await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: 'Reset Password AI Agent Portal',
        text: `Gunakan link berikut untuk mengatur ulang password Anda. Link berlaku selama 1 jam: ${resetUrl}`,
        html: `
            <p>Anda meminta reset password untuk akun AI Agent Portal.</p>
            <p><a href="${resetUrl}">Reset password Anda</a></p>
            <p>Link ini berlaku selama 1 jam dan hanya dapat digunakan sekali.</p>
            <p>Jika Anda tidak meminta reset password, abaikan email ini.</p>
        `
    });
};

module.exports = { createResetToken, hashToken, sendResetEmail };
