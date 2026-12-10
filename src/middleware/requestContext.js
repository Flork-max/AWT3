const { randomUUID } = require('node:crypto');
const logger = require('../logger');
const { runWithContext } = require('../context');

// Assigns a correlation id (honours an incoming X-Correlation-Id), exposes it as a response header,
// stores it in the async context and writes one structured log line per request.
module.exports = function requestContext(req, res, next) {
  const incoming = req.get('x-correlation-id');
  const correlationId = incoming && /^[\w.-]{8,100}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Correlation-Id', correlationId);
  req.correlationId = correlationId;

  runWithContext({ correlationId }, () => {
    const ctx = require('../context').getContext();
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      logger[level](
        {
          correlationId,
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: Math.round(durationMs * 100) / 100,
          ip: req.ip,
          cache: res.get('X-Cache') || undefined,
        },
        'request completed',
      );
    });
    next();
  });
};
