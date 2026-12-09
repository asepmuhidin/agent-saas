
const crypto = require('crypto');
require('dotenv').config();

const ALGORITHM = 'aes-256-gcm';

function getEncryptionKey() {
    const key = process.env.EMAIL_ENCRYPTION_KEY;

    if (!key || !/^[a-f0-9]{64}$/i.test(key)) {
        throw new Error('EMAIL_ENCRYPTION_KEY tidak valid.');
    }

    return Buffer.from(key, 'hex');
}

// Mengenkripsi password
function encrypt(text) {
    const iv = crypto.randomBytes(12);

    const cipher = crypto.createCipheriv(
        ALGORITHM,
        getEncryptionKey(),
        iv
    );

    const encrypted = Buffer.concat([
        cipher.update(text, 'utf8'),
        cipher.final()
    ]);

    const authTag = cipher.getAuthTag();

    return [
        iv.toString('hex'),
        authTag.toString('hex'),
        encrypted.toString('hex')
    ].join(':');
}

// Mendekripsi password
function decrypt(encryptedData) {
    const parts = encryptedData.split(':');

    if (parts.length !== 3) {
        throw new Error('Format data terenkripsi tidak valid.');
    }

    const [ivHex, authTagHex, encryptedHex] = parts;

    const decipher = crypto.createDecipheriv(
        ALGORITHM,
        getEncryptionKey(),
        Buffer.from(ivHex, 'hex')
    );

    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(encryptedHex, 'hex')),
        decipher.final()
    ]);

    return decrypted.toString('utf8');
}

module.exports = { encrypt, decrypt };
