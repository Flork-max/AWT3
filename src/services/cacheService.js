const { redis } = require('../config/redis');
const env = require('../config/env');
const logger = require('../logger');
const withTimeout = require('../utils/withTimeout');

// Every function here swallows Redis errors: when Redis is down the cache is simply bypassed
// (always a MISS) and the API keeps working. Short timeouts guarantee requests never hang.
const OP_TIMEOUT_MS = 400;

const tenantPrefix = (tenantId) => `cache:${tenantId}:`;

async function get(key) {
  if (!redis.isReady) return null;
  try {
    const raw = await withTimeout(redis.get(key), OP_TIMEOUT_MS, 'redis get');
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.warn({ err: err.message }, 'cache get failed (bypassed)');
    return null;
  }
}

async function set(key, value, ttl = env.CACHE_TTL_SECONDS) {
  if (!redis.isReady) return;
  try {
    await withTimeout(
      redis.set(key, JSON.stringify(value), { expiration: { type: 'EX', value: ttl } }),
      OP_TIMEOUT_MS,
      'redis set',
    );
  } catch (err) {
    logger.warn({ err: err.message }, 'cache set failed (bypassed)');
  }
}

// Delete every cached entry of one tenant (ticket lists + stats). Called after every write.
async function invalidateTenant(tenantId) {
  if (!redis.isReady) return 0;
  try {
    return await withTimeout(
      (async () => {
        let cursor = '0';
        let removed = 0;
        do {
          const res = await redis.scan(cursor, { MATCH: `${tenantPrefix(tenantId)}*`, COUNT: 200 });
          cursor = String(res.cursor);
          if (res.keys.length) removed += await redis.unlink(res.keys);
        } while (cursor !== '0');
        return removed;
      })(),
      1000,
      'redis invalidate',
    );
  } catch (err) {
    logger.warn({ err: err.message }, 'cache invalidate failed (entries expire by TTL)');
    return 0;
  }
}

// Read-through helper. Returns { value, cache: 'HIT' | 'MISS' }.
async function readThrough(key, producer) {
  const hit = await get(key);
  if (hit) return { value: hit, cache: 'HIT' };
  const value = await producer();
  await set(key, value);
  return { value, cache: 'MISS' };
}

module.exports = { get, set, invalidateTenant, readThrough, tenantPrefix };
