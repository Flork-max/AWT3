const mongoose = require('mongoose');
const tenantPlugin = require('./plugins/tenantPlugin');
const { STATUSES, PRIORITIES } = require('../constants');

const ticketSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    status: { type: String, enum: STATUSES, default: 'open' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    commentCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

ticketSchema.plugin(tenantPlugin);
ticketSchema.index({ tenantId: 1, number: 1 }, { unique: true }); // unique ticket number per tenant
ticketSchema.index({ tenantId: 1, status: 1, priority: 1, createdAt: -1 });
ticketSchema.index({ tenantId: 1, assignee: 1, createdAt: -1 });
ticketSchema.index({ tenantId: 1, createdBy: 1, createdAt: -1 });

ticketSchema.set('toJSON', {
  transform(doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Ticket', ticketSchema);
