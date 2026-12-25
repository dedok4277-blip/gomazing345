const mysql = require('mysql2');
const e = process.env;

const pool = mysql.createPool({
  host: e.DB_HOST, port: Number(e.DB_PORT) || 3306,
  user: e.DB_USER, password: e.DB_PASSWORD, database: e.DB_NAME,
  ssl: e.DB_TLS==='on'?{verifyIdentity:true,rejectUnauthorized:true,...(e.DB_CA?{ca:require('fs').readFileSync(e.DB_CA)}:{})}:undefined,
  charset: 'utf8mb4', connectionLimit: 10,
  connectTimeout: 10000,
});
const db = pool.promise();

// Описание игровой таблицы аккаунтов. Заполняется в init() по реальным колонкам базы.
const A = { table: '', c: {}, userSelect: '', adminMin: Number(e.SITE_ADMIN_LEVEL) || 6 };
A.sel = (name, alias) => (A.c[name] ? `\`${A.c[name]}\` AS ${alias || name}` : `NULL AS ${alias || name}`);

async function init() {
  const table = e.ACCOUNTS_TABLE || 'gomazing_accounts';
  const [rows] = await db.query('SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table]);
  if (!rows.length) throw new Error(`Таблица ${table} не найдена в базе ${e.DB_NAME}`);
  const have = new Map(rows.map(r => [r.c.toLowerCase(), r.c]));
  const pick = (env, ...names) => {
    for (const n of [env, ...names]) if (n && have.has(n.toLowerCase())) return have.get(n.toLowerCase());
    return null;
  };
  A.table = '`' + table.replace(/[^\w]/g, '') + '`';
  A.c = {
    nick: pick(e.COL_NICK, 'nickname'),
    pass: pick(e.COL_PASS, 'password_hash'),
    email: pick(e.COL_EMAIL, 'email'),
    money: pick(e.COL_MONEY, 'money'),
    admin: pick(e.COL_ADMIN, 'admin_level'),
    skin: pick(e.COL_SKIN, 'skin'),
    wanted: pick(e.COL_WANTED_LEVEL, 'wanted_level'),
    job: pick(e.COL_JOB, 'job'),
    jobRank: pick(e.COL_JOB_RANK, 'job_rank'),
    org: pick(e.COL_ORGANIZATION, 'organization'),
    orgRank: pick(e.COL_ORG_RANK, 'org_rank'),
    family: pick(e.COL_FAMILY_STATUS, 'family_status'),
    house: pick(e.COL_HOUSE, 'house'),
    vehicle: pick(e.COL_VEHICLE, 'vehicle'),
    business: pick(e.COL_BUSINESS, 'business'),
    snack: pick(e.COL_SNACK_BAR, 'snack_bar'),
    pavilion: pick(e.COL_PAVILION, 'pavilion'),
    premium: pick(e.COL_PREMIUM, 'premium'),
    exp: pick(e.COL_EXP, 'exp'),
    expNext: pick(e.COL_EXP_NEXT, 'exp_next'),
    level: pick(e.COL_LEVEL, 'level', 'lvl'),
    hours: pick(e.COL_HOURS, 'hours', 'played_hours', 'playtime'),
    donate: pick(e.COL_DONATE, 'donate', 'donat', 'donate_balance', 'coins'),
    banned: pick(e.COL_BANNED, 'banned', 'ban'),
    created: pick(e.COL_CREATED, 'registered_at','created_at', 'reg_date', 'register_date'),
  };
  if (!A.c.nick || !A.c.pass) throw new Error('В таблице нет колонок nickname и password_hash. Укажите имена в .env (COL_NICK, COL_PASS).');
  if(!A.c.nick||!A.c.pass||!A.c.money)throw Error('Missing columns')
  A.userSelect = ['id', A.sel('nick', 'username'), A.sel('admin', 'admin_level'), A.sel('money'), A.sel('level'),
    A.sel('skin'), 'UNIX_TIMESTAMP(last_login) AS lastLogin','UNIX_TIMESTAMP(registered_at) AS registeredAt',A.sel('hours'), A.sel('donate'), A.sel('banned'), A.sel('created', 'created_at')].join(', ');
  console.log('Колонки аккаунтов:', Object.entries(A.c).map(([k, v]) => `${k}=${v || '—'}`).join(' '));

}
module.exports={pool,db,init,A}
