const { ROLES } = require('../config/catalyst');
const eventService = require('../services/eventService');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

async function listEvents(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const { page, limit } = parsePagination(req.query);
    const isAdmin = req.user && req.user.role === ROLES.ADMIN;
    const { items, total } = await eventService.listEvents(req.adminApp, {
      status: req.query.status,
      category: req.query.category,
      search: req.query.search,
      page,
      limit,
      includeAll: isAdmin
    });
    return sendPaginated(res, items, { page, limit, total }, 'Events fetched');
  } catch (err) {
    return next(err);
  }
}

async function getEvent(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const isAdmin = req.user && req.user.role === ROLES.ADMIN;
    const event = await eventService.getEventById(req.adminApp, req.params.id, {
      includeAll: isAdmin
    });
    return sendSuccess(res, event, 'Event fetched');
  } catch (err) {
    return next(err);
  }
}

async function createEvent(req, res, next) {
  try {
    const created = await eventService.createEvent(req.adminApp, req.body, req.user.ROWID);
    return sendSuccess(res, created, 'Event created', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateEvent(req, res, next) {
  try {
    const updated = await eventService.updateEvent(req.adminApp, req.params.id, req.body);
    return sendSuccess(res, updated, 'Event updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEvents,
  getEvent,
  createEvent,
  updateEvent
};
