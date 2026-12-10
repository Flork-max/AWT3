process.env.SERVICE_NAME = 'notification-service';
const fs = require('node:fs');
const path = require('node:path');
const env = require('../src/config/env');
const logger = require('../src/logger');
const { connectDb, disconnectDb } = require('../src/config/db');
const { ProcessedEvent } = require('../src/models');
const { TOPIC_EVENTS, TOPIC_DLQ, GROUP_NOTIFICATION, Partitioners } = require('../src/config/kafka');
const { withTenant } = require('../src/context');
const { kafka, sleep, waitForKafka, headerValue } = require('./common');

/**
 * notification-service (consumer group "notification-service")
 *  - "sends" an e-mail to the customer (a log line is enough for this assignment)
 *  - IDEMPOTENT: eventId is stored in Mongo (unique index); an event delivered twice sends ONE e-mail
 *  - on failure: retry NOTIFY_MAX_ATTEMPTS (3) times with exponential back-off, then publish the event
 *    to the dead-letter topic ticket.events.dlq and move on (the partition is never blocked)
 *  - failure switch: FAIL_NOTIFY=true in .env (restart) OR create an empty file named .fail-notify
 *    in the project root (live toggle, no restart); delete the file to switch it off again
 */
const FAIL_FILE = path.join(__dirname, '..', '.fail-notify');
const shouldFail = () => env.FAIL_NOTIFY || fs.existsSync(FAIL_FILE);

const SUBJECTS = {
  'ticket.created': (e) => `[#${e.payload.number}] We received your ticket: ${e.payload.title}`,
  'ticket.status_changed': (e) => `[#${e.payload.number}] Status changed: ${e.payload.from} -> ${e.payload.to}`,
  'comment.added': (e) => `[#${e.payload.number}] New reply from ${e.payload.author.name}`,
};

async function sendEmail(event) {
  if (shouldFail()) throw new Error('Simulated e-mail provider failure (FAIL_NOTIFY is on)');
  const to = event.payload.customer;
  logger.info(
    { eventId: event.eventId, type: event.type, ticketId: event.ticketId, to: to.email, subject: SUBJECTS[event.type](event) },
    `EMAIL SENT to ${to.email}`,
  );
}

async function sendWithRetry(event) {
  let lastError;
  for (let attempt = 1; attempt <= env.NOTIFY_MAX_ATTEMPTS; attempt++) {
    try {
      await sendEmail(event);
      return { ok: true, attempts: attempt };
    } catch (err) {
      lastError = err;
      logger.warn({ eventId: event.eventId, attempt, max: env.NOTIFY_MAX_ATTEMPTS, err: err.message }, 'notification attempt failed');
      if (attempt < env.NOTIFY_MAX_ATTEMPTS) await sleep(env.NOTIFY_BACKOFF_MS * 2 ** (attempt - 1)); // 500ms, 1s, ...
    }
  }
  return { ok: false, attempts: env.NOTIFY_MAX_ATTEMPTS, error: lastError.message };
}

async function main() {
  await connectDb();
  await waitForKafka();

  const producer = kafka.producer({ createPartitioner: Partitioners.DefaultPartitioner });
  const consumer = kafka.consumer({ groupId: GROUP_NOTIFICATION });
  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: TOPIC_EVENTS, fromBeginning: true });

  async function toDlq(raw, event, failure, message) {
    await producer.send({
      topic: TOPIC_DLQ,
      messages: [
        {
          key: message.key,
          value: JSON.stringify({
            failedAt: new Date().toISOString(),
            consumerGroup: GROUP_NOTIFICATION,
            attempts: failure.attempts,
            error: failure.error,
            event: event || null,
            rawValue: event ? undefined : raw,
          }),
          headers: { originalTopic: TOPIC_EVENTS, error: String(failure.error).slice(0, 200) },
        },
      ],
    });
  }

  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      const raw = message.value.toString();
      let event;
      try {
        event = JSON.parse(raw);
      } catch {
        logger.error({ partition, offset: message.offset }, 'unparseable message -> DLQ');
        return toDlq(raw, null, { attempts: 0, error: 'invalid JSON' }, message);
      }

      await withTenant(event.tenantId, async () => {
        const log = { eventId: event.eventId, type: event.type, ticketId: event.ticketId, partition, offset: message.offset };

        if (!SUBJECTS[event.type]) return logger.debug(log, 'event type ignored');
        // A customer does not need an e-mail about his own comment.
        if (event.type === 'comment.added' && event.payload.author.id === event.payload.customer.id) {
          return logger.info(log, 'own comment, no notification needed');
        }

        // ---- idempotency: have we already handled this eventId? ----
        if (await ProcessedEvent.exists({ eventId: event.eventId })) {
          return logger.info(log, 'DUPLICATE event ignored (eventId already processed) - no second e-mail');
        }

        const result = await sendWithRetry(event);
        if (result.ok) {
          try {
            await ProcessedEvent.create({ eventId: event.eventId, consumer: GROUP_NOTIFICATION, tenantId: event.tenantId });
          } catch (err) {
            if (err.code !== 11000) throw err; // a parallel duplicate already recorded it: fine
          }
        } else {
          logger.error({ ...log, attempts: result.attempts, err: result.error }, `giving up after ${result.attempts} attempts -> publishing to ${TOPIC_DLQ}`);
          await toDlq(raw, event, result, message);
        }
      }, { correlationId: headerValue(message, 'correlationId') });
    },
  });

  logger.info({ group: GROUP_NOTIFICATION, failNotify: shouldFail() }, 'notification-service running');

  const shutdown = async () => {
    await consumer.disconnect().catch(() => {});
    await producer.disconnect().catch(() => {});
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.fatal({ err }, 'notification-service crashed');
  process.exit(1);
});
