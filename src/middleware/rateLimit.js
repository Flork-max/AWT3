const { redis } = require('../config/redis');
const env = require('../config/env');
const logger = require('../logger');
const withTimeout = require('../utils/withTimeout');
const { tooMany } = require('../utils/AppError');

// Fixed-window counter in Redis: INCR + EXPIRE NX + TTL in one MULTI.
async function hit(key, windowSeconds) {
  const [count, , ttl] = await withTimeout(
    redis.multi().incr(key).expire(key, windowSeconds, 'NX').ttl(key).exec(),
    500,
    'redis rate-limit',
  );
  let remaining = Number(ttl);
  if (remaining < 0) {
    await redis.expire(key, windowSeconds);
    remaining = windowSeconds;
  }
  return { count: Number(count), retryAfter: remaining };
}

// Login limiter: 5 attempts / minute per (IP + email). The 6th gets 429 + Retry-After.
// Fail-open: if Redis is down we let the request through instead of blocking logins.
async function loginRateLimit(req, res, next) {
  const email = String(req.valid?.body?.email || '').toLowerCase();
  const key = `rl:login:${req.ip}:${email}`;
  try {
    if (!redis.isReady) throw new Error('redis not ready');
    const { count, retryAfter } = await hit(key, env.LOGIN_RATE_WINDOW_SECONDS);
    res.set('X-RateLimit-Limit', String(env.LOGIN_RATE_LIMIT));
    res.set('X-RateLimit-Remaining', String(Math.max(0, env.LOGIN_RATE_LIMIT - count)));
    if (count > env.LOGIN_RATE_LIMIT) {
      throw tooMany(`Too many login attempts. Try again in ${retryAfter} seconds.`, retryAfter);
    }
  } catch (err) {
    if (err.status === 429) throw err;
    logger.warn({ err: err.message }, 'rate limiter unavailable, allowing request');
  }
  next();
}

module.exports = { loginRateLimit };
