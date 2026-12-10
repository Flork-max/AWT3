/**
 * tenantTest.js - proves tenant isolation.
 * A user of tenant B (Globex) must NOT be able to read, update or delete data of tenant A (Acme):
 * the API must answer 404. Needs the API running and the seed data (npm run seed).
 *   npm run tenant-test
 */
const mongoose = require('mongoose');
const env = require('../src/config/env');

const BASE = process.env.BASE_URL || `http://localhost:${env.PORT}/api/v1`;
const PASSWORD = 'Password123!';
let passed = 0;
let failed = 0;

async function call(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const login = async (email) => {
  const r = await call('POST', '/auth/login', null, { email, password: PASSWORD });
  if (r.status !== 200) throw new Error(`login ${email} failed (${r.status}) - did you run "npm run seed"? Wait 60s if rate limited.`);
  return r.body.accessToken;
};

function check(name, ok, detail) {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`);
}
const expectStatus = (name, res, expected) => check(name, res.status === expected, `expected ${expected}, got ${res.status}`);

(async () => {
  console.log(`DeskFlow tenant isolation test against ${BASE}\n`);
  const acmeAdmin = await login('admin@acme.test');
  const acmeCustomer = await login('customer1@acme.test');
  const globexAdmin = await login('admin@globex.test');

  // ---- Arrange: Acme data that Globex will attack ----
  const acmeTenant = (await call('GET', '/tenants/me', acmeAdmin)).body;
  const globexTenant = (await call('GET', '/tenants/me', globexAdmin)).body;
  const probe = (await call('POST', '/tickets', acmeCustomer, { title: 'tenantTest probe ticket', description: 'Created by tenantTest.js', priority: 'low' })).body;
  const comment = (await call('POST', `/tickets/${probe.id}/comments`, acmeAdmin, { body: 'probe comment' })).body;
  const acmeUsers = (await call('GET', '/users?limit=100', acmeAdmin)).body.data;
  const acmeAgent = acmeUsers.find((u) => u.role === 'agent');
  console.log(`Acme tenant ${acmeTenant.id} | Globex tenant ${globexTenant.id} | probe ticket ${probe.id}\n`);
  console.log('--- Globex admin attacks Acme data (all must be 404) ---');

  expectStatus('READ   GET    /tickets/:acmeTicket', await call('GET', `/tickets/${probe.id}`, globexAdmin), 404);
  expectStatus('UPDATE PATCH  /tickets/:acmeTicket (title)', await call('PATCH', `/tickets/${probe.id}`, globexAdmin, { title: 'hacked by globex' }), 404);
  expectStatus('UPDATE PATCH  /tickets/:acmeTicket (status)', await call('PATCH', `/tickets/${probe.id}`, globexAdmin, { status: 'in_progress' }), 404);
  expectStatus('DELETE DELETE /tickets/:acmeTicket', await call('DELETE', `/tickets/${probe.id}`, globexAdmin), 404);
  expectStatus('READ   GET    /tickets/:acmeTicket/comments', await call('GET', `/tickets/${probe.id}/comments`, globexAdmin), 404);
  expectStatus('CREATE POST   /tickets/:acmeTicket/comments', await call('POST', `/tickets/${probe.id}/comments`, globexAdmin, { body: 'intruder' }), 404);
  expectStatus('READ   GET    /users/:acmeUser', await call('GET', `/users/${acmeAgent.id}`, globexAdmin), 404);
  expectStatus('UPDATE PATCH  /users/:acmeUser', await call('PATCH', `/users/${acmeAgent.id}`, globexAdmin, { role: 'customer' }), 404);
  expectStatus('DELETE DELETE /users/:acmeUser', await call('DELETE', `/users/${acmeAgent.id}`, globexAdmin), 404);
  expectStatus('READ   GET    /tenants/:acmeTenantId', await call('GET', `/tenants/${acmeTenant.id}`, globexAdmin), 404);

  console.log('\n--- Lists never leak the other tenant ---');
  const gTickets = (await call('GET', '/tickets?limit=100', globexAdmin)).body.data;
  check('GET /tickets (Globex) contains no Acme ticket', !gTickets.some((t) => t.id === probe.id || String(t.tenantId) === acmeTenant.id), `${gTickets.length} tickets, all Globex`);
  const gUsers = (await call('GET', '/users?limit=100', globexAdmin)).body.data;
  check('GET /users (Globex) contains no Acme user', gUsers.every((u) => String(u.tenantId) === globexTenant.id), `${gUsers.length} users`);
  const gAudit = (await call('GET', '/audit?limit=100', globexAdmin)).body.data;
  check('GET /audit (Globex) contains no Acme event', gAudit.every((a) => String(a.tenantId) === globexTenant.id), `${gAudit.length} entries`);

  console.log('\n--- tenantId can never come from the request ---');
  const forged = await call('POST', '/tickets', globexAdmin, { title: 'forged tenant', description: 'body carries Acme tenantId', tenantId: acmeTenant.id });
  check('POST /tickets with forged tenantId in body is stored under Globex', forged.status === 201 && String(forged.body.tenantId) === globexTenant.id, `stored tenantId ${forged.body.tenantId}`);
  expectStatus('...and Acme cannot see that ticket', await call('GET', `/tickets/${forged.body.id}`, acmeAdmin), 404);
  const foreignAssign = await call('PATCH', `/tickets/${forged.body.id}`, globexAdmin, { assignee: acmeAgent.id });
  expectStatus('Assigning an Acme user to a Globex ticket is rejected', foreignAssign, 400);
  await call('DELETE', `/tickets/${forged.body.id}`, globexAdmin);

  console.log('\n--- Plugin level (direct Mongoose, no HTTP) ---');
  await mongoose.connect(env.MONGO_URI);
  const { Ticket } = require('../src/models');
  const { withTenant } = require('../src/context');
  let threw = false;
  try {
    await Ticket.find({});
  } catch (e) {
    threw = /Tenant context missing/.test(e.message);
  }
  check('Query without tenant context throws (cannot forget the tenant)', threw);
  // The plugin OVERWRITES a foreign tenantId filter with the caller's own tenant, so asking for Acme's
  // tickets from a Globex context returns exactly Globex's own tickets (never Acme's).
  const ownCount = await withTenant(globexTenant.id, async () => await Ticket.countDocuments({}));
  const forgedCount = await withTenant(globexTenant.id, async () => await Ticket.countDocuments({ tenantId: acmeTenant.id }));
  const acmeVisible = await withTenant(globexTenant.id, async () => await Ticket.countDocuments({ _id: probe.id }));
  check('Globex context + filter tenantId=Acme is overwritten (same count as Globex own tickets)', forgedCount === ownCount, `own = ${ownCount}, forged filter = ${forgedCount}`);
  check('Globex context cannot count the Acme probe ticket by id', acmeVisible === 0, `count = ${acmeVisible}`);
  await mongoose.disconnect();

  console.log('\n--- Integrity: Acme data is untouched ---');
  const still = await call('GET', `/tickets/${probe.id}`, acmeAdmin);
  check('Acme ticket still exists, unchanged', still.status === 200 && still.body.title === 'tenantTest probe ticket' && still.body.status === 'open');
  const stillUser = await call('GET', `/users/${acmeAgent.id}`, acmeAdmin);
  check('Acme agent still exists with role agent', stillUser.status === 200 && stillUser.body.role === 'agent');
  expectStatus('Acme admin can delete its own probe ticket (cleanup)', await call('DELETE', `/tickets/${probe.id}`, acmeAdmin), 204);

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('tenantTest crashed:', e.message);
  process.exit(1);
});
