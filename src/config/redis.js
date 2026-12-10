const { createClient } = require('redis');
const env = require('./env');
const logger = require('../logger');

// disableOfflineQueue: when Redis is down, commands fail immediately instead of queueing
// (so requests never hang). The API treats every Redis failure as "cache miss / allow".
const redis = createClient({
  url: env.REDIS_URL,
  disableOfflineQueue: true,
  socket: {
    connectTimeout: 1500,
    reconnectStrategy: (retries) => Math.min(retries * 200, 3000),
  },
});

let lastErrorLog = 0;
redis.on('error', (err) => {
  const now = Date.now();
  if (now - lastErrorLog > 10000) {
    lastErrorLog = now;
    logger.warn({ err: err.message }, 'Redis error (cache bypassed until it recovers)');
  }
});
redis.on('ready', () => logger.info('Redis ready'));
redis.on('end', () => logger.warn('Redis connection closed'));

// Do NOT await: the API must start even if Redis is down.
function connectRedis() {
  redis.connect().catch((err) => logger.warn({ err: err.message }, 'Redis initial connect failed, retrying in background'));
}

module.exports = { redis, connectRedis };
