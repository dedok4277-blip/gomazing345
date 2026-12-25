// Онлайн серверов по протоколу запросов SA-MP/CRMP (UDP). Ответ кэшируется на 15 секунд.
const dgram = require('dgram');
const dns = require('dns').promises;
const PALETTE = ['#ff3d5a', '#ffb020', '#2ee59d', '#27d8ff', '#b7c0d8', '#ff7ac8', '#8b5cff'];
let cache = { at: 0, data: null };

function servers() {
  const e = process.env;
  if (e.SERVERS) {
    // Формат: ИМЯ|ip|порт|#цвет;ИМЯ2|ip|порт  (цвет необязателен)
    return e.SERVERS.split(';').map(s => s.trim()).filter(Boolean).map((s, i) => {
      const [name, ip, port, color] = s.split('|').map(x => (x || '').trim());
      return { name: name || 'Сервер ' + (i + 1), ip, port: Number(port) || 7777, color: /^#[0-9a-f]{3,8}$/i.test(color || '') ? color : PALETTE[i % PALETTE.length] };
    });
  }
  return [{ name: e.SERVER_NAME || 'Сервер', ip: e.SERVER_IP, port: Number(e.SERVER_PORT) || 7777, color: PALETTE[0] }];
}

async function query(host, port) {
  let ip;
  try { ip = /^\d+\.\d+\.\d+\.\d+$/.test(host) ? host : (await dns.lookup(host, { family: 4 })).address; } catch { return null; }
  return new Promise(resolve => {
    const sock = dgram.createSocket('udp4');
    const packet = Buffer.concat([Buffer.from('SAMP'), Buffer.from(ip.split('.').map(Number)), Buffer.from([port & 0xff, (port >> 8) & 0xff]), Buffer.from('i')]);
    const done = v => { clearTimeout(t); try { sock.close(); } catch {} resolve(v); };
    const t = setTimeout(() => done(null), 1500);
    sock.on('error', () => done(null));
    sock.on('message', msg => {
      try { done({ players: msg.readUInt16LE(12), max: msg.readUInt16LE(14) }); } catch { done(null); }
    });
    sock.send(packet, port, ip, err => err && done(null));
  });
}

async function status() {
  if (Date.now() - cache.at < 15000) return cache.data;
  const list = await Promise.all(servers().map(async s => {
    const r = s.ip ? await query(s.ip, s.port) : null;
    return { ...s, online: !!r, players: r ? r.players : 0, max: r ? r.max : 0 };
  }));
  const data = {
    list,
    online: list.some(s => s.online),
    players: list.reduce((a, s) => a + s.players, 0),
    max: list.reduce((a, s) => a + s.max, 0),
  };
  cache = { at: Date.now(), data };
  return data;
}
module.exports = { status, servers };
