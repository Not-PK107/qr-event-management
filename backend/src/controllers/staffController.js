const staffService = require('../services/staffService');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

async function assignStaff(req, res, next) {
  try {
    const assignment = await staffService.assignStaff(req.adminApp, {
      eventId: req.body.event_id,
      userId: req.body.user_id,
      assignedByRowId: req.user.ROWID
    });
    return sendSuccess(res, assignment, 'Staff assigned to event', 201);
  } catch (err) {
    return next(err);
  }
}

async function removeStaff(req, res, next) {
  try {
    const updated = await staffService.removeStaff(req.adminApp, req.params.id);
    return sendSuccess(res, updated, 'Staff assignment removed');
  } catch (err) {
    return next(err);
  }
}

async function listEventStaff(req, res, next) {
  try {
    const items = await staffService.listEventStaff(req.adminApp, req.params.eventId);
    return sendSuccess(res, items, 'Event staff fetched');
  } catch (err) {
    return next(err);
  }
}

async function listMyAssignedEvents(req, res, next) {
  try {
    const events = await staffService.listAssignedEvents(req.adminApp, req.user);
    return sendSuccess(res, events, 'Assigned events fetched');
  } catch (err) {
    return next(err);
  }
}

async function checkIn(req, res, next) {
  try {
    const result = await staffService.verifyQrAndCheckIn(req.adminApp, {
      qrPayload: req.body.qr_payload,
      ticketId: req.body.ticket_id,
      eventId: req.body.event_id,
      staffUser: req.user
    });
    return sendSuccess(res, result, 'Check-in recorded');
  } catch (err) {
    return next(err);
  }
}

async function getCheckinLogs(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const { items, total } = await staffService.listCheckinLogs(req.adminApp, {
      eventId: req.params.eventId,
      staffUser: req.user,
      page,
      limit
    });
    return sendPaginated(res, items, { page, limit, total }, 'Check-in logs fetched');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  assignStaff,
  removeStaff,
  listEventStaff,
  listMyAssignedEvents,
  checkIn,
  getCheckinLogs
};
