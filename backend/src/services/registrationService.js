const QRCode = require('qrcode');
const {
  TABLES,
  EVENT_STATUS,
  REGISTRATION_STATUS,
  TICKET_STATUS
} = require('../config/catalyst');
const { AppError, unwrapZcql, extractCount, formatDateTime, parseDateTime, safeId } = require('../utils/zcql');
const { generateTicketToken, hashTicketToken } = require('../utils/crypto');
const { withLock } = require('../utils/mutex');
const eventService = require('./eventService');
const mailService = require('./mailService');

function buildQrHtmlTable(payload) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const cell = 6;
  const totalPx = size * cell;
  let colsHtml = '';
  for (let i = 0; i < size; i += 1) {
    colsHtml += `<col width="${cell}" />`;
  }
  let rowsHtml = '';
  for (let r = 0; r < size; r += 1) {
    let cells = '';
    let c = 0;
    while (c < size) {
      const dark = Boolean(qr.modules.get(r, c));
      let span = 1;
      while (c + span < size && Boolean(qr.modules.get(r, c + span)) === dark) {
        span += 1;
      }
      const color = dark ? '#000000' : '#ffffff';
      const w = span * cell;
      cells +=
        span > 1
          ? `<td colspan="${span}" width="${w}" height="${cell}" bgcolor="${color}" style="width:${w}px;height:${cell}px;background:${color};padding:0;font-size:0;line-height:0;"></td>`
          : `<td width="${cell}" height="${cell}" bgcolor="${color}" style="width:${cell}px;height:${cell}px;background:${color};padding:0;font-size:0;line-height:0;"></td>`;
      c += span;
    }
    rowsHtml += `<tr>${cells}</tr>`;
  }
  return `<table role="presentation" width="${totalPx}" cellpadding="0" cellspacing="0" border="0" style="width:${totalPx}px;table-layout:fixed;border-collapse:collapse;border-spacing:0;margin:0 auto;background:#ffffff;border:12px solid #ffffff;"><colgroup>${colsHtml}</colgroup>${rowsHtml}</table>`;
}

async function buildQrDataUrl(rawToken, eventId) {
  const payload = JSON.stringify({ t: rawToken, e: String(eventId) });
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M'
  });
}

function sendRegistrationEmailAsync(adminApp, { rawToken, eventId, user, event, ticketId, qrCodeDataUrl }) {
  const payload = JSON.stringify({ t: rawToken, e: String(eventId) });
  const base64 = qrCodeDataUrl.split(',')[1] || '';
  const qrBuffer = base64 ? Buffer.from(base64, 'base64') : null;
  const qrHtmlTable = buildQrHtmlTable(payload);

  mailService
    .sendRegistrationConfirmation(adminApp, {
      toEmail: user.email,
      participantName: user.name,
      event,
      ticketId,
      qrCodeDataUrl,
      qrBuffer,
      qrHtmlTable
    })
    .catch((err) => {
      console.error('[Mail:Async] Failed to send registration email:', err?.message || err);
    });
}

