const eventService = require('../services/eventService');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

async function listEvents(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const { page, limit } = parsePagination(req.query);
    const { items, total } = await eventService.listEvents(req.adminApp, {
      status: req.query.status,
      category: req.query.category,
      search: req.query.search,
      page,
      limit,
      includeAll: false
    });
    return sendPaginated(res, items, { page, limit, total }, 'Events fetched');
  } catch (err) {
    return next(err);
  }
}

async function getEvent(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const event = await eventService.getEventById(req.adminApp, req.params.id, {
      includeAll: false
    });
    return sendSuccess(res, event, 'Event fetched');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEvents,
  getEvent
};
