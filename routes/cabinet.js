const router = require('express').Router();
const bcrypt = require('bcryptjs');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { db, pool, A } = require('../db');
const csrf = require('../csrf');
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const need = (req, res, next) => { console.log('cabinet need: user=', !!res.locals.user, 'uid=', req.session.uid); res.locals.user ? next() : res.redirect('/login'); };

const MUSIC_DIR = path.join(__dirname, '..', 'uploads', 'music');
fs.mkdirSync(MUSIC_DIR, { recursive: true });
const MIN_LEVEL = Number(process.env.MUSIC_MIN_ADMIN_LEVEL) || 0;   // 0 — загружать может любой игрок
const PER_USER = Number(process.env.MUSIC_PER_PLAYER) || 5;          // лимит треков на игрока (админы без лимита)
const upload = multer({
  storage: multer.diskStorage({ destination: MUSIC_DIR, filename: (q, f, cb) => cb(null, crypto.randomBytes(8).toString('hex') + '.mp3') }),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  defParamCharset: 'utf8',
  fileFilter: (q, f, cb) => { const ok = path.extname(f.originalname).toLowerCase() === '.mp3'; cb(ok ? null : new Error('Нужен файл .mp3'), ok); },
});

router.get('/cabinet', need, wrap(async (req, res) => {
  const u = res.locals.user;
  const [purchases] = await db.query('SELECT product_name, price, delivered, created_at FROM gomaz_purchases WHERE user_id = ? ORDER BY id DESC LIMIT 20', [u.id]);
  const [tracks] = await db.query('SELECT id, title, url, created_at FROM gomaz_music WHERE owner_id = ? ORDER BY id DESC', [u.id]);
  const [[info]] = await db.query(`SELECT ${[
    A.sel('skin'), A.sel('wanted', 'wanted_level'), A.sel('job'), A.sel('jobRank', 'job_rank'),
    A.sel('org'), A.sel('orgRank', 'org_rank'), A.sel('family'), A.sel('house'),
    A.sel('vehicle'), A.sel('business'), A.sel('snack'), A.sel('pavilion'),
    A.sel('premium'), A.sel('exp'), A.sel('expNext', 'exp_next')
  ].join(', ')} FROM ${A.table} WHERE id = ?`, [u.id]);
  res.render('cabinet', { purchases, tracks, info, canUpload: u.isAdmin || Number(u.admin_level) >= MIN_LEVEL, perUser: PER_USER });
}));

router.post('/cabinet/password', need, wrap(async (req, res) => {
  const { old = '', next: np = '' } = req.body;
  const [[row]] = await db.query(`SELECT \`${A.c.pass}\` AS h FROM ${A.table} WHERE id = ?`, [res.locals.user.id]);
  if (!(await bcrypt.compare(String(old), row.h).catch(() => false))) req.session.flash = 'Старый пароль введён неверно.';
  else if (np.length < 6 || np.length > 64) req.session.flash = 'Новый пароль: от 6 до 64 символов.';
  else {
    const hash = (await bcrypt.hash(np, 12)).replace(/^\$2a\$/, '$2b$'); // тот же формат, что у игрового сервера
    await db.query(`UPDATE ${A.table} SET \`${A.c.pass}\` = ? WHERE id = ?`, [hash, res.locals.user.id]);
    req.session.flash = 'Пароль изменён. В игре теперь действует новый.';
  }
  res.redirect('/cabinet');
}));

