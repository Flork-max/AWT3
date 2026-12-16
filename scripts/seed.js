// WARNING: Resets the database and creates three tenants (Acme, Globex, Initech), each with
// 1 admin, 2 agents, 2 customers and 5 tickets. Password for everyone: Password123!
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const { Tenant, User, Ticket, Comment, Counter } = require('../src/models');
const { withTenant } = require('../src/context');
const { redis, connectRedis } = require('../src/config/redis');

const PASSWORD = 'Password123!';

const TICKETS = [
  { title: 'Cannot log in to the dashboard', description: 'I get a blank page after entering my credentials.', priority: 'high', status: 'open', by: 'customer1', to: null },
  { title: 'Invoice shows the wrong amount', description: 'My March invoice is higher than the agreed plan price.', priority: 'medium', status: 'in_progress', by: 'customer1', to: 'agent1' },
  { title: 'Feature request: dark mode', description: 'Please add a dark theme for night shifts.', priority: 'low', status: 'open', by: 'customer2', to: null },
  { title: 'E-mail notifications are delayed', description: 'Alerts arrive 30 minutes late.', priority: 'medium', status: 'resolved', by: 'customer2', to: 'agent2' },
  { title: 'Password reset link expired', description: 'The reset link says expired immediately.', priority: 'high', status: 'closed', by: 'customer2', to: 'agent1' },
];

async function seedTenant(name, domain, passwordHash) {
  const tenant = await Tenant.create({ name, slug: name.toLowerCase() });
  return withTenant(tenant.id, async () => {
    const specs = [
      ['admin', 'admin', `${name} Admin`],
      ['agent1', 'agent', `${name} Agent One`],
      ['agent2', 'agent', `${name} Agent Two`],
      ['customer1', 'customer', `${name} Customer One`],
      ['customer2', 'customer', `${name} Customer Two`],
    ];
    const users = {};
    for (const [key, role, fullName] of specs) {
      users[key] = await User.create({
        name: fullName,
        email: `${key}@${domain}`,
        passwordHash,
        role,
        adminProvisioned: role === 'admin',
      });
    }
    const tickets = [];
    for (const [i, t] of TICKETS.entries()) {
      tickets.push(
        await Ticket.create({
          number: i + 1,
          title: t.title,
          description: t.description,
          priority: t.priority,
          status: t.status,
          createdBy: users[t.by]._id,
          assignee: t.to ? users[t.to]._id : null,
        }),
      );
    }
    await Counter.create({ name: 'ticket', seq: TICKETS.length });

    await Comment.create({ ticketId: tickets[1]._id, author: users.agent1._id, body: 'Looking into your invoice now.' });
    await Comment.create({ ticketId: tickets[1]._id, author: users.customer1._id, body: 'Thank you, please check March and April.' });
    await Ticket.updateOne({ _id: tickets[1]._id }, { commentCount: 2 });
    await Comment.create({ ticketId: tickets[3]._id, author: users.agent2._id, body: 'Fixed the mail queue worker.' });
    await Ticket.updateOne({ _id: tickets[3]._id }, { commentCount: 1 });
    return { tenant, users };
  });
}

(async () => {
  await mongoose.connect(env.MONGO_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));

  const passwordHash = await bcrypt.hash(PASSWORD, env.BCRYPT_ROUNDS);
  const tenants = [
    await seedTenant('Acme', 'acme.test', passwordHash),
    await seedTenant('Globex', 'globex.test', passwordHash),
    await seedTenant('Initech', 'initech.test', passwordHash),
  ];

  // Clear leftover cache entries / rate-limit counters from earlier runs (best effort).
  connectRedis();
  await new Promise((r) => setTimeout(r, 600));
  if (redis.isReady) {
    for (const pattern of ['cache:*', 'rl:*']) {
      let cursor = '0';
      do {
        const res = await redis.scan(cursor, { MATCH: pattern, COUNT: 200 });
        cursor = String(res.cursor);
        if (res.keys.length) await redis.unlink(res.keys);
      } while (cursor !== '0');
    }
  }

  console.log('\nSeed complete. Password for every user: ' + PASSWORD + '\n');
  for (const [label, t] of tenants.map((tenant, index) => [['Acme', 'Globex', 'Initech'][index], tenant])) {
    console.log(`${label} (tenantId ${t.tenant.id})`);
    for (const [k, u] of Object.entries(t.users)) console.log(`  ${u.role.padEnd(9)} ${u.email}`);
  }
  if (redis.isOpen) await redis.quit().catch(() => {});
  await mongoose.disconnect();
})().catch((e) => {
  console.error('Seed failed:', e);
  process.exit(1);
});
