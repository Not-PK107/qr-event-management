const ticketService = require('../services/ticketService');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

async function getMyTickets(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const { items, total } = await ticketService.getMyTickets(req.adminApp, req.user.ROWID, {
      page,
      limit
    });
    return sendPaginated(res, items, { page, limit, total }, 'Tickets fetched');
  } catch (err) {
    return next(err);
  }
}

async function getTicketQr(req, res, next) {
  try {
    const result = await ticketService.generateFreshTicketQr(
      req.adminApp,
      req.params.id,
      req.user.ROWID
    );
    return sendSuccess(res, result, 'QR ticket generated');
  } catch (err) {
    return next(err);
  }
}

async function revokeTicket(req, res, next) {
  try {
    const updated = await ticketService.revokeTicketByAdmin(req.adminApp, req.params.id);
    return sendSuccess(res, updated, 'Ticket revoked');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMyTickets,
  getTicketQr,
  revokeTicket
};
