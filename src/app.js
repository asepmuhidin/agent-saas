const expressLayouts = require('express-ejs-layouts');
const session = require('express-session');
const express = require('express');
const path = require('path');
const db = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const agentRoutes = require('./routes/agentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const telegramRoutes = require('./routes/telegramRoutes');
const { startEmailPolling } = require('./services/emailPollingService');


require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;


// Konfigurasi EJS dan Layout
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));

app.use(expressLayouts);

// Layout default dinonaktifkan.
// Setiap halaman menentukan layout sendiri.
app.set('layout', false);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false, // Lokal menggunakan HTTP
        maxAge: 1000 * 60 * 60 * 2 // 2 jam
    }
}));



app.use(express.static(path.join(__dirname, '../public')));

// Routes
app.use('/auth', authRoutes);
app.use('/integrations/telegram', telegramRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/admin', adminRoutes);
app.use('/agents', agentRoutes);


// Halaman utama
// Halaman utama
app.get('/', (req, res) => {
    if (req.session.user) {
        return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/dashboard');
    }

    if (req.session.customer) {
        return res.redirect('/dashboard');
    }

    return res.redirect('/auth/login');
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    startEmailPolling();
});
