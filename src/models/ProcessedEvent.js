const mongoose = require('mongoose');

// Idempotency ledger of the notification-service: one row per eventId already handled.
// System collection (written by the worker, which has no HTTP tenant context) so no tenant plugin,
// but it still carries tenantId.
const processedEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    consumer: { type: String, required: true },
    tenantId: { type: mongoose.Schema.Types.ObjectId, required: true },
    processedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 }, // keep 7 days
  },
  { collection: 'processedEvents' },
);

module.exports = mongoose.model('ProcessedEvent', processedEventSchema);
