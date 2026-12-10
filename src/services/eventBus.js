const { randomUUID } = require('node:crypto');
const { kafka, Partitioners, ensureTopics, TOPIC_EVENTS } = require('../config/kafka');
const { getContext } = require('../context');
const logger = require('../logger');
const withTimeout = require('../utils/withTimeout');

/**
 * Kafka producer for domain events (topic ticket.events, message key = ticketId).
 *
 * The API NEVER waits for Kafka: publish() only appends to an in-memory queue and returns.
 * A single drain loop sends events strictly in order. If Kafka is down the events stay queued
 * (bounded) and are flushed when the broker comes back; the HTTP request has long since succeeded.
 * Delivery is at-least-once -> consumers must be idempotent (they use eventId).
 */
const MAX_QUEUE = 5000;
const queue = [];
const state = { connected: false, connecting: false, draining: false };

const producer = kafka.producer({
  createPartitioner: Partitioners.DefaultPartitioner,
  idempotent: true,
  maxInFlightRequests: 1,
});
let admin = kafka.admin();

producer.on(producer.events.DISCONNECT, () => {
  state.connected = false;
});

async function ensureConnected() {
  if (state.connected || state.connecting) return;
  state.connecting = true;
  try {
    await withTimeout(ensureTopics(), 8000, 'kafka ensureTopics');
    await withTimeout(producer.connect(), 8000, 'kafka producer connect');
    await withTimeout(admin.connect(), 8000, 'kafka admin connect');
    state.connected = true;
    logger.info('Kafka producer connected');
    drain();
  } catch (err) {
    state.connected = false;
    logger.warn({ err: err.message, queued: queue.length }, 'Kafka unavailable (API keeps working, retrying)');
    await producer.disconnect().catch(() => {});
    await admin.disconnect().catch(() => {});
    admin = kafka.admin();
  } finally {
    state.connecting = false;
  }
}

async function drain() {
  if (state.draining) return;
  state.draining = true;
  try {
    while (queue.length && state.connected) {
      const { event, correlationId } = queue[0];
      try {
        await withTimeout(
          producer.send({
            topic: TOPIC_EVENTS,
            acks: -1,
            messages: [
              {
                key: event.ticketId, // same ticket -> same partition -> ordered
                value: JSON.stringify(event),
                headers: { correlationId: correlationId || '', eventType: event.type },
              },
            ],
          }),
          5000,
          'kafka send',
        );
        queue.shift();
        logger.info({ eventId: event.eventId, type: event.type, ticketId: event.ticketId }, 'event published');
      } catch (err) {
        state.connected = false; // the reconnect loop will recover and call drain() again
        logger.warn({ err: err.message, queued: queue.length }, 'event publish failed, kept in queue');
      }
    }
  } finally {
    state.draining = false;
  }
}

// Fire-and-forget. Returns the event so callers/tests can see the generated eventId.
function publish(type, { tenantId, ticketId, payload }) {
  const event = {
    eventId: randomUUID(),
    type,
    tenantId: String(tenantId),
    ticketId: String(ticketId),
    occurredAt: new Date().toISOString(),
    payload,
  };
  if (queue.length >= MAX_QUEUE) {
    const dropped = queue.shift();
    logger.error({ eventId: dropped.event.eventId }, 'event queue full, oldest event dropped');
  }
  queue.push({ event, correlationId: getContext()?.correlationId });
  drain();
  return event;
}

function start() {
  ensureConnected();
  setInterval(ensureConnected, 5000).unref();
}

// Used by /health/ready.
async function health() {
  if (!state.connected) return { status: 'down', queued: queue.length };
  try {
    await withTimeout(admin.describeCluster(), 1500, 'kafka health');
    return { status: 'up', queued: queue.length };
  } catch (err) {
    state.connected = false;
    return { status: 'down', queued: queue.length, error: err.message };
  }
}

async function stop() {
  await producer.disconnect().catch(() => {});
  await admin.disconnect().catch(() => {});
}

module.exports = { start, stop, publish, health };
