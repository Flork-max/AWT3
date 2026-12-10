const mongoose = require('mongoose');
const { Ticket, Comment, Counter, User } = require('../models');
const { ROLES, TRANSITIONS } = require('../constants');
const { AppError, notFound, forbidden, conflict } = require('../utils/AppError');
const cache = require('./cacheService');
const eventBus = require('./eventBus');
const realtime = require('../sockets/realtime');

const POPULATE = [
  { path: 'createdBy', select: 'name email role' },
  { path: 'assignee', select: 'name email role' },
];
const isStaff = (user) => user.role === ROLES.ADMIN || user.role === ROLES.AGENT;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Sequential, per-tenant ticket number (unique index {tenantId, number} is the safety net).
async function nextNumber() {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const counter = await Counter.findOneAndUpdate(
        { name: 'ticket' },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      );
      return counter.seq;
    } catch (err) {
      if (err.code !== 11000 || attempt === 2) throw err; // two first-ever concurrent upserts: retry
    }
  }
}

// Tenant scoping is automatic. Customers additionally need OWNERSHIP: someone else's ticket -> 404.
async function findForUser(user, id, { populate = true } = {}) {
  const filter = { _id: id };
  if (user.role === ROLES.CUSTOMER) filter.createdBy = user.id;
  let q = Ticket.findOne(filter);
  if (populate) q = q.populate(POPULATE);
  const ticket = await q;
  if (!ticket) throw notFound('Ticket');
  return ticket;
}

const customerInfo = (ticket) => ({
  id: String(ticket.createdBy.id ?? ticket.createdBy._id ?? ticket.createdBy),
  name: ticket.createdBy.name,
  email: ticket.createdBy.email,
});

async function assertAssignable(assigneeId) {
  const u = await User.findById(assigneeId).select('role isActive');
  if (!u || !u.isActive || u.role === ROLES.CUSTOMER) {
    throw new AppError(400, 'INVALID_ASSIGNEE', 'Assignee must be an active agent or admin of your company');
  }
}

async function create(user, input) {
  if (input.assignee) {
    if (!isStaff(user)) throw forbidden('Customers cannot assign tickets');
    await assertAssignable(input.assignee);
  }
  const number = await nextNumber();
  const doc = await Ticket.create({
    title: input.title,
    description: input.description,
    priority: input.priority,
    assignee: input.assignee || null,
    number,
    createdBy: user.id, // tenantId is stamped by the plugin from the token
  });
  await doc.populate(POPULATE);
  const ticket = doc.toJSON();

  await cache.invalidateTenant(user.tenantId);
  realtime.ticketCreated(ticket);
  eventBus.publish('ticket.created', {
    tenantId: user.tenantId,
    ticketId: ticket.id,
    payload: {
      number: ticket.number,
      title: ticket.title,
      priority: ticket.priority,
      status: ticket.status,
      customer: customerInfo(doc),
    },
  });
  return ticket;
}

function buildFilter(user, q) {
  const filter = {};
  if (user.role === ROLES.CUSTOMER) filter.createdBy = user.id; // ownership
  if (q.status) filter.status = q.status;
  if (q.priority) filter.priority = q.priority;
  if (q.assignee === 'unassigned') filter.assignee = null;
  else if (q.assignee === 'me') filter.assignee = user.id;
  else if (q.assignee) filter.assignee = q.assignee;
  if (q.q) filter.title = { $regex: escapeRegex(q.q), $options: 'i' };
  return filter;
}

function sortSpec(sort) {
  const dir = sort.startsWith('-') ? -1 : 1;
  return { [sort.replace('-', '')]: dir };
}

async function queryTickets(user, q) {
  const filter = buildFilter(user, q);
  const [docs, total] = await Promise.all([
    Ticket.find(filter).sort(sortSpec(q.sort)).skip((q.page - 1) * q.limit).limit(q.limit).populate(POPULATE),
    Ticket.countDocuments(filter),
  ]);
  return { data: docs.map((d) => d.toJSON()), meta: { page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) } };
}

