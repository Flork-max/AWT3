require('dotenv').config({ quiet: true });
const { z } = require('zod');

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(3000),
  CORS_ORIGIN: z.string().default('*'),
  MONGO_URI: z.string().default('mongodb://localhost:27017/deskflow'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  KAFKA_BROKERS: z.string().default('localhost:9092'),
  KAFKA_CLIENT_ID: z.string().default('deskflow'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().default(7),
  BCRYPT_ROUNDS: z.coerce.number().default(10),
  CACHE_TTL_SECONDS: z.coerce.number().default(60),
  LOGIN_RATE_LIMIT: z.coerce.number().default(5),
  LOGIN_RATE_WINDOW_SECONDS: z.coerce.number().default(60),
  FAIL_NOTIFY: bool.default('false'),
  NOTIFY_MAX_ATTEMPTS: z.coerce.number().default(3),
  NOTIFY_BACKOFF_MS: z.coerce.number().default(500),
  LOG_LEVEL: z.string().default('info'),
  LOG_PRETTY: bool.default('false'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const i of parsed.error.issues) console.error(` - ${i.path.join('.')}: ${i.message}`);
  console.error('Copy .env.example to .env and fill it in.');
  process.exit(1);
}

module.exports = parsed.data;
