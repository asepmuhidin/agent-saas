
const { google } = require('googleapis');
require('dotenv').config();

const SCOPES = [
    'openid',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send'
];

function createOAuthClient() {
    const {
        GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET,
        GOOGLE_REDIRECT_URI
    } = process.env;

    if (!GOOGLE_CLIENT_ID ||
        !GOOGLE_CLIENT_SECRET ||
        !GOOGLE_REDIRECT_URI) {
        throw new Error('Konfigurasi Google OAuth belum lengkap.');
    }

    return new google.auth.OAuth2(
        GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET,
        GOOGLE_REDIRECT_URI
    );
}

function generateAuthUrl(state) {
    if (!state) {
        throw new Error('OAuth state wajib tersedia.');
    }

    const oauth2Client = createOAuthClient();

    return oauth2Client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: SCOPES,
        state,
        include_granted_scopes: true
    });
}

async function exchangeCode(code) {
    const oauth2Client = createOAuthClient();
    return await oauth2Client.getToken(code);
}

module.exports = {
    createOAuthClient,
    generateAuthUrl,
    exchangeCode
};