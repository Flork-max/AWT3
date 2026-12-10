const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');

// Atomic per-tenant sequence (used for human-friendly ticket numbers).
const counterSchema = new mongoose.Schema({
  name: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

counterSchema.plugin(tenantPlugin);
counterSchema.index({ tenantId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Counter', counterSchema);
