const http = require('node:http');
const env = require('./config/env');
const logger = require('./logger');
const { connectDb, disconnectDb } = require('./config/db');
const { connectRedis, redis } = require('./config/redis');
const eventBus = require('./services/eventBus');
const { initSockets } = require('./sockets');
const app = require('./app');

async function main() {
  await connectDb(); // MongoDB is mandatory: fail fast if it is not there
  connectRedis(); // optional dependencies: started in the background, never block startup
  eventBus.start();

  const server = http.createServer(app);
  initSockets(server);
  server.listen(env.PORT, () => logger.info({ port: env.PORT }, 'DeskFlow API listening'));

  const shutdown = async (signal) => {
    logger.info({ signal }, 'shutting down');
    server.close();
    await eventBus.stop();
    if (redis.isOpen) await redis.quit().catch(() => {});
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'failed to start');
  process.exit(1);
});
