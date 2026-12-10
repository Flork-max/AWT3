/**
 * Central multi-tenancy enforcement (Mongoose plugin).
 *
 *  - Adds a required, immutable `tenantId` to every schema it is applied to.
 *  - On every query (find, update, delete, count, ...) it injects { tenantId } taken from the
 *    request context (set from the VERIFIED JWT, never from the body). A client-supplied tenantId
 *    in a filter is overwritten.
 *  - On create it stamps tenantId; writing a doc for a different tenant is refused.
 *  - On aggregate it prepends a $match stage on tenantId.
 *  - If there is no tenant in the context the query THROWS, so forgetting is impossible.
 *    The only escape hatch is an explicit `.setOptions({ skipTenant: true })`, used solely by the
 *    login / refresh-token / worker code paths that run before a tenant is known.
 */
const mongoose = require('mongoose');
const { getTenantId } = require('../../context');

const QUERY_OPS = [
  'countDocuments', 'distinct', 'find', 'findOne',
  'findOneAndDelete', 'findOneAndReplace', 'findOneAndUpdate',
  'replaceOne', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany',
];

function requireTenant(op, modelName) {
  const tenantId = getTenantId();
  if (!tenantId) {
    throw new Error(
      `Tenant context missing: ${modelName}.${op}() was called without a tenant. ` +
        'Run inside an authenticated request or use .setOptions({ skipTenant: true }) deliberately.',
    );
  }
  return tenantId;
}

module.exports = function tenantPlugin(schema) {
  schema.add({
    tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, immutable: true },
  });

  for (const op of QUERY_OPS) {
    schema.pre(op, { query: true, document: false }, function () {
      if (this.getOptions().skipTenant) return;
      const tenantId = requireTenant(op, this.model.modelName);
      this.setQuery({ ...this.getQuery(), tenantId });
    });
  }

  schema.pre('aggregate', function () {
    const tenantId = requireTenant('aggregate', this.model().modelName);
    this.pipeline().unshift({ $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } });
  });

  // 'validate' runs before the built-in required check, so the stamp happens in time.
  schema.pre('validate', function () {
    if (!this.isNew) return;
    const ctxTenant = getTenantId();
    if (!this.tenantId) {
      if (!ctxTenant) {
        throw new Error(`Tenant context missing: cannot create ${this.constructor.modelName} without tenantId`);
      }
      this.tenantId = ctxTenant;
    } else if (ctxTenant && String(this.tenantId) !== String(ctxTenant)) {
      throw new Error('Cross-tenant write blocked');
    }
  });
};
