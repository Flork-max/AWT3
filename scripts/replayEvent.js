// Re-publishes an already-delivered event WITH THE SAME eventId, to prove idempotency:
// the notification-service must log "DUPLICATE event ignored" and send no second e-mail.
//   npm run replay-event                 -> latest ticket.status_changed event
//   npm run replay-event -- <eventId>    -> a specific event from the auditLogs collection
const mongoose = require('mongoose');
const env = require('../src/config/env');
const { AuditLog } = require('../src/models');
const { kafka, Partitioners, TOPIC_EVENTS } = require('../src/config/kafka');

(async () => {
  await mongoose.connect(env.MONGO_URI);
  const eventId = process.argv[2];
  const filter = eventId ? { eventId } : { type: 'ticket.status_changed' };
  const row = await AuditLog.findOne(filter).sort({ occurredAt: -1 }).setOptions({ skipTenant: true });
  if (!row) throw new Error('No matching event in auditLogs (is the audit-service running and has an event happened?)');

  const event = {
    eventId: row.eventId,
    type: row.type,
    tenantId: String(row.tenantId),
    ticketId: row.ticketId,
    occurredAt: row.occurredAt.toISOString(),
    payload: row.payload,
  };
  const producer = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
  await producer.connect();
  await producer.send({ topic: TOPIC_EVENTS, messages: [{ key: event.ticketId, value: JSON.stringify(event) }] });
  await producer.disconnect();
  console.log(`Re-sent event ${event.eventId} (${event.type}) to ${TOPIC_EVENTS}.`);
  console.log('Check the notification-service log: it must say "DUPLICATE event ignored".');
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
