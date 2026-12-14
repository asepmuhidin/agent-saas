const mysql = require('mysql2/promise');
require('dotenv').config();

const useSsl = process.env.DB_SSL === 'true';

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    // Aktifkan hanya jika server MySQL memang mendukung koneksi TLS.
    // Server saat ini tidak mendukung SSL, sehingga memaksa opsi ini
    // menyebabkan HANDSHAKE_NO_SSL_SUPPORT saat login.
    ...(useSsl ? {
        ssl: {
            rejectUnauthorized: false,
            minVersion: 'TLSv1.2'
        }
    } : {})
});

module.exports = pool;
