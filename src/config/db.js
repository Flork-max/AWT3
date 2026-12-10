const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../logger');

async function connectDb() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  // Build indexes (unique ticket number per tenant etc.) before serving traffic.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  logger.info({ uri: env.MONGO_URI.replace(/\/\/.*@/, '//***@') }, 'MongoDB connected');
}

const disconnectDb = () => mongoose.disconnect();

module.exports = { connectDb, disconnectDb };
