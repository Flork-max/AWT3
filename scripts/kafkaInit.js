// Creates ticket.events and ticket.events.dlq (3 partitions each) and prints their layout.
const { kafka, ensureTopics, TOPIC_EVENTS, TOPIC_DLQ } = require('../src/config/kafka');

(async () => {
  await ensureTopics();
  const admin = kafka.admin();
  await admin.connect();
  const meta = await admin.fetchTopicMetadata({ topics: [TOPIC_EVENTS, TOPIC_DLQ] });
  for (const t of meta.topics) console.log(`${t.name}: ${t.partitions.length} partitions`);
  await admin.disconnect();
})().catch((e) => {
  console.error('Kafka init failed:', e.message);
  process.exit(1);
});
