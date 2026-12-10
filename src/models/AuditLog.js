const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');

// One document per domain event, written by the audit-service consumer.
const auditLogSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true },
    type: { type: String, required: true },
    ticketId: { type: String, required: true },
    occurredAt: { type: Date, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    kafka: { topic: String, partition: Number, offset: String },
  },
  { timestamps: { createdAt: 'receivedAt', updatedAt: false } },
);

auditLogSchema.plugin(tenantPlugin);
auditLogSchema.index({ eventId: 1 }, { unique: true }); // makes the audit consumer idempotent too
auditLogSchema.index({ tenantId: 1, occurredAt: -1 });
auditLogSchema.index({ tenantId: 1, ticketId: 1, occurredAt: 1 });

auditLogSchema.set('toJSON', {
  transform(doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('AuditLog', auditLogSchema, 'auditLogs');
