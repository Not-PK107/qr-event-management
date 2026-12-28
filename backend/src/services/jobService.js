const { TABLES, EVENT_STATUS, REGISTRATION_STATUS } = require('../config/catalyst');
const { unwrapZcql, formatDateTime, fetchAllZcql, safeId } = require('../utils/zcql');
const mailService = require('./mailService');

/**
 * Send reminder emails for PUBLISHED events starting within the next 24 hours.
 */
async function sendUpcomingEventReminders(adminApp) {
  const zcql = adminApp.zcql();
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const events = await fetchAllZcql(
    zcql,
    `SELECT * FROM ${TABLES.EVENTS} WHERE status = '${EVENT_STATUS.PUBLISHED}' AND start_datetime >= '${formatDateTime(now)}' AND start_datetime <= '${formatDateTime(in24Hours)}'`,
    TABLES.EVENTS
  );

  let emailsSent = 0;
  for (const event of events) {
    const registrations = await fetchAllZcql(
      zcql,
      `SELECT * FROM ${TABLES.REGISTRATIONS} WHERE event_id = ${safeId(event.ROWID)} AND registration_status = '${REGISTRATION_STATUS.CONFIRMED}'`,
      TABLES.REGISTRATIONS
    );

    for (const reg of registrations) {
      const userRows = await zcql.executeZCQLQuery(
        `SELECT name, email FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(reg.user_id)} LIMIT 0, 1`
      );
      const user = unwrapZcql(userRows, TABLES.USER_PROFILES)[0];
      if (user?.email) {
        const res = await mailService.sendEventReminder(adminApp, {
          toEmail: user.email,
          participantName: user.name,
          event
        });
        if (!res.skipped) emailsSent += 1;
      }
    }
  }

  return {
    upcoming_events: events.length,
    emails_sent: emailsSent
  };
}

module.exports = { sendUpcomingEventReminders };
