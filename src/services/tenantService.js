const { Tenant } = require('../models');
const { notFound } = require('../utils/AppError');

// The tenant id ALWAYS comes from the verified token; asking for any other id answers 404.
async function getById(tenantId, requestedId) {
  if (requestedId && String(requestedId) !== String(tenantId)) throw notFound('Tenant');
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw notFound('Tenant');
  return tenant.toJSON();
}

async function update(tenantId, { name }) {
  const tenant = await Tenant.findByIdAndUpdate(tenantId, { name }, { returnDocument: 'after' });
  if (!tenant) throw notFound('Tenant');
  return tenant.toJSON();
}

module.exports = { getById, update };
