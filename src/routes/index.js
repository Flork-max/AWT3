const router = require('express').Router();
const v = require('../validators');
const validate = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { loginRateLimit } = require('../middleware/rateLimit');
const { ROLES } = require('../constants');

const tenants = require('../controllers/tenantController');
const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const tickets = require('../controllers/ticketController');
const audit = require('../controllers/auditController');

const { ADMIN, AGENT } = ROLES;

// ---- public ----
router.post('/tenants/register', validate(v.registerTenant), tenants.register);
// Assignment 4 contract alias; retain the original Assignment 3 endpoint too.
router.post('/auth/register', validate(v.registerTenant), tenants.register);
router.post('/auth/login', validate(v.login), loginRateLimit, auth.login);
router.post('/auth/refresh', validate(v.refresh), auth.refresh);
router.post('/auth/logout', validate(v.logout), auth.logout);

// ---- everything below needs a valid access token ----
router.use(authenticate);

router.get('/auth/me', auth.me);

router.get('/tenants/me', tenants.getMe);
router.patch('/tenants/me', requireRole(ADMIN), validate(v.updateTenant), tenants.updateMe);
router.get('/tenants/:id', validate(v.tenantIdParam), tenants.getById);

router.get('/users', requireRole(ADMIN, AGENT), validate(v.listUsers), users.list);
router.post('/users', requireRole(ADMIN), validate(v.createUser), users.create);
router.get('/users/:id', requireRole(ADMIN, AGENT), validate(v.idParam), users.get);
router.patch('/users/:id', requireRole(ADMIN), validate(v.updateUser), users.update);
router.delete('/users/:id', requireRole(ADMIN), validate(v.idParam), users.remove);

router.post('/tickets', validate(v.createTicket), tickets.create);
router.get('/tickets', validate(v.listTickets), tickets.list);
router.get('/tickets/:id', validate(v.idParam), tickets.get);
router.patch('/tickets/:id', validate(v.updateTicket), tickets.update);
router.delete('/tickets/:id', requireRole(ADMIN), validate(v.idParam), tickets.remove);

router.get('/tickets/:ticketId/comments', validate(v.listComments), tickets.listComments);
router.post('/tickets/:ticketId/comments', validate(v.addComment), tickets.addComment);

router.get('/stats', tickets.stats);
router.get('/plans', (_req, res) => res.json([
  { id: 'free', name: 'Free', price: 0, interval: 'month', description: 'For small teams getting started.', features: ['Up to 3 team members', 'Unlimited tickets', 'Email support'] },
  { id: 'pro', name: 'Pro', price: 29, interval: 'month', description: 'For teams scaling their support.', features: ['Unlimited team members', 'Priority support', 'Advanced reporting'] },
  { id: 'enterprise', name: 'Enterprise', price: null, interval: 'month', description: 'For complex support operations.', features: ['Dedicated support', 'Custom integrations', 'Advanced security'] },
]));
router.get('/audit', requireRole(ADMIN), validate(v.listAudit), audit.list);

module.exports = router;
