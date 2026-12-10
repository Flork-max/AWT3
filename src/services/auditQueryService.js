const { AuditLog } = require('../models');

async function list({ page, limit, type, ticketId }) {
  const filter = {};
  if (type) filter.type = type;
  if (ticketId) filter.ticketId = ticketId;
  const [docs, total] = await Promise.all([
    AuditLog.find(filter).sort({ occurredAt: -1 }).skip((page - 1) * limit).limit(limit),
    AuditLog.countDocuments(filter),
  ]);
  return { data: docs.map((d) => d.toJSON()), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

module.exports = { list };
