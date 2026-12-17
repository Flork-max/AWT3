// Generates postman/DeskFlow.postman_collection.json  (run: npm run postman:gen)
const fs = require('node:fs');
const path = require('node:path');

const PW = 'Password123!';
const url = (p) => ({ raw: `{{baseUrl}}${p}`, host: ['{{baseUrl}}'], path: p.replace(/^\//, '').split('?')[0].split('/'), query: p.includes('?') ? p.split('?')[1].split('&').map((kv) => ({ key: kv.split('=')[0], value: kv.split('=')[1] })) : undefined });

function req(name, method, p, { token, body, tests = [], pre = [], desc } = {}) {
  const item = {
    name,
    request: {
      method,
      header: [...(body ? [{ key: 'Content-Type', value: 'application/json' }] : [])],
      url: url(p),
      description: desc,
    },
    event: [],
  };
  if (token) item.request.auth = { type: 'bearer', bearer: [{ key: 'token', value: `{{${token}}}`, type: 'string' }] };
  else item.request.auth = { type: 'noauth' };
  if (body) item.request.body = { mode: 'raw', raw: JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } };
  if (tests.length) item.event.push({ listen: 'test', script: { type: 'text/javascript', exec: tests } });
  if (pre.length) item.event.push({ listen: 'prerequest', script: { type: 'text/javascript', exec: pre } });
  return item;
}

const status = (code) => `pm.test('Status is ${code}', () => pm.response.to.have.status(${code}));`;
const saveTokens = (prefix) => [
  status(200),
  'const b = pm.response.json();',
  `pm.collectionVariables.set('${prefix}Token', b.accessToken);`,
  `pm.collectionVariables.set('${prefix}Refresh', b.refreshToken);`,
];
const accountRole = (email) => email.startsWith('admin@') ? 'admin' : email.startsWith('agent') ? 'agent' : 'customer';
const login = (name, email, prefix) => req(name, 'POST', '/auth/login', { body: { email, password: PW, role: accountRole(email) }, tests: saveTokens(prefix) });
const errFormat = [
  "const e = pm.response.json().error;",
  "pm.test('Consistent error format', () => { pm.expect(e).to.have.all.keys(Object.keys(e).includes('details') ? ['code','message','details','correlationId'] : ['code','message','correlationId']); });",
];

const collection = {
  info: {
    name: 'DeskFlow API',
    description: 'Multi-tenant support-ticket backend. Registration creates a tenant customer; admins are seed-provisioned. 1) npm run seed  2) run "1. Auth" logins  3) run the other folders. Tokens/ids are saved in collection variables automatically.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:3000/api/v1' },
    { key: 'healthUrl', value: 'http://localhost:3000/health' },
    { key: 'adminToken', value: '' }, { key: 'agentToken', value: '' }, { key: 'customerToken', value: '' },
    { key: 'customer2Token', value: '' }, { key: 'globexAdminToken', value: '' }, { key: 'globexAgentToken', value: '' },
    { key: 'adminRefresh', value: '' }, { key: 'newCompanyToken', value: '' }, { key: 'newCompanyRefresh', value: '' },
    { key: 'ticketId', value: '' }, { key: 'userId', value: '' }, { key: 'agentId', value: '' }, { key: 'acmeTenantId', value: '' },
  ],
  item: [
    {
      name: '1. Auth & Tenants',
      item: [
        req('Public plans', 'GET', '/plans', { tests: [status(200), "pm.test('Free, Pro and Enterprise are listed', () => pm.expect(pm.response.json().map(p => p.name)).to.include.members(['Free','Pro','Enterprise']));"] }),
        req('Register new company (tenant + first customer)', 'POST', '/auth/register', {
          body: { companyName: 'Initech {{$timestamp}}', name: 'Peter Gibbons', email: 'peter{{$timestamp}}@initech.test', password: PW },
          tests: [status(201), 'const b = pm.response.json();', "pm.collectionVariables.set('newCompanyToken', b.accessToken);", "pm.collectionVariables.set('newCompanyRefresh', b.refreshToken);", "pm.test('customer role + tenant created', () => { pm.expect(b.user.role).to.eql('customer'); pm.expect(b.tenant.slug).to.be.a('string'); });"],
        }),
        login('Login - Acme admin', 'admin@acme.test', 'admin'),
        login('Login - Acme agent', 'agent1@acme.test', 'agent'),
        login('Login - Acme customer 1', 'customer1@acme.test', 'customer'),
        login('Login - Acme customer 2', 'customer2@acme.test', 'customer2'),
        login('Login - Globex admin', 'admin@globex.test', 'globexAdmin'),
        login('Login - Globex agent', 'agent1@globex.test', 'globexAgent'),
        login('Login - Initech admin', 'admin@initech.test', 'initechAdmin'),
        login('Login - Initech agent', 'agent1@initech.test', 'initechAgent'),
        req('Wrong account type -> 401', 'POST', '/auth/login', { body: { email: 'admin@acme.test', password: PW, role: 'agent' }, tests: [status(401), ...errFormat] }),
        req('Refresh token (rotates - old token becomes invalid)', 'POST', '/auth/refresh', {
          body: { refreshToken: '{{adminRefresh}}' },
          tests: [status(200), 'const b = pm.response.json();', "pm.collectionVariables.set('adminToken', b.accessToken);", "pm.collectionVariables.set('adminRefresh', b.refreshToken);"],
        }),
        req('Logout (invalidates the refresh token)', 'POST', '/auth/logout', { body: { refreshToken: '{{adminRefresh}}' }, tests: [status(204)] }),
        req('Refresh with the logged-out token -> 401', 'POST', '/auth/refresh', { body: { refreshToken: '{{adminRefresh}}' }, tests: [status(401), ...errFormat] }),
        req('Who am I', 'GET', '/auth/me', { token: 'agentToken', tests: [status(200)] }),
        req('My tenant', 'GET', '/tenants/me', { token: 'adminToken', tests: [status(200), "pm.collectionVariables.set('acmeTenantId', pm.response.json().id);"] }),
        req('Rename my tenant (admin)', 'PATCH', '/tenants/me', { token: 'adminToken', body: { name: 'Acme' }, tests: [status(200)] }),
      ],
    },
    {
      name: '2. Users (admin)',
      item: [
        req('List users', 'GET', '/users?limit=50', { token: 'adminToken', tests: [status(200), "const u = pm.response.json().data; pm.collectionVariables.set('agentId', u.find(x => x.role === 'agent').id);"] }),
        req('Create user', 'POST', '/users', { token: 'adminToken', body: { name: 'Temp Agent', email: 'temp{{$timestamp}}@acme.test', password: PW, role: 'agent' }, tests: [status(201), "pm.collectionVariables.set('userId', pm.response.json().id);"] }),
        req('Get user', 'GET', '/users/{{userId}}', { token: 'adminToken', tests: [status(200)] }),
        req('Update user', 'PATCH', '/users/{{userId}}', { token: 'adminToken', body: { name: 'Temp Agent Renamed' }, tests: [status(200)] }),
        req('Delete user', 'DELETE', '/users/{{userId}}', { token: 'adminToken', tests: [status(204)] }),
      ],
    },
    {
      name: '3. Tickets & Comments',
      item: [
        req('Customer creates ticket', 'POST', '/tickets', { token: 'customerToken', body: { title: 'Printer on fire', description: 'It is smoking again', priority: 'high' }, tests: [status(201), "pm.collectionVariables.set('ticketId', pm.response.json().id);"] }),
        req('List tickets (agent) - X-Cache MISS then HIT', 'GET', '/tickets?status=open&page=1&limit=10', { token: 'agentToken', tests: [status(200), "pm.test('X-Cache header present', () => pm.expect(pm.response.headers.get('X-Cache')).to.be.oneOf(['HIT','MISS']));"], desc: 'Send twice: first MISS, second HIT. Any write (create/update/comment) makes the next call MISS again.' }),
        req('Filter by priority + assignee=unassigned', 'GET', '/tickets?priority=high&assignee=unassigned&sort=-createdAt', { token: 'agentToken', tests: [status(200)] }),
        req('Customer lists own tickets only', 'GET', '/tickets', { token: 'customerToken', tests: [status(200)] }),
        req('Get ticket', 'GET', '/tickets/{{ticketId}}', { token: 'agentToken', tests: [status(200)] }),
        req('Agent assigns ticket to himself', 'PATCH', '/tickets/{{ticketId}}', { token: 'agentToken', body: { assignee: '{{agentId}}' }, tests: [status(200)] }),
        req('Status open -> in_progress', 'PATCH', '/tickets/{{ticketId}}', { token: 'agentToken', body: { status: 'in_progress' }, tests: [status(200)] }),
        req('Status in_progress -> closed (INVALID) -> 409', 'PATCH', '/tickets/{{ticketId}}', { token: 'agentToken', body: { status: 'closed' }, tests: [status(409), "pm.test('code', () => pm.expect(pm.response.json().error.code).to.eql('INVALID_STATUS_TRANSITION'));", ...errFormat] }),
        req('Status in_progress -> resolved', 'PATCH', '/tickets/{{ticketId}}', { token: 'agentToken', body: { status: 'resolved' }, tests: [status(200)] }),
        req('Add comment (agent)', 'POST', '/tickets/{{ticketId}}/comments', { token: 'agentToken', body: { body: 'We are looking into it.' }, tests: [status(201)] }),
        req('Add comment (owner customer)', 'POST', '/tickets/{{ticketId}}/comments', { token: 'customerToken', body: { body: 'Thank you!' }, tests: [status(201)] }),
        req('List comments (paginated)', 'GET', '/tickets/{{ticketId}}/comments?page=1&limit=20', { token: 'customerToken', tests: [status(200)] }),
        req('Stats (cached 60s)', 'GET', '/stats', { token: 'agentToken', tests: [status(200), "pm.test('X-Cache header present', () => pm.expect(pm.response.headers.get('X-Cache')).to.be.oneOf(['HIT','MISS']));"] }),
      ],
    },
    {
      name: '4. Audit (admin)',
      item: [
        req('Audit log (paginated, tenant-scoped)', 'GET', '/audit?page=1&limit=20', { token: 'adminToken', tests: [status(200)] }),
        req('Audit log filtered by type', 'GET', '/audit?type=ticket.status_changed', { token: 'adminToken', tests: [status(200)] }),
      ],
    },
    {
      name: '5. Negative tests (for the report)',
      item: [
        req('RBAC: customer lists users -> 403', 'GET', '/users', { token: 'customerToken', tests: [status(403), ...errFormat] }),
        req('RBAC: agent opens audit log -> 403', 'GET', '/audit', { token: 'agentToken', tests: [status(403)] }),
        req('RBAC: customer changes ticket status -> 403', 'PATCH', '/tickets/{{ticketId}}', { token: 'customerToken', body: { status: 'closed' }, tests: [status(403)] }),
        req('No token -> 401', 'GET', '/tickets', { tests: [status(401), ...errFormat] }),
        req('Validation error -> 400 (details list)', 'POST', '/tickets', { token: 'customerToken', body: { title: 'x', priority: 'urgent' }, tests: [status(400), "pm.test('has details', () => pm.expect(pm.response.json().error.details).to.be.an('array').that.is.not.empty);", ...errFormat] }),
        req('Ownership: customer 2 reads customer 1 ticket -> 404', 'GET', '/tickets/{{ticketId}}', { token: 'customer2Token', tests: [status(404)] }),
        req('Tenancy: Globex admin reads Acme ticket -> 404', 'GET', '/tickets/{{ticketId}}', { token: 'globexAdminToken', tests: [status(404)] }),
        req('Tenancy: Globex admin updates Acme ticket -> 404', 'PATCH', '/tickets/{{ticketId}}', { token: 'globexAdminToken', body: { title: 'hacked' }, tests: [status(404)] }),
        req('Tenancy: Globex admin deletes Acme ticket -> 404', 'DELETE', '/tickets/{{ticketId}}', { token: 'globexAdminToken', tests: [status(404)] }),
        req('Cleanup: admin deletes the ticket (204)', 'DELETE', '/tickets/{{ticketId}}', { token: 'adminToken', tests: [status(204)] }),
        req('Rate limit: send this 6 times in a minute -> 429', 'POST', '/auth/login', { body: { email: 'customer2@acme.test', password: 'wrong-password', role: 'customer' }, tests: ["pm.test('401 for attempts 1-5, 429 afterwards', () => pm.expect(pm.response.code).to.be.oneOf([401, 429]));", "if (pm.response.code === 429) pm.test('Retry-After header', () => pm.expect(pm.response.headers.get('Retry-After')).to.exist);"] }),
      ],
    },
    {
      name: '6. Health',
      item: [
        { name: 'Liveness', request: { method: 'GET', url: { raw: '{{healthUrl}}/live', host: ['{{healthUrl}}'], path: ['live'] } }, event: [{ listen: 'test', script: { type: 'text/javascript', exec: [status(200)] } }] },
        { name: 'Readiness (ok / degraded / down)', request: { method: 'GET', url: { raw: '{{healthUrl}}/ready', host: ['{{healthUrl}}'], path: ['ready'] } }, event: [{ listen: 'test', script: { type: 'text/javascript', exec: ["pm.test('status field', () => pm.expect(pm.response.json().status).to.be.oneOf(['ok','degraded','down']));"] } }] },
      ],
    },
  ],
};

const out = path.join(__dirname, '..', 'postman', 'DeskFlow.postman_collection.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(collection, null, 2));
console.log('written', out);