// GET /tickets: cached 60s. Key = tenant + audience (customer id or "staff") + normalised query.
async function list(user, query, { bypassCache = false } = {}) {
  const q = { ...query, assignee: query.assignee === 'me' ? user.id : query.assignee };
  if (bypassCache) return { ...(await queryTickets(user, q)), cache: 'MISS' };
  const audience = user.role === ROLES.CUSTOMER ? `u:${user.id}` : 'staff';
  const normalised = JSON.stringify(Object.fromEntries(Object.entries(q).sort(([a], [b]) => a.localeCompare(b))));
  const key = `${cache.tenantPrefix(user.tenantId)}tickets:${audience}:${normalised}`;
  const { value, cache: status } = await cache.readThrough(key, () => queryTickets(user, q));
  return { ...value, cache: status };
}

async function get(user, id) {
  return (await findForUser(user, id)).toJSON();
}

async function update(user, id, input) {
  const ticket = await findForUser(user, id, { populate: false });
  const set = {};
  const changes = {};

  if (user.role === ROLES.CUSTOMER) {
    if (input.status !== undefined || input.assignee !== undefined || input.priority !== undefined) {
      throw forbidden('Customers may only edit the title and description of their own tickets');
    }
    if (ticket.status !== 'open') throw conflict('Customers can only edit a ticket while it is open', 'TICKET_LOCKED');
  }
  if (ticket.status === 'closed') throw conflict('A closed ticket cannot be modified', 'TICKET_CLOSED');

  for (const k of ['title', 'description', 'priority']) {
    if (input[k] !== undefined && input[k] !== ticket[k]) {
      set[k] = input[k];
      changes[k] = { from: ticket[k], to: input[k] };
    }
  }
  if (input.assignee !== undefined && String(input.assignee ?? '') !== String(ticket.assignee ?? '')) {
    if (input.assignee) await assertAssignable(input.assignee);
    set.assignee = input.assignee;
    changes.assignee = { from: ticket.assignee ? String(ticket.assignee) : null, to: input.assignee };
  }
  if (input.status !== undefined) {
    if (!TRANSITIONS[ticket.status].includes(input.status)) {
      throw conflict(
        `Invalid status transition ${ticket.status} -> ${input.status}. Allowed: ${TRANSITIONS[ticket.status].join(', ') || 'none'}`,
        'INVALID_STATUS_TRANSITION',
      );
    }
    set.status = input.status;
    changes.status = { from: ticket.status, to: input.status };
  }
  if (!Object.keys(set).length) return (await findForUser(user, id)).toJSON();

  // The status in the filter makes concurrent transitions safe (compare-and-set).
  const updated = await Ticket.findOneAndUpdate({ _id: id, status: ticket.status }, { $set: set }, { returnDocument: 'after' })
    .populate(POPULATE);
  if (!updated) throw conflict('Ticket was modified concurrently, please retry', 'CONCURRENT_MODIFICATION');
  const dto = updated.toJSON();

  await cache.invalidateTenant(user.tenantId);
  realtime.ticketUpdated(dto, changes);
  if (changes.status) {
    eventBus.publish('ticket.status_changed', {
      tenantId: user.tenantId,
      ticketId: dto.id,
      payload: {
        number: dto.number,
        title: dto.title,
        from: changes.status.from,
        to: changes.status.to,
        changedBy: { id: user.id, name: user.name, role: user.role },
        customer: customerInfo(updated),
      },
    });
  }
  return dto;
}

async function remove(user, id) {
  const ticket = await Ticket.findOneAndDelete({ _id: id }).populate(POPULATE);
  if (!ticket) throw notFound('Ticket');
  await Comment.deleteMany({ ticketId: id });
  await cache.invalidateTenant(user.tenantId);
  realtime.ticketDeleted(ticket.toJSON());
}

// Snapshot used by the socket "session:resume" acknowledgement.
async function snapshot(user, limit = 50) {
  const q = { page: 1, limit, sort: '-updatedAt' };
  return (await queryTickets(user, q)).data;
}

module.exports = { create, list, get, update, remove, findForUser, snapshot, POPULATE, isStaff };
