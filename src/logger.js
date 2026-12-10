const pino = require('pino');
const env = require('./config/env');
const { getContext } = require('./context');

// Every log line automatically gets correlationId / tenantId from the AsyncLocalStorage context.
const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: process.env.SERVICE_NAME || 'deskflow-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  mixin() {
    const c = getContext();
    return c ? { correlationId: c.correlationId, tenantId: c.tenantId, userId: c.userId } : {};
  },
  ...(env.LOG_PRETTY
    ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } }
    : {}),
});

module.exports = logger;
