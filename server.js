require('dotenv').config();
for (const k of ['DB_HOST', 'DB_USER', 'DB_NAME', 'SESSION_SECRET', 'PUBLIC_URL']) {
  if (!process.env[k]) { console.error('Заполните в файле .env: ' + k); process.exit(1); }
}
const path = require('path');
const express = require('express');
const compression = require('compression');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const { pool, db, init, A } = require('./db');
const csrf = require('./csrf');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');
app.set('view cache', true);
app.locals.v = Date.now().toString(36); // версия css/js для вечного кэша в браузере
app.use(compression());
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '30d', immutable: true }));
app.use('/music/files', express.static(path.join(__dirname, 'uploads', 'music'), { maxAge: '7d' }));

app.use(session({
  name: 'gomaz.sid',
  secret: process.env.SESSION_SECRET,
  resave: false, saveUninitialized: false,
  store: new MySQLStore({}, pool),
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 14 * 864e5, secure: process.env.PUBLIC_URL.startsWith('https') },
}));
app.use(async (req, res, next) => {
  try {
    const first = require('./samp').servers()[0] || {};
    res.locals.site = { name: process.env.SERVER_NAME || 'Gomazing', ip: first.ip, port: first.port || 7777, discord: process.env.DISCORD_URL || '#' };
    res.locals.user = null;
    if (req.session.uid) {
      console.log('session uid found:', req.session.uid);
      const [[u]] = await db.query(`SELECT ${A.userSelect} FROM ${A.table} WHERE id = ?`, [req.session.uid]);
      if (u && !(Number(u.banned) > 0)) { u.isAdmin = Number(u.admin_level) >= A.adminMin; res.locals.user = u; } else { req.session.uid = null; console.log('session uid invalid, cleared'); }
    } else {
      console.log('no session uid, keys:', Object.keys(req.session));
    }
    res.locals.flash = req.session.flash || null; delete req.session.flash;
    res.locals.fmt = d => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    res.locals.num = n => Number(n).toLocaleString('ru-RU');
    res.locals.val = n => (n === null || n === undefined ? '—' : Number(n).toLocaleString('ru-RU'));
    res.locals.path = req.path;
    next();
  } catch (e) { next(e); }
});
app.use(csrf.attach);
app.use(csrf.check);

app.use('/', require('./routes/public'));
app.use('/', require('./routes/auth'));
app.use('/', require('./routes/cabinet'));
app.use('/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).render('error', { code: 404, text: 'Такой страницы нет.' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { code: 500, text: 'Что-то сломалось на сервере. Попробуйте позже.' });
});

init().then(() => {
  app.listen(process.env.PORT || 3000, () => console.log('Сайт запущен: ' + process.env.PUBLIC_URL));
}).catch(err => { console.error('Ошибка MySQL:', err.message); process.exit(1); });
