const { encrypt, decrypt } = require('./src/services/encryptionService');

const password = 'PasswordUji123';

const encrypted = encrypt(password);
const decrypted = decrypt(encrypted);

console.log('Password asli  :', password);
console.log('Hasil enkripsi :', encrypted);
console.log('Hasil dekripsi :', decrypted);

console.log(
    'Status:',
    password === decrypted ? 'BERHASIL' : 'GAGAL'
);