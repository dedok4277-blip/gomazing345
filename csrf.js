const crypto = require('crypto');
// Токен и сессия создаются только для вошедших и на странице входа: у обычных посетителей нет записи в базе
exports.attach = (req, res, next) => {
  if (req.path === '/login' && !req.session.csrf) {
    req.session.csrf = crypto.randomBytes(16).toString('hex');
  }
  if (req.session.uid || req.session.csrf || req.path === '/login') {
    res.locals.csrf = req.session.csrf || '';
  } else res.locals.csrf = '';
  next();
};
exports.ok = req => {
  const t = (req.body && req.body._csrf) || req.query._csrf;
  return !!t && t === req.session.csrf;
};
exports.check = (req, res, next) => {
  if (req.path === '/login') return next();
  if (req.method === 'POST' && !(req.headers['content-type'] || '').startsWith('multipart/')) {
    if (!exports.ok(req)) return res.status(403).render('error', { code: 403, text: 'Форма устарела. Обновите страницу и повторите.' });
  }
  next();
};
