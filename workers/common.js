// Shared helpers for the two consumer processes.
const { kafka, ensureTopics } = require('../src/config/kafka');
const logger = require('../src/logger');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Keeps trying until Kafka is reachable (the worker must survive a broker that is still starting).
async function waitForKafka() {
  for (;;) {
    try {
      await ensureTopics();
      return;
    } catch (err) {
      logger.warn({ err: err.message }, 'Kafka not reachable yet, retrying in 3s');
      await sleep(3000);
    }
  }
}

function headerValue(message, name) {
  const v = message.headers?.[name];
  return v ? v.toString() : undefined;
}

module.exports = { kafka, sleep, waitForKafka, headerValue };
