const catalyst = require('zcatalyst-sdk-node');

const TABLES = {
  USER_PROFILES: 'USER_PROFILES',
  EVENTS: 'EVENTS',
  EVENT_STAFF: 'EVENT_STAFF',
  REGISTRATIONS: 'REGISTRATIONS',
  TICKETS: 'TICKETS',
  CHECKIN_LOGS: 'CHECKIN_LOGS'
};

const ROLES = {
  ADMIN: 'ADMIN',
  PARTICIPANT: 'PARTICIPANT',
  STAFF: 'STAFF'
};

const EVENT_STATUS = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED'
};

const REGISTRATION_STATUS = {
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED'
};

const TICKET_STATUS = {
  ACTIVE: 'ACTIVE',
  USED: 'USED',
  REVOKED: 'REVOKED'
};

const CHECKIN_STATUS = {
  SUCCESS: 'SUCCESS',
  DUPLICATE: 'DUPLICATE',
  INVALID: 'INVALID',
  REVOKED: 'REVOKED'
};

/**
 * Initialize Catalyst SDK in user scope (for authentication identity verification).
 */
function getUserCatalystApp(req) {
  return catalyst.initialize(req);
}

/**
 * Initialize Catalyst SDK in admin scope (for Data Store, Stratus, Mail, User Management).
 */
function getAdminCatalystApp(req) {
  return catalyst.initialize(req, { scope: 'admin' });
}

module.exports = {
  TABLES,
  ROLES,
  EVENT_STATUS,
  REGISTRATION_STATUS,
  TICKET_STATUS,
  CHECKIN_STATUS,
  getUserCatalystApp,
  getAdminCatalystApp
};
