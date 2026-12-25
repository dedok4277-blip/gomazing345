const router = require('express').Router();
const { db, A } = require('../db');
const memo = require('../lib/memo');
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

router.use((req, res, next) => {
  if (!res.locals.user) return res.redirect('/login');
  if (!res.locals.user.isAdmin) return res.status(403).render('error', { code: 403, text: 'Раздел только для администраторов.' });
  if (req.method === 'POST') res.on('finish', memo.clear);
  next();
});
const back = (req, res, msg) => { req.session.flash = msg; res.redirect('/admin'); };

router.get('/', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().replace(/[%_]/g, '');
  const [users] = await db.query(
    `SELECT id, \`${A.c.nick}\` AS username, ${A.sel('email')}, ${A.sel('admin', 'admin_level')}, ${A.sel('donate')}, ${A.sel('banned')}
     FROM ${A.table} ${q ? `WHERE \`${A.c.nick}\` LIKE ?` : ''} ORDER BY id DESC LIMIT 30`, q ? ['%' + q + '%'] : []);
  const [news] = await db.query('SELECT id, title FROM gomaz_news ORDER BY id DESC LIMIT 30');
  const [products] = await db.query('SELECT * FROM gomaz_products ORDER BY price');
  const [music] = await db.query('SELECT * FROM gomaz_music ORDER BY id DESC');
  res.render('admin', { users, news, products, music, q, hasDonate: !!A.c.donate, hasBan: !!A.c.banned });
}));

router.post('/user/:id/donate', wrap(async (req, res) => {
  if (!A.c.donate) return back(req, res, 'В таблице нет колонки доната.');
  const amount = parseInt(req.body.amount, 10);
  if (!Number.isInteger(amount) || Math.abs(amount) > 1e6) return back(req, res, 'Некорректная сумма.');
  await db.query(`UPDATE ${A.table} SET \`${A.c.donate}\` = GREATEST(\`${A.c.donate}\` + ?, 0) WHERE id = ?`, [amount, Number(req.params.id)]);
  back(req, res, 'Баланс изменён.');
}));
router.post('/user/:id/ban', wrap(async (req, res) => {
  if (!A.c.banned) return back(req, res, 'В таблице нет колонки блокировки.');
  if (Number(req.params.id) === res.locals.user.id) return back(req, res, 'Себя блокировать нельзя.');
  await db.query(`UPDATE ${A.table} SET \`${A.c.banned}\` = IF(\`${A.c.banned}\` > 0, 0, 1) WHERE id = ?`, [Number(req.params.id)]);
  back(req, res, 'Статус блокировки изменён.');
}));

router.post('/news', wrap(async (req, res) => {
  const title = String(req.body.title || '').trim().slice(0, 150), body = String(req.body.body || '').trim().slice(0, 20000);
  if (!title || !body) return back(req, res, 'Заполните заголовок и текст.');
  await db.query('INSERT INTO gomaz_news (title, body) VALUES (?, ?)', [title, body]);
  back(req, res, 'Новость опубликована.');
}));
router.post('/news/:id/delete', wrap(async (req, res) => {
  await db.query('DELETE FROM gomaz_news WHERE id = ?', [Number(req.params.id)]);
  back(req, res, 'Новость удалена.');
}));

router.post('/product', wrap(async (req, res) => {
  const { name = '', description = '', code = '' } = req.body, price = parseInt(req.body.price, 10);
  if (!name.trim() || !/^[a-z0-9_]{2,40}$/.test(code) || !(price > 0)) return back(req, res, 'Название, код (a-z, 0-9, _) и цена обязательны.');
  await db.query('INSERT INTO gomaz_products (name, description, price, code) VALUES (?, ?, ?, ?)', [name.trim().slice(0, 80), description.slice(0, 255), price, code]);
  back(req, res, 'Товар добавлен.');
}));
router.post('/product/:id/delete', wrap(async (req, res) => {
  await db.query('DELETE FROM gomaz_products WHERE id = ?', [Number(req.params.id)]);
  back(req, res, 'Товар удалён.');
}));
// Загрузка и удаление музыки — в routes/cabinet.js (/cabinet/music), админ может удалять любые треки
module.exports = router;
