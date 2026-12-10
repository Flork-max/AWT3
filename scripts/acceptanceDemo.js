/**
 * Automates acceptance points 1-5 (sockets, notification trigger, cache, tenant 404, rate limit).
 * Points 6 (Redis stopped) and 7 (FAIL_NOTIFY -> DLQ) need you to stop/switch things; see README.
 *   npm run demo        (API running + npm run seed done)
 */
const { io } = require('socket.io-client');
const env = require('../src/config/env');

const HOST = process.env.HOST_URL || `http://localhost:${env.PORT}`;
const BASE = `${HOST}/api/v1`;
const PASSWORD = 'Password123!';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`);
};

async function call(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}
const login = async (email) => (await call('POST', '/auth/login', null, { email, password: PASSWORD })).body.accessToken;

function connect(label, token) {
  return new Promise((resolve, reject) => {
    const socket = io(HOST, { auth: { token }, transports: ['websocket'] });
    const events = [];
    for (const ev of ['ticket:created', 'ticket:updated', 'comment:added']) {
      socket.on(ev, (data) => events.push({ ev, data, at: Date.now() }));
    }
    socket.on('connect', () => resolve({ label, socket, events }));
    socket.on('connect_error', (e) => reject(new Error(`${label}: ${e.message}`)));
  });
}

(async () => {
  console.log('Logging in and opening 3 sockets: Acme customer, Acme agent, Globex agent');
  const [cTok, aTok, gTok, gAdminTok] = await Promise.all([
    login('customer1@acme.test'), login('agent1@acme.test'), login('agent1@globex.test'), login('admin@globex.test'),
  ]);
  const [customer, agent, globexAgent] = await Promise.all([connect('acme-customer', cTok), connect('acme-agent', aTok), connect('globex-agent', gTok)]);
  await sleep(300);

  console.log('\n(1) Customer creates a ticket');
  const t0 = Date.now();
  const created = (await call('POST', '/tickets', cTok, { title: `Demo ticket ${new Date().toISOString()}`, description: 'Created by the acceptance demo script', priority: 'high' })).body;
  await sleep(1500);
  const agentEv = agent.events.find((e) => e.ev === 'ticket:created' && e.data.ticket.id === created.id);
  check('Acme agent received ticket:created', Boolean(agentEv), agentEv ? `after ${agentEv.at - t0} ms` : '');
  check('...within one second', Boolean(agentEv) && agentEv.at - t0 < 1000);
  check('Acme customer (owner) received ticket:created', customer.events.some((e) => e.ev === 'ticket:created' && e.data.ticket.id === created.id));
  check('Globex agent received NOTHING', globexAgent.events.length === 0, `(${globexAgent.events.length} events)`);

  console.log('\n(2) Agent changes the status -> customer gets ticket:updated, Kafka event published');
  const upd = await call('PATCH', `/tickets/${created.id}`, aTok, { status: 'in_progress' });
  await sleep(800);
  check('PATCH status returned 200', upd.status === 200);
  check('Customer received ticket:updated', customer.events.some((e) => e.ev === 'ticket:updated' && e.data.ticket.id === created.id));
  check('Globex agent still received nothing', globexAgent.events.length === 0);
  const bad = await call('PATCH', `/tickets/${created.id}`, aTok, { status: 'closed' });
  check('Invalid transition in_progress -> closed returns 409', bad.status === 409, bad.body?.error?.code);
  console.log('  -> now look at the notification-service log: exactly one "EMAIL SENT" line for this event.');
  console.log('  -> then run "npm run replay-event": it must log DUPLICATE and send no second e-mail.');

  console.log('\n(3) Redis cache on GET /tickets');
  const g1 = await call('GET', '/tickets?status=in_progress', aTok);
  const g2 = await call('GET', '/tickets?status=in_progress', aTok);
  await call('PATCH', `/tickets/${created.id}`, aTok, { priority: 'low' });
  const g3 = await call('GET', '/tickets?status=in_progress', aTok);
  console.log(`  X-Cache sequence: ${g1.headers.get('x-cache')}, ${g2.headers.get('x-cache')}, (update), ${g3.headers.get('x-cache')}`);
  check('MISS then HIT then MISS after an update', g1.headers.get('x-cache') === 'MISS' && g2.headers.get('x-cache') === 'HIT' && g3.headers.get('x-cache') === 'MISS');

  console.log('\n(4) Globex admin requests an Acme ticket id');
  const cross = await call('GET', `/tickets/${created.id}`, gAdminTok);
  check('Cross-tenant GET returns 404', cross.status === 404);

  console.log('\n(5) Six login attempts within a minute (wrong password, same IP + email)');
  const codes = [];
  let retryAfter;
  for (let i = 0; i < 6; i++) {
    const r = await call('POST', '/auth/login', null, { email: 'customer2@acme.test', password: 'wrong-password' });
    codes.push(r.status);
    if (r.status === 429) retryAfter = r.headers.get('retry-after');
  }
  console.log(`  status codes: ${codes.join(', ')}  Retry-After: ${retryAfter}`);
  check('6th attempt returns 429 with Retry-After', codes[5] === 429 && Boolean(retryAfter));

  for (const c of [customer, agent, globexAgent]) c.socket.close();
  console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll automated acceptance checks passed.');
  console.log('Still manual: (6) stop Redis, (7) FAIL_NOTIFY -> DLQ. See README.');
  process.exitCode = failed ? 1 : 0; // let sockets close; process.exit() here crashes Node on Windows
  setTimeout(() => process.exit(), 300);
})().catch((e) => {
  console.error('Demo failed:', e.message);
  process.exitCode = 1;
  setTimeout(() => process.exit(), 300);
});
