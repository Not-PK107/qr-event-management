const { TABLES, EVENT_STATUS, REGISTRATION_STATUS } = require('../config/catalyst');
const { AppError, unwrapZcql, extractCount, escapeZcql, formatDateTime, parseDateTime, safeId, fetchAllZcql } = require('../utils/zcql');
const storageService = require('./storageService');

async function getConfirmedCountForEvent(adminApp, eventId) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT COUNT(ROWID) AS total FROM ${TABLES.REGISTRATIONS} WHERE event_id = ${safeId(eventId)} AND registration_status = '${REGISTRATION_STATUS.CONFIRMED}'`
  );
  return extractCount(rows, TABLES.REGISTRATIONS);
}

async function listEvents(adminApp, { status, category, search, page = 1, limit = 20, includeAll = false }) {
  const zcql = adminApp.zcql();
  const conditions = [];

  if (!includeAll) {
    conditions.push(`status = '${EVENT_STATUS.PUBLISHED}'`);
  } else if (status) {
    conditions.push(`status = '${escapeZcql(status)}'`);
  }

  if (category) {
    conditions.push(`category = '${escapeZcql(category)}'`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  let events;
  let total;

  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    const allRows = await fetchAllZcql(
      zcql,
      `SELECT * FROM ${TABLES.EVENTS} ${whereClause} ORDER BY start_datetime ASC`,
      TABLES.EVENTS
    );
    const matched = allRows.filter((ev) =>
      [ev.event_name, ev.venue, ev.description, ev.category]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
    total = matched.length;
    const offset = (page - 1) * limit;
    events = matched.slice(offset, offset + limit);
  } else {
    const offset = (page - 1) * limit;
    const [countRes, rowsRes] = await Promise.all([
      zcql.executeZCQLQuery(`SELECT COUNT(ROWID) AS total FROM ${TABLES.EVENTS} ${whereClause}`),
      zcql.executeZCQLQuery(
        `SELECT * FROM ${TABLES.EVENTS} ${whereClause} ORDER BY start_datetime ASC LIMIT ${offset}, ${limit}`
      )
    ]);
    total = extractCount(countRes, TABLES.EVENTS);
    events = unwrapZcql(rowsRes, TABLES.EVENTS);
  }

  const enriched = await Promise.all(
    events.map(async (ev) => {
      const registeredCount = await getConfirmedCountForEvent(adminApp, ev.ROWID);
      const capacity = Number(ev.capacity || 0);
      return {
        ...ev,
        registered_count: registeredCount,
        remaining_seats: Math.max(0, capacity - registeredCount)
      };
    })
  );

  return { items: enriched, total };
}

async function getEventById(adminApp, eventId, { includeAll = false } = {}) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.EVENTS} WHERE ROWID = ${safeId(eventId)} LIMIT 0, 1`
  );
  const event = unwrapZcql(rows, TABLES.EVENTS)[0];
  if (!event) {
    throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
  }
  if (!includeAll && event.status !== EVENT_STATUS.PUBLISHED) {
    throw new AppError('Event is not publicly available', 404, 'EVENT_NOT_FOUND');
  }

  const registeredCount = await getConfirmedCountForEvent(adminApp, event.ROWID);
  const capacity = Number(event.capacity || 0);

  return {
    ...event,
    registered_count: registeredCount,
    remaining_seats: Math.max(0, capacity - registeredCount)
  };
}

function validateEventDates({ start_datetime, end_datetime, registration_deadline }) {
  const start = parseDateTime(start_datetime);
  const end = parseDateTime(end_datetime);
  const deadline = parseDateTime(registration_deadline);

  if (!start || !end || !deadline) {
    throw new AppError('Invalid event dates provided', 400, 'INVALID_DATES');
  }
  if (end <= start) {
    throw new AppError('Event end time must be after start time', 400, 'INVALID_DATE_RANGE');
  }
  if (deadline > end) {
    throw new AppError('Registration deadline cannot be after event end time', 400, 'INVALID_DEADLINE');
  }
}

async function createEvent(adminApp, payload, organizerRowId) {
  validateEventDates(payload);

  const table = adminApp.datastore().table(TABLES.EVENTS);
  const created = await table.insertRow({
    organizer_id: String(organizerRowId),
    event_name: payload.event_name.trim(),
    description: payload.description || '',
    category: payload.category.trim(),
    venue: payload.venue.trim(),
    start_datetime: formatDateTime(payload.start_datetime),
    end_datetime: formatDateTime(payload.end_datetime),
    registration_deadline: formatDateTime(payload.registration_deadline),
    capacity: Number(payload.capacity),
    poster_key: payload.poster_key || '',
    status: payload.status || EVENT_STATUS.DRAFT,
    created_at: formatDateTime(new Date())
  });

  return {
    ...created,
    registered_count: 0,
    remaining_seats: Number(created.capacity || 0)
  };
}

async function updateEvent(adminApp, eventId, payload) {
  const existing = await getEventById(adminApp, eventId, { includeAll: true });

  const mergedDates = {
    start_datetime: payload.start_datetime || existing.start_datetime,
    end_datetime: payload.end_datetime || existing.end_datetime,
    registration_deadline: payload.registration_deadline || existing.registration_deadline
  };
  validateEventDates(mergedDates);

  const updateData = { ROWID: String(existing.ROWID) };
  if (payload.event_name !== undefined) updateData.event_name = payload.event_name.trim();
  if (payload.description !== undefined) updateData.description = payload.description;
  if (payload.category !== undefined) updateData.category = payload.category.trim();
  if (payload.venue !== undefined) updateData.venue = payload.venue.trim();
  if (payload.start_datetime !== undefined) updateData.start_datetime = formatDateTime(payload.start_datetime);
  if (payload.end_datetime !== undefined) updateData.end_datetime = formatDateTime(payload.end_datetime);
  if (payload.registration_deadline !== undefined) {
    updateData.registration_deadline = formatDateTime(payload.registration_deadline);
  }
  if (payload.capacity !== undefined) updateData.capacity = Number(payload.capacity);
  if (payload.status !== undefined) updateData.status = payload.status;

  const table = adminApp.datastore().table(TABLES.EVENTS);
  await table.updateRow(updateData);
  return await getEventById(adminApp, existing.ROWID, { includeAll: true });
}

async function uploadPoster(adminApp, eventId, file) {
  const existing = await getEventById(adminApp, eventId, { includeAll: true });
  const newKey = await storageService.uploadEventPoster(adminApp, existing.ROWID, file);

  const table = adminApp.datastore().table(TABLES.EVENTS);
  await table.updateRow({
    ROWID: String(existing.ROWID),
    poster_key: newKey
  });

  if (existing.poster_key && existing.poster_key !== newKey) {
    await storageService.deletePoster(adminApp, existing.poster_key);
  }

  return await getEventById(adminApp, existing.ROWID, { includeAll: true });
}

module.exports = {
  getConfirmedCountForEvent,
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  uploadPoster
};
