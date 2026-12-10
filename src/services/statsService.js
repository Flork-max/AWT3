const mongoose = require('mongoose');
const { Ticket } = require('../models');
const { STATUSES, ROLES } = require('../constants');
const cache = require('./cacheService');

async function compute(user) {
  const pipeline = [];
  if (user.role === ROLES.CUSTOMER) pipeline.push({ $match: { createdBy: new mongoose.Types.ObjectId(user.id) } });
  pipeline.push({ $group: { _id: '$status', count: { $sum: 1 } } });
  // The tenant plugin prepends { $match: { tenantId } } to this pipeline automatically.
  const rows = await Ticket.aggregate(pipeline);
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of rows) byStatus[r._id] = r.count;
  return { byStatus, total: Object.values(byStatus).reduce((a, b) => a + b, 0) };
}

// GET /stats: ticket counts per status, cached 60s per tenant (and per customer for customers).
async function get(user, { bypassCache = false } = {}) {
  if (bypassCache) return { ...(await compute(user)), cache: 'MISS' };
  const audience = user.role === ROLES.CUSTOMER ? `u:${user.id}` : 'staff';
  const key = `${cache.tenantPrefix(user.tenantId)}stats:${audience}`;
  const { value, cache: status } = await cache.readThrough(key, () => compute(user));
  return { ...value, cache: status };
}

module.exports = { get };
