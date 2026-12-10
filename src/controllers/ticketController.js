const ticketService = require('../services/ticketService');
const commentService = require('../services/commentService');
const statsService = require('../services/statsService');

exports.create = async (req, res) => res.status(201).json(await ticketService.create(req.user, req.valid.body));

exports.list = async (req, res) => {
  const { cache, ...result } = await ticketService.list(req.user, req.valid.query);
  res.set('X-Cache', cache).json(result);
};

exports.get = async (req, res) => res.json(await ticketService.get(req.user, req.valid.params.id));
exports.update = async (req, res) => res.json(await ticketService.update(req.user, req.valid.params.id, req.valid.body));
exports.remove = async (req, res) => {
  await ticketService.remove(req.user, req.valid.params.id);
  res.status(204).end();
};

exports.addComment = async (req, res) =>
  res.status(201).json(await commentService.add(req.user, req.valid.params.ticketId, req.valid.body));
exports.listComments = async (req, res) =>
  res.json(await commentService.list(req.user, req.valid.params.ticketId, req.valid.query));

exports.stats = async (req, res) => {
  const { cache, ...result } = await statsService.get(req.user);
  res.set('X-Cache', cache).json(result);
};
