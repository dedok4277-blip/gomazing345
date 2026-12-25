const mysql = require('mysql2');
const e = process.env;

const pool = mysql.createPool({
  host: e.DB_HOST, port: Number(e.DB_PORT) || 3306,
  user: e.DB_USER, password: e.DB_PASSWORD, database: e.DB_NAME,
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
    created: pick(e.COL_CREATED, 'created_at', 'reg_date', 'register_date'),
  };
  if (!A.c.nick || !A.c.pass) throw new Error('В таблице нет колонок nickname и password_hash. Укажите имена в .env (COL_NICK, COL_PASS).');
  A.userSelect = ['id', A.sel('nick', 'username'), A.sel('admin', 'admin_level'), A.sel('money'), A.sel('level'),
    A.sel('hours'), A.sel('donate'), A.sel('banned'), A.sel('created', 'created_at')].join(', ');
  console.log('Колонки аккаунтов:', Object.entries(A.c).map(([k, v]) => `${k}=${v || '—'}`).join(' '));

  await db.query(`CREATE TABLE IF NOT EXISTS gomaz_news (
    id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(150) NOT NULL, body TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) DEFAULT CHARSET=utf8mb4`);
  console.log('table gomaz_news ensured');
  await db.query(`CREATE TABLE IF NOT EXISTS gomaz_products (
    id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(80) NOT NULL, description VARCHAR(255) NOT NULL DEFAULT '',
    price INT NOT NULL, code VARCHAR(40) NOT NULL) DEFAULT CHARSET=utf8mb4`);
  console.log('table gomaz_products ensured');
  // Игровой сервер читает эту таблицу: delivered = 0 → выдать товар и поставить 1
  await db.query(`CREATE TABLE IF NOT EXISTS gomaz_purchases (
    id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, product_code VARCHAR(40) NOT NULL,
    product_name VARCHAR(80) NOT NULL, price INT NOT NULL, delivered TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) DEFAULT CHARSET=utf8mb4`);
  console.log('table gomaz_purchases ensured');
  await db.query(`CREATE TABLE IF NOT EXISTS gomaz_music (
    id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(64) NOT NULL, url VARCHAR(255) NOT NULL,
    owner_id INT NULL, owner_name VARCHAR(32) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) DEFAULT CHARSET=utf8mb4`);
  console.log('table gomaz_music ensured');
  await db.query(`CREATE TABLE IF NOT EXISTS gomazing_audio_tracks (
    id INT UNSIGNED PRIMARY KEY, account_id INT UNSIGNED NOT NULL DEFAULT 0,
    title VARCHAR(96) NOT NULL, artist VARCHAR(96) NOT NULL DEFAULT '',
    duration_ms INT UNSIGNED NOT NULL DEFAULT 60000, url VARCHAR(384) NOT NULL,
    active TINYINT UNSIGNED NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY(account_id,active)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  console.log('table gomazing_audio_tracks ensured');
  await db.query(`CREATE TABLE IF NOT EXISTS gomazing_audio_library (
    account_id INT UNSIGNED NOT NULL, track_id INT UNSIGNED NOT NULL,
    position TINYINT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY(account_id,track_id), KEY(track_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  console.log('table gomazing_audio_library ensured');
  await db.query(`CREATE TABLE IF NOT EXISTS sessions (
    session_id VARCHAR(128) NOT NULL PRIMARY KEY,
    expires INT(11) UNSIGNED NOT NULL,
    data TEXT
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  console.log('table sessions ensured');
  const [mc] = await db.query("SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gomaz_music'");
  const mcs = new Set(mc.map(r => r.c));
  if (!mcs.has('owner_id')) await db.query('ALTER TABLE gomaz_music ADD COLUMN owner_id INT NULL');
  if (!mcs.has('owner_name')) await db.query('ALTER TABLE gomaz_music ADD COLUMN owner_name VARCHAR(32) NULL');

  const [[{ n }]] = await db.query('SELECT COUNT(*) n FROM gomaz_news');
  if (!n) await db.query('INSERT INTO gomaz_news (title, body) VALUES (?, ?)', ['Добро пожаловать на ' + (e.SERVER_NAME || 'сервер'),
    'Сервер открыт. Зарегистрируйтесь в игре, а на сайт входите с тем же ником и паролем.\n\nСледите за новостями: здесь появляются обновления и события.']);
  const [[{ p }]] = await db.query('SELECT COUNT(*) p FROM gomaz_products');
  if (!p) await db.query('INSERT INTO gomaz_products (name, description, price, code) VALUES ?', [[
    ['Стартовый набор', '500 000 игровых рублей на счёт', 100, 'money_500k'],
    ['VIP на 30 дней', 'Бонус к зарплате, особый префикс в чате', 300, 'vip_30'],
    ['Смена ника', 'Один раз сменить ник персонажа', 150, 'rename'],
  ]]);
}

module.exports = { pool, db, init, A };
