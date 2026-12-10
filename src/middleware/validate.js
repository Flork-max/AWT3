const { AppError } = require('../utils/AppError');

// validate({ body, query, params }) with zod schemas. Results go to req.valid (Express 5's req.query
// is read-only, so we never overwrite it). Unknown body keys (e.g. a forged tenantId) are stripped.
module.exports = (schemas) => (req, res, next) => {
  const valid = {};
  const issues = [];
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (result.success) valid[part] = result.data;
    else {
      for (const i of result.error.issues) {
        issues.push({ in: part, field: i.path.join('.') || '(root)', message: i.message });
      }
    }
  }
  if (issues.length) throw new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', issues);
  req.valid = valid;
  next();
};
