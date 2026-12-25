const router=require('express').Router()
const { A, pool }=require('../db')
const need=(req,res,next)=>res.locals.user?next():res.redirect('/#login')
const wrap=fn=>(req,res,next)=>fn(req,res,next).catch(next)
router.post('/shop/buy/:id', need, wrap(async (req, res) => {
  if (!A.c.donate) { req.session.flash = 'Магазин пока недоступен.'; return res.redirect('/shop'); }
  const conn = await pool.promise().getConnection();
  try {
    await conn.beginTransaction();
    const [[p]] = await conn.query('SELECT * FROM gomaz_products WHERE id = ?', [Number(req.params.id) || 0]);
    if (!p || p.price<1) req.session.flash = 'Товар не найден.';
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

module.exports=router
