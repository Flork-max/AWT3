const mongoose = require('mongoose');
const { redis } = require('../config/redis');
const eventBus = require('./eventBus');
const withTimeout = require('../utils/withTimeout');

async function checkMongo() {
  try {
    if (mongoose.connection.readyState !== 1) return { status: 'down' };
    await withTimeout(mongoose.connection.db.admin().ping(), 1500, 'mongo ping');
    return { status: 'up' };
  } catch (err) {
    return { status: 'down', error: err.message };
  }
}

async function checkRedis() {
  try {
    if (!redis.isReady) return { status: 'down' };
    await withTimeout(redis.ping(), 1000, 'redis ping');
    return { status: 'up' };
  } catch (err) {
    return { status: 'down', error: err.message };
  }
}

// MongoDB is critical (down => 503). Redis or Kafka being down only means "degraded" (still 200).
async function readiness() {
  const [mongo, redisRes, kafka] = await Promise.all([checkMongo(), checkRedis(), eventBus.health()]);
  let status = 'ok';
  if (redisRes.status === 'down' || kafka.status === 'down') status = 'degraded';
  if (mongo.status === 'down') status = 'down';
  return {
    status,
    checks: { mongodb: mongo, redis: redisRes, kafka },
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

module.exports = { readiness };
