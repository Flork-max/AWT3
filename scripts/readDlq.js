// Prints every message currently in the dead-letter topic (for the report screenshot), then exits.
const { kafka, TOPIC_DLQ } = require('../src/config/kafka');

(async () => {
  const consumer = kafka.consumer({ groupId: `dlq-reader-${Date.now()}` });
  await consumer.connect();
  await consumer.subscribe({ topic: TOPIC_DLQ, fromBeginning: true });
  let count = 0;
  let idle;
  const finish = async () => {
    console.log(count ? `\n${count} message(s) in ${TOPIC_DLQ}` : `No messages in ${TOPIC_DLQ} yet`);
    await consumer.disconnect();
    process.exit(0);
  };
  const bump = () => {
    clearTimeout(idle);
    idle = setTimeout(finish, 4000);
  };
  bump();
  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      count++;
      console.log(`\n--- partition ${partition} offset ${message.offset} key ${message.key?.toString()} ---`);
      console.log(JSON.stringify(JSON.parse(message.value.toString()), null, 2));
      bump();
    },
  });
})().catch((e) => {
  console.error('Cannot read DLQ:', e.message);
  process.exit(1);
});
