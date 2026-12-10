process.env.SERVICE_NAME = 'audit-service';
const logger = require('../src/logger');
const { connectDb, disconnectDb } = require('../src/config/db');
const { AuditLog } = require('../src/models');
const { TOPIC_EVENTS, GROUP_AUDIT } = require('../src/config/kafka');
const { withTenant } = require('../src/context');
const { kafka, waitForKafka, headerValue } = require('./common');

/**
 * audit-service (consumer group "audit-service")
 * Stores EVERY event in the auditLogs collection (tenantId stamped by the tenant plugin).
 * The unique index on eventId makes it idempotent as well: a re-delivered event is ignored.
 */
async function main() {
  await connectDb();
  await waitForKafka();

  const consumer = kafka.consumer({ groupId: GROUP_AUDIT });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPIC_EVENTS, fromBeginning: true });

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      let event;
      try {
        event = JSON.parse(message.value.toString());
      } catch {
        logger.error({ partition, offset: message.offset }, 'unparseable message skipped');
        return; // a poison pill must not block the partition
      }

      await withTenant(event.tenantId, async () => {
        try {
          await AuditLog.create({
            eventId: event.eventId,
            type: event.type,
            ticketId: event.ticketId,
            occurredAt: event.occurredAt,
            payload: event.payload,
            kafka: { topic, partition, offset: message.offset },
          });
          logger.info({ eventId: event.eventId, type: event.type, partition, offset: message.offset }, 'audit entry stored');
        } catch (err) {
          if (err.code === 11000) logger.info({ eventId: event.eventId }, 'duplicate event ignored (already audited)');
          else throw err; // DB problem: let kafkajs retry the message
        }
      }, { correlationId: headerValue(message, 'correlationId') });
    },
  });

  logger.info({ group: GROUP_AUDIT }, 'audit-service running');

  const shutdown = async () => {
    await consumer.disconnect().catch(() => {});
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.fatal({ err }, 'audit-service crashed');
  process.exit(1);
});
