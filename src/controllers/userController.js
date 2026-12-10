const userService = require('../services/userService');

exports.list = async (req, res) => res.json(await userService.list(req.valid.query));
exports.get = async (req, res) => res.json(await userService.getById(req.valid.params.id));
exports.create = async (req, res) => res.status(201).json(await userService.create(req.valid.body));
exports.update = async (req, res) => res.json(await userService.update(req.valid.params.id, req.valid.body));
exports.remove = async (req, res) => {
  await userService.remove(req.valid.params.id, req.user.id);
  res.status(204).end();
};
