// One AsyncLocalStorage carries per-request context (correlationId, tenantId, userId).
// The tenant Mongoose plugin reads tenantId from here, so it can never be forgotten.
const { AsyncLocalStorage } = require('node:async_hooks');

const als = new AsyncLocalStorage();

const getContext = () => als.getStore();
const getTenantId = () => als.getStore()?.tenantId;
const runWithContext = (ctx, fn) => als.run({ ...ctx }, fn);

module.exports = { als, getContext, getTenantId, runWithContext };

// Run fn with a tenant in context while keeping the current correlationId.
// Used by sockets and workers, which have no HTTP request to take the tenant from.
module.exports.withTenant = (tenantId, fn, extra = {}) =>
  als.run({ ...(als.getStore() || {}), tenantId: String(tenantId), ...extra }, fn);