async function registerForEvent(adminApp, { eventId, user }) {
  return withLock(`event-register:${eventId}`, async () => {
    const zcql = adminApp.zcql();
    const [event, existingRows] = await Promise.all([
      eventService.getEventById(adminApp, eventId, { includeAll: true }),
      zcql.executeZCQLQuery(
        `SELECT * FROM ${TABLES.REGISTRATIONS} WHERE event_id = ${safeId(eventId)} AND user_id = ${safeId(user.ROWID)} AND registration_status = '${REGISTRATION_STATUS.CONFIRMED}' LIMIT 0, 1`
      )
    ]);

    if (event.status !== EVENT_STATUS.PUBLISHED) {
      throw new AppError('Registration is only open for published events', 400, 'EVENT_NOT_PUBLISHED');
    }

    const deadline = parseDateTime(event.registration_deadline);
    if (deadline && new Date() > deadline) {
      throw new AppError('Registration deadline has passed', 400, 'DEADLINE_PASSED');
    }

    if (unwrapZcql(existingRows, TABLES.REGISTRATIONS).length > 0) {
      throw new AppError('You are already registered for this event', 409, 'DUPLICATE_REGISTRATION');
    }

    const confirmedCount =
      event.registered_count !== undefined
        ? Number(event.registered_count)
        : await eventService.getConfirmedCountForEvent(adminApp, eventId);
    if (confirmedCount >= Number(event.capacity)) {
      throw new AppError('Event has reached maximum capacity', 409, 'EVENT_FULL');
    }

    const nowStr = formatDateTime(new Date());
    const regTable = adminApp.datastore().table(TABLES.REGISTRATIONS);
    const registration = await regTable.insertRow({
      event_id: String(eventId),
      user_id: String(user.ROWID),
      registration_status: REGISTRATION_STATUS.CONFIRMED,
      registered_at: nowStr
    });

    // Post-insert capacity guard for multi-instance safety (Catalyst Data Store has no SQL transactions)
    const postInsertCount = await eventService.getConfirmedCountForEvent(adminApp, eventId);
    if (postInsertCount > Number(event.capacity)) {
      await regTable.deleteRow(registration.ROWID);
      throw new AppError('Event has reached maximum capacity', 409, 'EVENT_FULL');
    }

    const rawToken = generateTicketToken();
    const tokenHash = hashTicketToken(rawToken);
    const ticketTable = adminApp.datastore().table(TABLES.TICKETS);
    const ticket = await ticketTable.insertRow({
      registration_id: String(registration.ROWID),
      event_id: String(eventId),
      token_hash: tokenHash,
      ticket_status: TICKET_STATUS.ACTIVE,
      issued_at: nowStr
    });

    const qrCodeDataUrl = await buildQrDataUrl(rawToken, eventId);

    // Dispatch confirmation email asynchronously so registration returns immediately
    sendRegistrationEmailAsync(adminApp, {
      rawToken,
      eventId,
      user,
      event,
      ticketId: ticket.ROWID,
      qrCodeDataUrl
    });

    return {
      registration,
      ticket: {
        ROWID: ticket.ROWID,
        registration_id: ticket.registration_id,
        event_id: ticket.event_id,
        ticket_status: ticket.ticket_status,
        issued_at: ticket.issued_at
      },
      event: {
        ...event,
        registered_count: postInsertCount,
        remaining_seats: Math.max(0, Number(event.capacity || 0) - postInsertCount)
      },
      qrCodeDataUrl,
      emailStatus: { queued: true }
    };
  });
}

async function cancelRegistration(adminApp, registrationId, user, isAdmin = false) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.REGISTRATIONS} WHERE ROWID = ${safeId(registrationId)} LIMIT 0, 1`
  );
  const registration = unwrapZcql(rows, TABLES.REGISTRATIONS)[0];
  if (!registration) {
    throw new AppError('Registration not found', 404, 'REGISTRATION_NOT_FOUND');
  }

  if (!isAdmin && String(registration.user_id) !== String(user.ROWID)) {
    throw new AppError('You cannot cancel another user registration', 403, 'FORBIDDEN');
  }

  if (registration.registration_status === REGISTRATION_STATUS.CANCELLED) {
    return registration;
  }

  const regTable = adminApp.datastore().table(TABLES.REGISTRATIONS);
  const updated = await regTable.updateRow({
    ROWID: String(registration.ROWID),
    registration_status: REGISTRATION_STATUS.CANCELLED
  });

  const ticketRows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.TICKETS} WHERE registration_id = ${safeId(registration.ROWID)}`
  );
  const tickets = unwrapZcql(ticketRows, TABLES.TICKETS);
  const ticketTable = adminApp.datastore().table(TABLES.TICKETS);

  await Promise.all(
    tickets.map((t) =>
      ticketTable.updateRow({
        ROWID: String(t.ROWID),
        ticket_status: TICKET_STATUS.REVOKED
      })
    )
  );

  return updated;
}

