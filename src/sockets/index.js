const { Server } = require('socket.io');
const env = require('../config/env');
const logger = require('../logger');
const { User } = require('../models');
const { verifyAccessToken } = require('../middleware/auth');
const { withTenant } = require('../context');
const { ROLES } = require('../constants');
const ticketService = require('../services/ticketService');
const commentService = require('../services/commentService');
const statsService = require('../services/statsService');
const realtime = require('./realtime');
const { rooms } = realtime;
const { randomUUID } = require('node:crypto');

const isStaff = (u) => u.role === ROLES.ADMIN || u.role === ROLES.AGENT;
const isObjectId = (s) => typeof s === 'string' && /^[a-f\d]{24}$/i.test(s);

// Online agents of a tenant (unique users that have at least one socket in the staff room).
async function presenceOf(io, tenantId) {
  const sockets = await io.in(rooms.staff(tenantId)).fetchSockets();
  const map = new Map();
  for (const s of sockets) {
    const u = s.data.user;
    if (u.role === ROLES.AGENT && !map.has(u.id)) map.set(u.id, { id: u.id, name: u.name, email: u.email });
  }
  return [...map.values()];
}

async function broadcastPresence(io, tenantId) {
  io.to(rooms.staff(tenantId)).emit('presence:update', { agents: await presenceOf(io, tenantId) });
}

function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') },
    pingInterval: 10000,
    pingTimeout: 5000,
  });
  realtime.setIo(io);

  // ---- 1. Authenticate EVERY connection in the handshake; invalid token => connection refused ----
  io.use(async (socket, next) => {
    try {
      const header = socket.handshake.headers.authorization || '';
      const token = socket.handshake.auth?.token || (header.startsWith('Bearer ') ? header.slice(7) : null);
      if (!token) return next(new Error('AUTH_REQUIRED'));
      const payload = verifyAccessToken(token);
      // async + await INSIDE withTenant: a Mongoose query is lazy, so it must run while the tenant context is active
      const user = await withTenant(payload.tid, async () => await User.findById(payload.sub).select('name email role isActive adminProvisioned'));
      if (!user || !user.isActive || (user.role === ROLES.ADMIN && !user.adminProvisioned)) return next(new Error('AUTH_INVALID'));
      socket.data.user = {
        id: String(user._id),
        tenantId: String(payload.tid), // from the verified token, never from the client
        role: user.role,
        name: user.name,
        email: user.email,
        exp: payload.exp,
      };
      next();
    } catch (err) {
      next(new Error(err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'AUTH_INVALID'));
    }
  });

  io.on('connection', async (socket) => {
    const u = socket.data.user;
    const log = logger.child({ socketId: socket.id, tenantId: u.tenantId, userId: u.id, role: u.role });
    log.info('socket connected');

    socket.join(rooms.tenant(u.tenantId));
    socket.join(rooms.user(u.id));
    if (isStaff(u)) socket.join(rooms.staff(u.tenantId));

    // Access token lifetime also limits the socket lifetime; the client reconnects with a fresh token.
    const expiryTimer = setTimeout(() => {
      socket.emit('auth:expired');
      socket.disconnect(true);
    }, Math.max(0, u.exp * 1000 - Date.now()));

    // Wraps every handler: runs inside the tenant context, always answers via the ack callback.
    const on = (event, fn) =>
      socket.on(event, (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        withTenant(u.tenantId, async () => {
          try {
            reply({ ok: true, ...(await fn(payload || {})) });
          } catch (err) {
            reply({ ok: false, error: { code: err.code || 'ERROR', message: err.message } });
          }
        }, { userId: u.id, correlationId: randomUUID() });
      });

    // ---- 2. Open / leave a ticket: joins room ticket:<id> only if the user may see that ticket ----
    on('ticket:join', async ({ ticketId }) => {
      if (!isObjectId(ticketId)) throw Object.assign(new Error('ticketId is invalid'), { code: 'VALIDATION_ERROR' });
      const ticket = await ticketService.get(u, ticketId); // tenant scope + customer ownership => 404
      const comments = (await commentService.list(u, ticketId, { page: 1, limit: 100 })).data;
      socket.join(rooms.ticket(ticketId));
      return { ticket, comments };
    });

    on('ticket:leave', async ({ ticketId }) => {
      socket.leave(rooms.ticket(ticketId));
      return {};
    });

    // ---- 3. Typing indicator: only between sockets that are inside the same ticket room ----
    on('ticket:typing', async ({ ticketId, isTyping = true }) => {
      if (!socket.rooms.has(rooms.ticket(ticketId))) {
        throw Object.assign(new Error('Open the ticket first (ticket:join)'), { code: 'NOT_IN_ROOM' });
      }
      socket.to(rooms.ticket(ticketId)).emit('ticket:typing', {
        ticketId,
        isTyping: Boolean(isTyping),
        user: { id: u.id, name: u.name, role: u.role },
      });
      return {};
    });

    // ---- 4. Resume after a network drop / server restart: rejoin rooms + fresh snapshot via ack ----
    // The client calls this on every 'connect' with the ticket ids it had open.
    on('session:resume', async ({ ticketIds = [] }) => {
      const open = [];
      for (const id of [].concat(ticketIds).filter(isObjectId).slice(0, 20)) {
        try {
          const ticket = await ticketService.get(u, id);
          const comments = (await commentService.list(u, id, { page: 1, limit: 100 })).data;
          socket.join(rooms.ticket(id));
          open.push({ ticket, comments });
        } catch {
          /* ticket gone or no longer allowed: skip it */
        }
      }
      return {
        serverTime: new Date().toISOString(),
        user: { id: u.id, name: u.name, role: u.role, tenantId: u.tenantId },
        rooms: [...socket.rooms],
        tickets: await ticketService.snapshot(u),
        stats: (await statsService.get(u, { bypassCache: true })).byStatus,
        openTickets: open,
        ...(isStaff(u) ? { agentsOnline: await presenceOf(io, u.tenantId) } : {}),
      };
    });

    if (isStaff(u)) broadcastPresence(io, u.tenantId).catch((e) => log.warn({ err: e.message }, 'presence broadcast failed'));

    on('presence:get', async () => ({ agents: isStaff(u) ? await presenceOf(io, u.tenantId) : [] }));

    socket.on('disconnect', async (reason) => {
      clearTimeout(expiryTimer);
      log.info({ reason }, 'socket disconnected');
      if (isStaff(u)) await broadcastPresence(io, u.tenantId);
    });
  });

  return io;
}

module.exports = { initSockets };
