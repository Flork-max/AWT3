const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const requestContext = require('./middleware/requestContext');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const healthService = require('./services/healthService');
const routes = require('./routes');

const app = express();
app.disable('x-powered-by');
app.disable('etag'); // keep responses 200 (no 304) so X-Cache is always visible
app.use(requestContext); // correlation id + structured request log (first!)
// 'upgrade-insecure-requests' is disabled so the plain-http localhost test page keeps working.
app.use(helmet({ contentSecurityPolicy: { useDefaults: true, directives: { 'upgrade-insecure-requests': null } } }));
app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','), exposedHeaders: ['X-Cache', 'Retry-After', 'X-Correlation-Id'] }));
app.use(express.json({ limit: '100kb' }));
app.use(express.static(require('node:path').join(__dirname, '..', 'public'))); // socket-test.html

// Health: liveness = process is up. Readiness = dependencies (Redis/Kafka down => "degraded", still 200).
app.get('/health/live', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
app.get('/health/ready', async (req, res) => {
  const result = await healthService.readiness();
  res.status(result.status === 'down' ? 503 : 200).json(result);
});

app.use('/api/v1', routes);
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
