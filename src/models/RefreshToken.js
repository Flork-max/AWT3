const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');

// Only a SHA-256 hash of the opaque refresh token is stored. `familyId` groups all tokens
// issued from one login so that reuse of a rotated token revokes the whole chain.
const refreshTokenSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    familyId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedByHash: { type: String, default: null },
  },
  { timestamps: true },
);

refreshTokenSchema.plugin(tenantPlugin);
refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ familyId: 1 });
refreshTokenSchema.index({ tenantId: 1, userId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Mongo TTL cleanup

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
