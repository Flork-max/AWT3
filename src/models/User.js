const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');
const { ROLES } = require('../constants');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true },
    adminProvisioned: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

userSchema.plugin(tenantPlugin);
// Email is globally unique so login only needs email + password.
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ tenantId: 1, role: 1 });
// A tenant can have at most one admin; admin creation remains seed-only.
userSchema.index(
  { tenantId: 1 },
  { unique: true, partialFilterExpression: { role: ROLES.ADMIN }, name: 'tenant_single_admin' },
);

userSchema.set('toJSON', {
  transform(doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    delete ret.passwordHash;
    delete ret.adminProvisioned;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
