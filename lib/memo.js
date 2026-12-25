// Маленький кэш в памяти: частые запросы к базе не повторяются каждый раз
const store = new Map();
async function memo(key, ttl, fn) {
  const hit = store.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await fn();
  store.set(key, { value, until: Date.now() + ttl });
  return value;
}
memo.clear = () => store.clear();
module.exports = memo;
