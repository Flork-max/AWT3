const ROLES = { ADMIN: 'admin', AGENT: 'agent', CUSTOMER: 'customer' };
const STATUSES = ['open', 'in_progress', 'resolved', 'closed'];
const PRIORITIES = ['low', 'medium', 'high'];

// Allowed status workflow: open -> in_progress -> resolved -> closed
const TRANSITIONS = {
  open: ['in_progress'],
  in_progress: ['resolved'],
  resolved: ['closed'],
  closed: [],
};

module.exports = { ROLES, STATUSES, PRIORITIES, TRANSITIONS };
