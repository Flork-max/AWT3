const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const { getContext } = require('../context');
const { unauthorized, forbidden } = require('../utils/AppError');

const JWT_OPTIONS = { algorithms: ['HS256'], issuer: 'deskflow' };

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, JWT_OPTIONS);
}

// Verifies the access token and puts the tenant from the TOKEN into the async context.
// From here on, every Mongoose query is automatically scoped to this tenant.
async function authenticate(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized('Missing Bearer access token');

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    throw unauthorized(err.name === 'TokenExpiredError' ? 'Access token expired' : 'Invalid access token');
  }

  const ctx = getContext();
  ctx.tenantId = String(payload.tid);
  ctx.userId = String(payload.sub);

  // Re-check the user (tenant-scoped automatically): deactivated users and role changes apply at once.
  const user = await User.findById(payload.sub).select('name email role isActive adminProvisioned');
  if (!user || !user.isActive) throw unauthorized('User no longer exists or is deactivated');
  if (user.role === 'admin' && !user.adminProvisioned) {
    throw unauthorized('This admin account was not provisioned by the trusted seed process');
  }

  req.user = { id: String(user._id), tenantId: ctx.tenantId, role: user.role, name: user.name, email: user.email };
  next();
}

// RBAC guard: allow only the listed roles.
const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    throw forbidden(`Role '${req.user.role}' is not allowed to perform this action`);
  }
  next();
};

module.exports = { authenticate, requireRole, verifyAccessToken, JWT_OPTIONS };
