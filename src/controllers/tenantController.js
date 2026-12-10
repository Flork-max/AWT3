const authService = require('../services/authService');
const tenantService = require('../services/tenantService');

exports.register = async (req, res) => res.status(201).json(await authService.registerTenant(req.valid.body));
exports.getMe = async (req, res) => res.json(await tenantService.getById(req.user.tenantId));
exports.getById = async (req, res) => res.json(await tenantService.getById(req.user.tenantId, req.valid.params.id));
exports.updateMe = async (req, res) => res.json(await tenantService.update(req.user.tenantId, req.valid.body));
