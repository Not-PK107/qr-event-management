
const { ROLES } = require('../config/catalyst');
const registrationService = require('../services/registrationService');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

async function register(req, res, next) {
  try {
    const result = await registrationService.registerForEvent(req.adminApp, {
      eventId: req.body.event_id,
      user: req.user
    });
    return sendSuccess(res, result, 'Registration confirmed', 201);
  } catch (err) {
    return next(err);
  }
}

async function cancel(req, res, next) {
  try {
    const isAdmin = req.user.role === ROLES.ADMIN;
    const updated = await registrationService.cancelRegistration(
      req.adminApp,
      req.params.id,
      req.user,
      isAdmin
    );
    return sendSuccess(res, updated, 'Registration cancelled');
  } catch (err) {
    return next(err);
  }
}

async function getMyRegistrations(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const { items, total } = await registrationService.listMyRegistrations(req.adminApp, req.user.ROWID, {
      page,
      limit
    });
    return sendPaginated(res, items, { page, limit, total }, 'My registrations fetched');
  } catch (err) {
    return next(err);
  }
}

async function getEventRegistrations(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const { items, total } = await registrationService.listEventRegistrations(
      req.adminApp,
      req.params.eventId,
      {
        status: req.query.status,
        page,
        limit
      }
    );
    return sendPaginated(res, items, { page, limit, total }, 'Event registrations fetched');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  cancel,
  getMyRegistrations,
  getEventRegistrations
};
