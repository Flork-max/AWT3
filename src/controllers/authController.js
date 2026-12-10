const authService = require('../services/authService');
const userService = require('../services/userService');

exports.login = async (req, res) => res.json(await authService.login(req.valid.body));
exports.refresh = async (req, res) => res.json(await authService.refresh(req.valid.body));
exports.logout = async (req, res) => {
  await authService.logout(req.valid.body);
  res.status(204).end();
};
exports.me = async (req, res) => res.json(await userService.getById(req.user.id));
