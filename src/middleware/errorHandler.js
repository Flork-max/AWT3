const { ZodError } = require('zod');
const logger = require('../logger');
const { AppError } = require('../utils/AppError');

// ONE error format for the whole API:
// { "error": { "code": "...", "message": "...", "details": [...], "correlationId": "..." } }
function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
      correlationId: req.correlationId,
    },
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong';
  let details;

  if (err instanceof AppError) {
    ({ status, code, message, details } = err);
    if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));
  } else if (err instanceof ZodError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body is not valid JSON';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body too large';
  } else if (err.code === 11000) {
    status = 409;
    code = 'DUPLICATE_KEY';
    message = 'A resource with the same unique value already exists';
  }

  if (status >= 500) logger.error({ err, path: req.originalUrl }, 'Unhandled error');
  res.status(status).json({ error: { code, message, ...(details ? { details } : {}), correlationId: req.correlationId } });
}

module.exports = { errorHandler, notFoundHandler };
