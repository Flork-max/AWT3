// Tiny emitter layer between the services and Socket.IO (no service imports -> no circular deps).
// Room design:
//   tenant:<id>        every socket of the tenant (membership / presence base)
//   tenant:<id>:staff  admins + agents of the tenant (they see all ticket events of the tenant)
//   user:<id>          every socket of one user (a customer gets events about his OWN tickets here)
//   ticket:<id>        sockets that opened a ticket (authorised on join); typing indicator lives here
let io = null;

const rooms = {
  tenant: (id) => `tenant:${id}`,
  staff: (id) => `tenant:${id}:staff`,
  user: (id) => `user:${id}`,
  ticket: (id) => `ticket:${id}`,
};

const idOf = (x) => String(x?.id ?? x?._id ?? x);

function setIo(instance) {
  io = instance;
}

// Delivers to: staff of the ticket's tenant + the customer who owns it + sockets viewing the ticket.
// Socket.IO delivers once per socket even if it is in several of these rooms.
function emitForTicket(event, ticket, data) {
  if (!io) return;
  const tenantId = String(ticket.tenantId);
  io.to(rooms.staff(tenantId))
    .to(rooms.user(idOf(ticket.createdBy)))
    .to(rooms.ticket(idOf(ticket)))
    .emit(event, data);
}

const ticketCreated = (ticket) => emitForTicket('ticket:created', ticket, { ticket });
const ticketUpdated = (ticket, changes) => emitForTicket('ticket:updated', ticket, { ticket, changes });
const ticketDeleted = (ticket) => emitForTicket('ticket:deleted', ticket, { ticketId: idOf(ticket) });
const commentAdded = (ticket, comment) =>
  emitForTicket('comment:added', ticket, { ticketId: idOf(ticket), comment });

module.exports = { rooms, setIo, ticketCreated, ticketUpdated, ticketDeleted, commentAdded, idOf };
