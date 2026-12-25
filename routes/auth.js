const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { db, A } = require('../db');
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

const fails = new Map(); // ip -> {n, until}
const blocked = ip => { const f = fails.get(ip); return f && f.n >= 8 && f.until > Date.now(); };
const fail = ip => { const f = fails.get(ip) || { n: 0 }; f.n++; f.until = Date.now() + 10 * 60 * 1000; fails.set(ip, f); };

// Регистрация только в игре. Сюда заходят с игровым ником и паролем.
router.get('/register', (req, res) => res.redirect('/play'));

router.get('/login', (req, res) => res.render('login', { error: null }));
router.post('/login', wrap(async (req, res) => {
  if (blocked(req.ip)) return res.status(429).render('login', { error: 'Слишком много попыток. Подождите 10 минут.' });
  const [[u]] = await db.query(
    `SELECT id, \`${A.c.pass}\` AS password_hash, ${A.sel('banned')} FROM ${A.table} WHERE \`${A.c.nick}\` = ? LIMIT 1`,
    [String(req.body.username || '').slice(0, 32)]);
  const ok = u && typeof u.password_hash === 'string' && await bcrypt.compare(String(req.body.password || ''), u.password_hash).catch(() => false);
  if (!ok) { fail(req.ip); return res.status(400).render('login', { error: 'Неверный ник или пароль.' }); }
  if (Number(u.banned) > 0) return res.status(403).render('login', { error: 'Аккаунт заблокирован.' });
  fails.delete(req.ip);
  req.session.regenerate(err => {
    if (err) { console.error('session regenerate error:', err); return res.status(500).render('login', { error: 'Ошибка сессии. Попробуйте позже.' }); }
    req.session.uid = u.id;
    req.session.save(err => {
      if (err) { console.error('session save error:', err); return res.status(500).render('login', { error: 'Ошибка сессии. Попробуйте позже.' }); }
      console.log('Login OK: uid=' + u.id + ' ip=' + req.ip);
      res.redirect('/cabinet');
    });
  });
}));

router.post('/logout', (req, res) => req.session.destroy(() => res.redirect('/')));
module.exports = router;
