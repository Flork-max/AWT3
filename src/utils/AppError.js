class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const badRequest = (m, d) => new AppError(400, 'BAD_REQUEST', m, d);
const unauthorized = (m = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', m);
const forbidden = (m = 'You do not have permission to perform this action') => new AppError(403, 'FORBIDDEN', m);
const notFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found`);
const conflict = (m, code = 'CONFLICT') => new AppError(409, code, m);
const tooMany = (m, retryAfter) => Object.assign(new AppError(429, 'RATE_LIMITED', m), { retryAfter });

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict, tooMany };
