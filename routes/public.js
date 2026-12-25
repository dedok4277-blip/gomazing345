const router = require('express').Router();
const { db, A } = require('../db');
const samp = require('../samp');
const memo = require('../lib/memo');
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

router.get('/', wrap(async (req, res) => {
  const home = await memo('home', 30000, async () => {
    const [news] = await db.query('SELECT id, title, LEFT(body, 180) AS preview, created_at FROM gomaz_news ORDER BY id DESC LIMIT 3');
    const [[{ players }]] = await db.query(`SELECT COUNT(*) players FROM ${A.table}`);
    return { news, players };
  });
  res.render('index', { ...home, status: await samp.status() });
}));

router.get('/news', wrap(async (req, res) => {
  const news = await memo('news', 30000, async () => (await db.query('SELECT id, title, LEFT(body, 240) AS preview, created_at FROM gomaz_news ORDER BY id DESC LIMIT 50'))[0]);
  res.render('news', { news });
}));

router.get('/news/:id', wrap(async (req, res) => {
  const [[item]] = await db.query('SELECT * FROM gomaz_news WHERE id = ?', [Number(req.params.id) || 0]);
  if (!item) return res.status(404).render('error', { code: 404, text: 'Новость не найдена.' });
  res.render('news_item', { item });
}));

router.get('/rating', wrap(async (req, res) => {
  const sorts = { money: A.c.money, level: A.c.level, hours: A.c.hours };
  const tabs = Object.keys(sorts).filter(k => sorts[k]);
  const by = tabs.includes(req.query.by) ? req.query.by : tabs[0];
  let rows = [];
  if (by) {
    rows = await memo('rating:' + by, 30000, async () => (await db.query(
      `SELECT \`${A.c.nick}\` AS username, ${A.sel('level')}, ${A.sel('money')}, ${A.sel('hours')} FROM ${A.table}
       ${A.c.banned ? `WHERE \`${A.c.banned}\` = 0` : ''} ORDER BY \`${sorts[by]}\` DESC, id ASC LIMIT 50`))[0]);
  }
  res.render('rating', { rows, by, tabs });
}));

router.get('/shop', wrap(async (req, res) => {
  const products = await memo('shop', 30000, async () => (await db.query('SELECT * FROM gomaz_products ORDER BY price'))[0]);
  res.render('shop', { products, canBuy: !!A.c.donate });
}));

router.get('/rules', (req, res) => res.render('rules'));
router.get('/play', wrap(async (req, res) => res.render('play', { status: await samp.status() })));
module.exports = router;
