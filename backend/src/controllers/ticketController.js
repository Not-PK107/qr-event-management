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

module.exports = {
  getMyTickets,
  getTicketQr
};
