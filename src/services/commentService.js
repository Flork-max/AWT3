const { Comment, Ticket } = require('../models');
const { conflict } = require('../utils/AppError');
const ticketService = require('./ticketService');
const cache = require('./cacheService');
const eventBus = require('./eventBus');
const realtime = require('../sockets/realtime');

const POPULATE_AUTHOR = { path: 'author', select: 'name email role' };

async function add(user, ticketId, { body }) {
  const ticket = await ticketService.findForUser(user, ticketId); // tenant scope + customer ownership
  if (ticket.status === 'closed') throw conflict('Cannot comment on a closed ticket', 'TICKET_CLOSED');

  const doc = await Comment.create({ ticketId, author: user.id, body });
  await Ticket.updateOne({ _id: ticketId }, { $inc: { commentCount: 1 } });
  await doc.populate(POPULATE_AUTHOR);
  const comment = doc.toJSON();
  const ticketDto = ticket.toJSON();
  ticketDto.commentCount += 1;

  await cache.invalidateTenant(user.tenantId);
  realtime.commentAdded(ticketDto, comment);
  eventBus.publish('comment.added', {
    tenantId: user.tenantId,
    ticketId: String(ticketId),
    payload: {
      commentId: comment.id,
      number: ticket.number,
      title: ticket.title,
      body: body.slice(0, 300),
      author: { id: user.id, name: user.name, role: user.role },
      customer: { id: ticketDto.createdBy.id, name: ticketDto.createdBy.name, email: ticketDto.createdBy.email },
    },
  });
  return comment;
}

async function list(user, ticketId, { page, limit }) {
  await ticketService.findForUser(user, ticketId, { populate: false });
  const filter = { ticketId };
  const [docs, total] = await Promise.all([
    Comment.find(filter).sort({ createdAt: 1 }).skip((page - 1) * limit).limit(limit).populate(POPULATE_AUTHOR),
    Comment.countDocuments(filter),
  ]);
  return { data: docs.map((d) => d.toJSON()), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

module.exports = { add, list };