async function listMyRegistrations(adminApp, userRowId, { page = 1, limit = 20 }) {
  const zcql = adminApp.zcql();
  const offset = (page - 1) * limit;

  const [countRes, rowsRes] = await Promise.all([
    zcql.executeZCQLQuery(
      `SELECT COUNT(ROWID) AS total FROM ${TABLES.REGISTRATIONS} WHERE user_id = ${safeId(userRowId)} AND registration_status = '${REGISTRATION_STATUS.CONFIRMED}'`
    ),
    zcql.executeZCQLQuery(
      `SELECT * FROM ${TABLES.REGISTRATIONS} WHERE user_id = ${safeId(userRowId)} AND registration_status = '${REGISTRATION_STATUS.CONFIRMED}' ORDER BY CREATEDTIME DESC LIMIT ${offset}, ${limit}`
    )
  ]);

  const total = extractCount(countRes, TABLES.REGISTRATIONS);
  const registrations = unwrapZcql(rowsRes, TABLES.REGISTRATIONS);

  const enriched = await Promise.all(
    registrations.map(async (reg) => {
      const [evRes, tkRes] = await Promise.all([
        zcql.executeZCQLQuery(`SELECT * FROM ${TABLES.EVENTS} WHERE ROWID = ${safeId(reg.event_id)} LIMIT 0, 1`),
        zcql.executeZCQLQuery(
          `SELECT ROWID, registration_id, event_id, ticket_status, issued_at, checked_in_at FROM ${TABLES.TICKETS} WHERE registration_id = ${safeId(reg.ROWID)} LIMIT 0, 1`
        )
      ]);
      return {
        ...reg,
        event: unwrapZcql(evRes, TABLES.EVENTS)[0] || null,
        ticket: unwrapZcql(tkRes, TABLES.TICKETS)[0] || null
      };
    })
  );

  return { items: enriched, total };
}

async function listEventRegistrations(adminApp, eventId, { status, page = 1, limit = 20 }) {
  const zcql = adminApp.zcql();
  const conditions = [`event_id = ${safeId(eventId)}`];
  if (status) {
    conditions.push(`registration_status = '${status}'`);
  }
  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const offset = (page - 1) * limit;

  const [countRes, rowsRes] = await Promise.all([
    zcql.executeZCQLQuery(`SELECT COUNT(ROWID) AS total FROM ${TABLES.REGISTRATIONS} ${whereClause}`),
    zcql.executeZCQLQuery(
      `SELECT * FROM ${TABLES.REGISTRATIONS} ${whereClause} ORDER BY CREATEDTIME DESC LIMIT ${offset}, ${limit}`
    )
  ]);

  const total = extractCount(countRes, TABLES.REGISTRATIONS);
  const registrations = unwrapZcql(rowsRes, TABLES.REGISTRATIONS);

  const enriched = await Promise.all(
    registrations.map(async (reg) => {
      const [userRes, tkRes] = await Promise.all([
        zcql.executeZCQLQuery(
          `SELECT ROWID, name, email, role, status FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(reg.user_id)} LIMIT 0, 1`
        ),
        zcql.executeZCQLQuery(
          `SELECT ROWID, ticket_status, issued_at, checked_in_at FROM ${TABLES.TICKETS} WHERE registration_id = ${safeId(reg.ROWID)} LIMIT 0, 1`
        )
      ]);
      return {
        ...reg,
        participant: unwrapZcql(userRes, TABLES.USER_PROFILES)[0] || null,
        ticket: unwrapZcql(tkRes, TABLES.TICKETS)[0] || null
      };
    })
  );

  return { items: enriched, total };
}

module.exports = {
  buildQrDataUrl,
  registerForEvent,
  cancelRegistration,
  listMyRegistrations,
  listEventRegistrations
};
