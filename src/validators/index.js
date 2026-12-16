const { z } = require('zod');
const { objectId, idParam, pagination } = require('./common');
const { STATUSES, PRIORITIES, ROLES } = require('../constants');

const password = z.string().min(8, 'must be at least 8 characters').max(128);
const email = z.string().trim().toLowerCase().email();
const name = z.string().trim().min(2).max(100);

// ---- tenants / auth ----
const registerTenant = {
  body: z.object({
    companyName: z.string().trim().min(2).max(100),
    name,
    email,
    password,
  }),
};
const login = {
  body: z.object({
    email,
    password: z.string().min(1),
    role: z.enum(Object.values(ROLES)).optional(),
  }),
};
const refresh = { body: z.object({ refreshToken: z.string().min(20) }) };
const logout = { body: z.object({ refreshToken: z.string().min(20) }) };
const updateTenant = { body: z.object({ name: z.string().trim().min(2).max(100) }) };
const tenantIdParam = { params: z.object({ id: objectId }) };

// ---- users ----
const createUser = {
  body: z.object({ name, email, password, role: z.enum(Object.values(ROLES)) }),
};
const updateUser = {
  params: idParam,
  body: z
    .object({
      name: name.optional(),
      role: z.enum(Object.values(ROLES)).optional(),
      isActive: z.boolean().optional(),
      password: password.optional(),
    })
    .refine((b) => Object.keys(b).length > 0, { message: 'at least one field is required' }),
};
const listUsers = {
  query: z.object({ ...pagination, role: z.enum(Object.values(ROLES)).optional() }),
};

// ---- tickets ----
const createTicket = {
  body: z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().min(3).max(5000),
    priority: z.enum(PRIORITIES).default('medium'),
    assignee: objectId.optional(),
  }),
};
const updateTicket = {
  params: idParam,
  body: z
    .object({
      title: z.string().trim().min(3).max(200).optional(),
      description: z.string().trim().min(3).max(5000).optional(),
      priority: z.enum(PRIORITIES).optional(),
      status: z.enum(STATUSES).optional(),
      assignee: objectId.nullable().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, { message: 'at least one field is required' }),
};
const listTickets = {
  query: z.object({
    ...pagination,
    status: z.enum(STATUSES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    assignee: z.union([z.literal('me'), z.literal('unassigned'), objectId]).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    sort: z.enum(['createdAt', '-createdAt', 'updatedAt', '-updatedAt', 'number', '-number']).default('-createdAt'),
  }),
};

// ---- comments ----
const ticketIdParam = { params: z.object({ ticketId: objectId }) };
const addComment = {
  params: z.object({ ticketId: objectId }),
  body: z.object({ body: z.string().trim().min(1).max(5000) }),
};
const listComments = {
  params: z.object({ ticketId: objectId }),
  query: z.object({ ...pagination }),
};

// ---- audit ----
const listAudit = {
  query: z.object({
    ...pagination,
    type: z.enum(['ticket.created', 'ticket.status_changed', 'comment.added']).optional(),
    ticketId: objectId.optional(),
  }),
};

module.exports = {
  registerTenant, login, refresh, logout, updateTenant, tenantIdParam,
  createUser, updateUser, listUsers, idParam: { params: idParam },
  createTicket, updateTicket, listTickets,
  ticketIdParam, addComment, listComments, listAudit,
};
