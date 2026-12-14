const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    // Pakai TLS agar koneksi terenkripsi; mysql2 tidak perlu meminta RSA
    // public key dari server (cara ini menggantikan allowPublicKeyRetrieval).
    // rejectUnauthorized: false karena MySQL memakai sertifikat self-signed
    // bawaan. Untuk produksi, verifikasi sertifikat dengan CA proper.
    ssl: {
        rejectUnauthorized: false,
        minVersion: 'TLSv1.2'
    }
});

module.exports = pool;