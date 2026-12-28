const {
  TABLES,
  ROLES,
  TICKET_STATUS,
  CHECKIN_STATUS
} = require('../config/catalyst');
const { AppError, unwrapZcql, extractCount, escapeZcql, formatDateTime, safeId } = require('../utils/zcql');
const { hashTicketToken } = require('../utils/crypto');
const { withLock } = require('../utils/mutex');

async function isStaffAssignedToEvent(adminApp, eventId, userRowId) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT ROWID FROM ${TABLES.EVENT_STAFF} WHERE event_id = ${safeId(eventId)} AND user_id = ${safeId(userRowId)} AND status = 'ACTIVE' LIMIT 0, 1`
  );
  return unwrapZcql(rows, TABLES.EVENT_STAFF).length > 0;
}

async function assignStaff(adminApp, { eventId, userId, assignedByRowId }) {
  const zcql = adminApp.zcql();

  const [evRows, userRows] = await Promise.all([
    zcql.executeZCQLQuery(`SELECT ROWID FROM ${TABLES.EVENTS} WHERE ROWID = ${safeId(eventId)} LIMIT 0, 1`),
    zcql.executeZCQLQuery(`SELECT * FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(userId)} LIMIT 0, 1`)
  ]);

  if (unwrapZcql(evRows, TABLES.EVENTS).length === 0) {
    throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
  }
  const targetUser = unwrapZcql(userRows, TABLES.USER_PROFILES)[0];
  if (!targetUser) {
    throw new AppError('User profile not found', 404, 'USER_NOT_FOUND');
  }

  // Upgrade PARTICIPANT to STAFF automatically when assigned (preserve ADMIN)
  if (targetUser.role === ROLES.PARTICIPANT) {
    await adminApp.datastore().table(TABLES.USER_PROFILES).updateRow({
      ROWID: String(targetUser.ROWID),
      role: ROLES.STAFF
    });
  }

  const existingRows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.EVENT_STAFF} WHERE event_id = ${safeId(eventId)} AND user_id = ${safeId(userId)} LIMIT 0, 1`
  );
  const existing = unwrapZcql(existingRows, TABLES.EVENT_STAFF)[0];
  const staffTable = adminApp.datastore().table(TABLES.EVENT_STAFF);

  if (existing) {
    if (existing.status === 'ACTIVE') {
      return existing;
    }
    return await staffTable.updateRow({
      ROWID: String(existing.ROWID),
      status: 'ACTIVE',
      assigned_by: String(assignedByRowId),
      assigned_at: formatDateTime(new Date())
    });
  }

  return await staffTable.insertRow({
    event_id: String(eventId),
    user_id: String(userId),
    assigned_by: String(assignedByRowId),
    status: 'ACTIVE',
    assigned_at: formatDateTime(new Date())
  });
}

async function removeStaff(adminApp, assignmentId) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.EVENT_STAFF} WHERE ROWID = ${safeId(assignmentId)} LIMIT 0, 1`
  );
  const existing = unwrapZcql(rows, TABLES.EVENT_STAFF)[0];
  if (!existing) {
    throw new AppError('Staff assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');
  }

  return await adminApp.datastore().table(TABLES.EVENT_STAFF).updateRow({
    ROWID: String(existing.ROWID),
    status: 'INACTIVE'
  });
}

async function listEventStaff(adminApp, eventId) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.EVENT_STAFF} WHERE event_id = ${safeId(eventId)} AND status = 'ACTIVE' ORDER BY assigned_at DESC`
  );
  const assignments = unwrapZcql(rows, TABLES.EVENT_STAFF);

  return await Promise.all(
    assignments.map(async (item) => {
      const userRows = await zcql.executeZCQLQuery(
        `SELECT ROWID, name, email, role, status FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(item.user_id)} LIMIT 0, 1`
      );
      return {
        ...item,
        staff: unwrapZcql(userRows, TABLES.USER_PROFILES)[0] || null
      };
    })
  );
}

