const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { User, RefreshToken } = require('../models');
const { ROLES } = require('../constants');
const { notFound, conflict, forbidden } = require('../utils/AppError');

// Every query below is tenant-scoped automatically by the tenant plugin.

async function list({ page, limit, role }) {
  const filter = role ? { role } : {};
  const [docs, total] = await Promise.all([
    User.find(filter).sort({ createdAt: 1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  return { data: docs.map((d) => d.toJSON()), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function getById(id) {
  const user = await User.findById(id);
  if (!user) throw notFound('User');
  return user.toJSON();
}

async function create({ name, email, password, role }) {
  if (role === ROLES.ADMIN) throw forbidden('Admin accounts are provisioned by the trusted seed process');
  if (await User.exists({ email }).setOptions({ skipTenant: true })) throw conflict('Email is already registered', 'EMAIL_TAKEN');
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  const user = await User.create({ name, email, passwordHash, role });
  return user.toJSON();
}

async function assertNotLastAdmin(user) {
  if (user.role !== ROLES.ADMIN) return;
  const admins = await User.countDocuments({ role: ROLES.ADMIN, isActive: true });
  if (admins <= 1) throw conflict('The last active admin of a tenant cannot be demoted, deactivated or deleted', 'LAST_ADMIN');
}

async function update(id, input) {
  const user = await User.findById(id);
  if (!user) throw notFound('User');
  if (input.role === ROLES.ADMIN && user.role !== ROLES.ADMIN) {
    throw forbidden('Admin accounts are provisioned by the trusted seed process');
  }
  const losesAdmin =
    (input.role && input.role !== ROLES.ADMIN) || input.isActive === false;
  if (losesAdmin) await assertNotLastAdmin(user);

  const set = {};
  for (const k of ['name', 'role', 'isActive']) if (input[k] !== undefined) set[k] = input[k];
  if (input.password) set.passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  const updated = await User.findByIdAndUpdate(id, set, { returnDocument: 'after' });
  if (input.isActive === false || input.password) await RefreshToken.deleteMany({ userId: id });
  return updated.toJSON();
}

async function remove(id, actorId) {
  if (String(id) === String(actorId)) throw conflict('You cannot delete your own account', 'CANNOT_DELETE_SELF');
  const user = await User.findById(id);
  if (!user) throw notFound('User');
  await assertNotLastAdmin(user);
  await User.deleteOne({ _id: id });
  await RefreshToken.deleteMany({ userId: id });
}

module.exports = { list, getById, create, update, remove };