// ---- Аудиосистема: игрок загружает mp3, трек появляется в игре по /music ----
router.post('/cabinet/music', need, upload.single('track'), wrap(async (req, res) => {
  const discard = () => { if (req.file) fs.rm(req.file.path, { force: true }, () => {}); };
  const u = res.locals.user;
  if (!csrf.ok(req)) { discard(); console.error('music upload csrf fail, ip=', req.ip); return res.status(403).render('error', { code: 403, text: 'Форма устарела. Обновите страницу.' }); }
  if (!(u.isAdmin || Number(u.admin_level) >= MIN_LEVEL)) { discard(); req.session.flash = 'Загрузка музыки вам недоступна.'; return res.redirect('/cabinet'); }
  if (!req.file) { req.session.flash = 'Выберите mp3-файл.'; return res.redirect('/cabinet'); }
  if (!u.isAdmin) {
    const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM gomaz_music WHERE owner_id = ?', [u.id]);
    if (n >= PER_USER) { discard(); req.session.flash = `Лимит ${PER_USER} треков. Удалите старый, чтобы загрузить новый.`; return res.redirect('/cabinet'); }
  }
  const title = String(req.body.title || '').trim().slice(0, 64) || path.basename(req.file.originalname, '.mp3').slice(0, 64);
  const url = `${process.env.PUBLIC_URL.replace(/\/$/, '')}/music/files/${req.file.filename}`;
  try {
    const [result] = await db.query('INSERT INTO gomaz_music (title, url, owner_id, owner_name) VALUES (?, ?, ?, ?)', [title, url, u.id, u.username]);
    const musicId = result.insertId;
    console.log('music uploaded: id=', musicId, 'user=', u.id);
    try {
      await db.query('INSERT IGNORE INTO gomazing_audio_tracks (id, account_id, title, artist, duration_ms, url, active) VALUES (?, ?, ?, ?, ?, ?, 1)',
        [musicId, u.id, title, 'Неизвестно', 60000, url]);
      await db.query('INSERT IGNORE INTO gomazing_audio_library (account_id, track_id, position) VALUES (?, ?, 0)', [u.id, musicId]);
    } catch (e) { console.error('audio sync error:', e.message); }
    req.session.flash = 'Трек загружен. В игре он появится в списке /music.';
    res.redirect('/cabinet');
  } catch (e) { console.error('music upload error:', e.message); discard(); req.session.flash = 'Ошибка загрузки трека: ' + e.message; return res.redirect('/cabinet'); }
}));

router.post('/cabinet/music/:id/delete', need, wrap(async (req, res) => {
  const u = res.locals.user;
  const [[t]] = await db.query('SELECT id, url, owner_id FROM gomaz_music WHERE id = ?', [Number(req.params.id) || 0]);
  if (t && (u.isAdmin || Number(t.owner_id) === u.id)) {
    await db.query('DELETE FROM gomaz_music WHERE id = ?', [t.id]);
    fs.rm(path.join(MUSIC_DIR, path.basename(t.url)), { force: true }, () => {});
    console.log('music deleted: id=', t.id, 'user=', u.id);
    req.session.flash = 'Трек удалён.';
  } else req.session.flash = 'Нельзя удалить этот трек.';
  res.redirect(req.get('referer') && req.get('referer').includes('/admin') ? '/admin' : '/cabinet');
}));

router.post('/shop/buy/:id', need, wrap(async (req, res) => {
  if (!A.c.donate) { req.session.flash = 'Магазин пока недоступен.'; return res.redirect('/shop'); }
  const conn = await pool.promise().getConnection();
  try {
    await conn.beginTransaction();
    const [[p]] = await conn.query('SELECT * FROM gomaz_products WHERE id = ?', [Number(req.params.id) || 0]);
    if (!p) req.session.flash = 'Товар не найден.';
    else {
      const [r] = await conn.query(`UPDATE ${A.table} SET \`${A.c.donate}\` = \`${A.c.donate}\` - ? WHERE id = ? AND \`${A.c.donate}\` >= ?`, [p.price, res.locals.user.id, p.price]);
      if (!r.affectedRows) req.session.flash = 'Не хватает доната на балансе.';
      else {
        await conn.query('INSERT INTO gomaz_purchases (user_id, product_code, product_name, price) VALUES (?, ?, ?, ?)', [res.locals.user.id, p.code, p.name, p.price]);
        req.session.flash = `Куплено: ${p.name}. Товар придёт на персонажа при следующем входе в игру.`;
      }
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
  res.redirect('/shop');
}));

router.use((err, req, res, next) => { // ошибки загрузки (размер, формат)
  if (err instanceof multer.MulterError || /mp3/.test(err.message)) { req.session.flash = 'Не удалось загрузить: ' + (err.code === 'LIMIT_FILE_SIZE' ? 'файл больше 15 МБ' : err.message); return res.redirect('/cabinet'); }
  next(err);
});
module.exports = router;
