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
  // `async () => await fn()` matters: Mongoose queries are lazy thenables. Awaiting them INSIDE
  // als.run makes the query execute with the tenant context (returning the bare query would not).
  als.run({ ...(als.getStore() || {}), tenantId: String(tenantId), ...extra }, async () => await fn());