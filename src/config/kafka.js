const { Kafka, logLevel, Partitioners } = require('kafkajs');
const env = require('./env');

const TOPIC_EVENTS = 'ticket.events';
const TOPIC_DLQ = 'ticket.events.dlq';
const GROUP_NOTIFICATION = 'notification-service';
const GROUP_AUDIT = 'audit-service';

const kafka = new Kafka({
  clientId: env.KAFKA_CLIENT_ID,
  brokers: env.KAFKA_BROKERS.split(','),
  logLevel: logLevel.NOTHING, // we log connection problems ourselves
  connectionTimeout: 2000,
  requestTimeout: 5000,
  retry: { initialRetryTime: 300, retries: 4 },
});

// Creates both topics (3 partitions each) if they do not exist yet.
async function ensureTopics() {
  const admin = kafka.admin();
  await admin.connect();
  try {
    await admin.createTopics({
      waitForLeaders: true,
      topics: [
        { topic: TOPIC_EVENTS, numPartitions: 3, replicationFactor: 1 },
        { topic: TOPIC_DLQ, numPartitions: 3, replicationFactor: 1 },
      ],
    });
  } finally {
    await admin.disconnect();
  }
}

module.exports = { kafka, Partitioners, ensureTopics, TOPIC_EVENTS, TOPIC_DLQ, GROUP_NOTIFICATION, GROUP_AUDIT };
