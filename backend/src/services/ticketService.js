const { TABLES, REGISTRATION_STATUS, TICKET_STATUS } = require('../config/catalyst');
const { AppError, unwrapZcql, extractCount, safeId } = require('../utils/zcql');
const { generateTicketToken, hashTicketToken } = require('../utils/crypto');
const { buildQrDataUrl } = require('./registrationService');

async function getMyTickets(adminApp, userRowId, { page = 1, limit = 20 }) {
  const zcql = adminApp.zcql();
  const offset = (page - 1) * limit;

  const regRows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.REGISTRATIONS} WHERE user_id = ${safeId(userRowId)} AND registration_status = '${REGISTRATION_STATUS.CONFIRMED}' ORDER BY CREATEDTIME DESC LIMIT ${offset}, ${limit}`
  );
  const registrations = unwrapZcql(regRows, TABLES.REGISTRATIONS);

  const countRows = await zcql.executeZCQLQuery(
    `SELECT COUNT(ROWID) AS total FROM ${TABLES.REGISTRATIONS} WHERE user_id = ${safeId(userRowId)} AND registration_status = '${REGISTRATION_STATUS.CONFIRMED}'`
  );
  const total = extractCount(countRows, TABLES.REGISTRATIONS);

  const items = await Promise.all(
    registrations.map(async (reg) => {
      const [ticketRes, eventRes] = await Promise.all([
        zcql.executeZCQLQuery(
          `SELECT ROWID, registration_id, event_id, ticket_status, issued_at, checked_in_at FROM ${TABLES.TICKETS} WHERE registration_id = ${safeId(reg.ROWID)} LIMIT 0, 1`
        ),
        zcql.executeZCQLQuery(`SELECT * FROM ${TABLES.EVENTS} WHERE ROWID = ${safeId(reg.event_id)} LIMIT 0, 1`)
      ]);
      const ticket = unwrapZcql(ticketRes, TABLES.TICKETS)[0] || null;
      const event = unwrapZcql(eventRes, TABLES.EVENTS)[0] || null;
      return ticket ? { ...ticket, event, registration: reg } : null;
    })
  );

  return { items: items.filter(Boolean), total };
}

/**
 * Issue a fresh QR token for an ACTIVE ticket without storing the raw token in Data Store.
 */
async function generateFreshTicketQr(adminApp, ticketId, userRowId) {
  const zcql = adminApp.zcql();
  const ticketRows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.TICKETS} WHERE ROWID = ${safeId(ticketId)} LIMIT 0, 1`
  );
  const ticket = unwrapZcql(ticketRows, TABLES.TICKETS)[0];
  if (!ticket) {
    throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
  }

  const regRows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.REGISTRATIONS} WHERE ROWID = ${safeId(ticket.registration_id)} LIMIT 0, 1`
  );
  const registration = unwrapZcql(regRows, TABLES.REGISTRATIONS)[0];
  if (!registration || String(registration.user_id) !== String(userRowId)) {
    throw new AppError('You do not own this ticket', 403, 'FORBIDDEN');
  }

  if (ticket.ticket_status !== TICKET_STATUS.ACTIVE) {
    throw new AppError(`Ticket is ${ticket.ticket_status} and cannot generate an active QR`, 400, 'TICKET_NOT_ACTIVE');
  }

  const rawToken = generateTicketToken();
  const tokenHash = hashTicketToken(rawToken);
  const ticketTable = adminApp.datastore().table(TABLES.TICKETS);
  await ticketTable.updateRow({
    ROWID: String(ticket.ROWID),
    token_hash: tokenHash
  });

  const qrCodeDataUrl = await buildQrDataUrl(rawToken, ticket.event_id);
  return {
    ticketId: ticket.ROWID,
    eventId: ticket.event_id,
    ticket_status: ticket.ticket_status,
    qrCodeDataUrl
  };
}

async function revokeTicketByAdmin(adminApp, ticketId) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.TICKETS} WHERE ROWID = ${safeId(ticketId)} LIMIT 0, 1`
  );
  const ticket = unwrapZcql(rows, TABLES.TICKETS)[0];
  if (!ticket) {
    throw new AppError('Ticket not found', 404, 'TICKET_NOT_FOUND');
  }

  const ticketTable = adminApp.datastore().table(TABLES.TICKETS);
  return await ticketTable.updateRow({
    ROWID: String(ticket.ROWID),
    ticket_status: TICKET_STATUS.REVOKED
  });
}

module.exports = {
  getMyTickets,
  generateFreshTicketQr,
  revokeTicketByAdmin
};
