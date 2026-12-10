// Requiring this file registers every model (needed so connectDb() can build all indexes).
module.exports = {
  Tenant: require('./Tenant'),
  User: require('./User'),
  RefreshToken: require('./RefreshToken'),
  Counter: require('./Counter'),
  Ticket: require('./Ticket'),
  Comment: require('./Comment'),
  AuditLog: require('./AuditLog'),
  ProcessedEvent: require('./ProcessedEvent'),
};