async function listAssignedEvents(adminApp, user) {
  const zcql = adminApp.zcql();
  if (user.role === ROLES.ADMIN) {
    const rows = await zcql.executeZCQLQuery(
      `SELECT * FROM ${TABLES.EVENTS} ORDER BY start_datetime ASC LIMIT 0, 100`
    );
    return unwrapZcql(rows, TABLES.EVENTS);
  }

  const assignRows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.EVENT_STAFF} WHERE user_id = ${safeId(user.ROWID)} AND status = 'ACTIVE'`
  );
  const assignments = unwrapZcql(assignRows, TABLES.EVENT_STAFF);

  const events = await Promise.all(
    assignments.map(async (a) => {
      const evRows = await zcql.executeZCQLQuery(
        `SELECT * FROM ${TABLES.EVENTS} WHERE ROWID = ${safeId(a.event_id)} LIMIT 0, 1`
      );
      return unwrapZcql(evRows, TABLES.EVENTS)[0] || null;
    })
  );
  return events.filter(Boolean);
}

function parseQrToken(qrPayload) {
  if (!qrPayload) return null;
  const raw = String(qrPayload).trim();
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      return parsed.t || parsed.token || null;
    } catch (_) {
      return null;
    }
  }
  return raw;
}

async function verifyQrAndCheckIn(adminApp, { qrPayload, ticketId, eventId, staffUser }) {
  if (staffUser.role !== ROLES.ADMIN) {
    const assigned = await isStaffAssignedToEvent(adminApp, eventId, staffUser.ROWID);
    if (!assigned) {
      throw new AppError('You are not assigned to check in attendees for this event', 403, 'STAFF_NOT_ASSIGNED');
    }
  }

  let lookupClause;
  let lockKey;
  if (ticketId) {
    const cleanTicketId = safeId(ticketId);
    lookupClause = `ROWID = ${cleanTicketId}`;
    lockKey = `checkin:id:${cleanTicketId}`;
  } else {
    const rawToken = parseQrToken(qrPayload);
    if (!rawToken) {
      throw new AppError('Invalid QR code payload', 400, 'INVALID_QR');
    }
    const tokenHash = hashTicketToken(rawToken);
    lookupClause = `token_hash = '${escapeZcql(tokenHash)}'`;
    lockKey = `checkin:hash:${tokenHash}`;
  }

  return withLock(lockKey, async () => {
    const zcql = adminApp.zcql();
    const ticketRows = await zcql.executeZCQLQuery(
      `SELECT * FROM ${TABLES.TICKETS} WHERE ${lookupClause} LIMIT 0, 1`
    );
    const ticket = unwrapZcql(ticketRows, TABLES.TICKETS)[0];

    if (!ticket) {
      throw new AppError('Ticket not found or invalid QR code', 404, 'INVALID_TICKET');
    }

    if (String(ticket.event_id) !== String(eventId)) {
      throw new AppError('Ticket belongs to a different event', 400, 'EVENT_MISMATCH');
    }

    const nowStr = formatDateTime(new Date());
    const logTable = adminApp.datastore().table(TABLES.CHECKIN_LOGS);

    if (ticket.ticket_status === TICKET_STATUS.REVOKED) {
      await logTable.insertRow({
        ticket_id: String(ticket.ROWID),
        event_id: String(eventId),
        staff_id: String(staffUser.ROWID),
        checkin_status: CHECKIN_STATUS.REVOKED,
        scanned_at: nowStr
      });
      throw new AppError('Ticket has been revoked', 400, 'TICKET_REVOKED');
    }

    if (ticket.ticket_status === TICKET_STATUS.USED) {
      await logTable.insertRow({
        ticket_id: String(ticket.ROWID),
        event_id: String(eventId),
        staff_id: String(staffUser.ROWID),
        checkin_status: CHECKIN_STATUS.DUPLICATE,
        scanned_at: nowStr
      });
      throw new AppError(`Ticket already checked in at ${ticket.checked_in_at || 'earlier'}`, 409, 'DUPLICATE_CHECKIN');
    }

    const ticketTable = adminApp.datastore().table(TABLES.TICKETS);
    const updatedTicket = await ticketTable.updateRow({
      ROWID: String(ticket.ROWID),
      ticket_status: TICKET_STATUS.USED,
      checked_in_at: nowStr,
      checked_in_by: String(staffUser.ROWID)
    });

    const logEntry = await logTable.insertRow({
      ticket_id: String(ticket.ROWID),
      event_id: String(eventId),
      staff_id: String(staffUser.ROWID),
      checkin_status: CHECKIN_STATUS.SUCCESS,
      scanned_at: nowStr
    });

    // Fetch participant info for staff display
    const regRows = await zcql.executeZCQLQuery(
      `SELECT * FROM ${TABLES.REGISTRATIONS} WHERE ROWID = ${safeId(ticket.registration_id)} LIMIT 0, 1`
    );
    const registration = unwrapZcql(regRows, TABLES.REGISTRATIONS)[0];
    let participant = null;
    if (registration) {
      const userRows = await zcql.executeZCQLQuery(
        `SELECT ROWID, name, email FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(registration.user_id)} LIMIT 0, 1`
      );
      participant = unwrapZcql(userRows, TABLES.USER_PROFILES)[0] || null;
    }

    return {
      status: CHECKIN_STATUS.SUCCESS,
      ticket: updatedTicket,
      log: logEntry,
      participant
    };
  });
}

async function listCheckinLogs(adminApp, { eventId, staffUser, page = 1, limit = 20 }) {
  if (staffUser.role !== ROLES.ADMIN) {
    const assigned = await isStaffAssignedToEvent(adminApp, eventId, staffUser.ROWID);
    if (!assigned) {
      throw new AppError('You are not assigned to this event', 403, 'STAFF_NOT_ASSIGNED');
    }
  }

  const zcql = adminApp.zcql();
  const offset = (page - 1) * limit;

  const [countRes, rowsRes] = await Promise.all([
    zcql.executeZCQLQuery(
      `SELECT COUNT(ROWID) AS total FROM ${TABLES.CHECKIN_LOGS} WHERE event_id = ${safeId(eventId)}`
    ),
    zcql.executeZCQLQuery(
      `SELECT * FROM ${TABLES.CHECKIN_LOGS} WHERE event_id = ${safeId(eventId)} ORDER BY scanned_at DESC LIMIT ${offset}, ${limit}`
    )
  ]);

  const total = extractCount(countRes, TABLES.CHECKIN_LOGS);
  const logs = unwrapZcql(rowsRes, TABLES.CHECKIN_LOGS);

  const items = await Promise.all(
    logs.map(async (log) => {
      const [ticketRes, staffRes] = await Promise.all([
        zcql.executeZCQLQuery(`SELECT ROWID, registration_id FROM ${TABLES.TICKETS} WHERE ROWID = ${safeId(log.ticket_id)} LIMIT 0, 1`),
        log.staff_id
          ? zcql.executeZCQLQuery(`SELECT ROWID, name, email FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(log.staff_id)} LIMIT 0, 1`)
          : Promise.resolve([])
      ]);

      const ticket = unwrapZcql(ticketRes, TABLES.TICKETS)[0];
      let participant = null;
      if (ticket?.registration_id) {
        const regRes = await zcql.executeZCQLQuery(
          `SELECT user_id FROM ${TABLES.REGISTRATIONS} WHERE ROWID = ${safeId(ticket.registration_id)} LIMIT 0, 1`
        );
        const reg = unwrapZcql(regRes, TABLES.REGISTRATIONS)[0];
        if (reg?.user_id) {
          const pRes = await zcql.executeZCQLQuery(
            `SELECT ROWID, name, email FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(reg.user_id)} LIMIT 0, 1`
          );
          participant = unwrapZcql(pRes, TABLES.USER_PROFILES)[0] || null;
        }
      }

      return {
        ...log,
        staff: unwrapZcql(staffRes, TABLES.USER_PROFILES)[0] || null,
        participant
      };
    })
  );

  return { items, total };
}

module.exports = {
  isStaffAssignedToEvent,
  assignStaff,
  removeStaff,
  listEventStaff,
  listAssignedEvents,
  verifyQrAndCheckIn,
  listCheckinLogs
};
