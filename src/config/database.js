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
    // Diaktifkan lewat DB_SSL=true di .env. Server mendukung TLS; caching_sha2_password
    // butuh TLS (atau public key retrieval) untuk verifikasi password di koneksi plaintext.
    ...(useSsl ? {
        ssl: {
            rejectUnauthorized: false,
            minVersion: 'TLSv1.2'
        }
    } : {})
});

module.exports = pool;
