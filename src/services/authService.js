const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const logger = require('../logger');
const { Tenant, User, RefreshToken } = require('../models');
const { withTenant } = require('../context');
const { ROLES } = require('../constants');
const { unauthorized, conflict } = require('../utils/AppError');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const newRefreshToken = () => crypto.randomBytes(48).toString('base64url');
// Used to keep login timing similar when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', env.BCRYPT_ROUNDS);

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'tenant';

function signAccessToken(user) {
  return jwt.sign({ tid: String(user.tenantId), role: user.role }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    issuer: 'deskflow',
    subject: String(user._id),
    expiresIn: env.JWT_ACCESS_TTL,
  });
}

async function issueTokens(user, familyId = crypto.randomUUID()) {
  const refreshToken = newRefreshToken();
  await RefreshToken.create({
    tenantId: user.tenantId,
    userId: user._id,
    tokenHash: sha256(refreshToken),
    familyId,
    expiresAt: new Date(Date.now() + env.REFRESH_TTL_DAYS * 86400 * 1000),
  });
  return { accessToken: signAccessToken(user), refreshToken, tokenType: 'Bearer', expiresIn: env.JWT_ACCESS_TTL };
}

// Public company registration creates a tenant and its first customer.
// Admin accounts are provisioned only by the trusted seed/setup process.
async function registerTenant({ companyName, name, email, password }) {
  const baseSlug = slugify(companyName);
  if (await Tenant.exists({ slug: baseSlug })) throw conflict(`A company with slug '${baseSlug}' already exists`, 'TENANT_EXISTS');
  if (await User.exists({ email }).setOptions({ skipTenant: true })) throw conflict('Email is already registered', 'EMAIL_TAKEN');

  const tenant = await Tenant.create({ name: companyName, slug: baseSlug });
  try {
    const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
    // tenantId comes from the tenant we just created, set in the context for the plugin.
    const customer = await withTenant(tenant.id, () =>
      User.create({ name, email, passwordHash, role: ROLES.CUSTOMER }),
    );
    const tokens = await issueTokens(customer);
    logger.info({ tenantId: tenant.id, slug: tenant.slug }, 'tenant registered');
    return { tenant: tenant.toJSON(), user: customer.toJSON(), ...tokens };
  } catch (err) {
    await Tenant.deleteOne({ _id: tenant._id });
    throw err;
  }
}

async function login({ email, password, role }) {
  const user = await User.findOne({ email }).select('+passwordHash').setOptions({ skipTenant: true });
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok || !user.isActive || (role && user.role !== role) || (user.role === ROLES.ADMIN && !user.adminProvisioned)) {
    throw unauthorized('Invalid email, password, or account type');
  }
  const tokens = await issueTokens(user);
  const { passwordHash, ...safe } = user.toJSON();
  return { user: safe, ...tokens };
}

// Rotating refresh token: each refresh revokes the used token and issues a new one in the same family.
// Presenting an already-used token = theft signal -> the whole family is revoked.
async function refresh({ refreshToken }) {
  const oldHash = sha256(refreshToken);
  const stored = await RefreshToken.findOne({ tokenHash: oldHash }).setOptions({ skipTenant: true });
  if (!stored) throw unauthorized('Invalid refresh token');

  if (stored.revokedAt) {
    await RefreshToken.updateMany({ familyId: stored.familyId, revokedAt: null }, { revokedAt: new Date() })
      .setOptions({ skipTenant: true });
    logger.warn({ userId: String(stored.userId), tenantId: String(stored.tenantId) }, 'refresh token reuse detected, family revoked');
    throw unauthorized('Refresh token was already used; please log in again');
  }
  if (stored.expiresAt < new Date()) throw unauthorized('Refresh token expired');

  const user = await User.findById(stored.userId).setOptions({ skipTenant: true });
  if (!user || !user.isActive) throw unauthorized('User no longer exists or is deactivated');
  if (user.role === ROLES.ADMIN && !user.adminProvisioned) {
    throw unauthorized('This admin account was not provisioned by the trusted seed process');
  }

  // Atomic: only one concurrent request can revoke this token.
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: stored._id, revokedAt: null },
    { revokedAt: new Date() },
    { returnDocument: 'after' },
  ).setOptions({ skipTenant: true });
  if (!claimed) throw unauthorized('Refresh token was already used; please log in again');

  const tokens = await issueTokens(user, stored.familyId);
  await RefreshToken.updateOne({ _id: stored._id }, { replacedByHash: sha256(tokens.refreshToken) })
    .setOptions({ skipTenant: true });
  return tokens;
}

// Logout invalidates the refresh token (and every token of the same login family).
async function logout({ refreshToken }) {
  const stored = await RefreshToken.findOne({ tokenHash: sha256(refreshToken) }).setOptions({ skipTenant: true });
  if (stored) {
    await RefreshToken.updateMany({ familyId: stored.familyId, revokedAt: null }, { revokedAt: new Date() })
      .setOptions({ skipTenant: true });
  }
}

module.exports = { registerTenant, login, refresh, logout, issueTokens, signAccessToken };
