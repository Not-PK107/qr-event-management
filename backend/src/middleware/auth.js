const config = require('../config/env');
const { getUserCatalystApp, getAdminCatalystApp } = require('../config/catalyst');
const { AppError } = require('../utils/zcql');
const { parseCookies, verifySessionToken } = require('../utils/crypto');
const userService = require('../services/userService');

const SESSION_COOKIE_NAME = 'eventhub_session';

async function resolveSessionUser(req, adminApp) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken) {
    const decoded = verifySessionToken(rawToken);
    if (decoded?.uid) {
      const profile = await userService.findProfileByRowId(adminApp, decoded.uid);
      if (profile && profile.status === 'ACTIVE') {
        return userService.sanitizeProfile(profile);
      }
    }
  }

  const userApp = getUserCatalystApp(req);
  const catalystUser = await userApp.userManagement().getCurrentUser();
  if (catalystUser && catalystUser.user_id) {
    const profile = await userService.syncOrCreateProfile(adminApp, catalystUser);
    if (profile && profile.status === 'ACTIVE') {
      req.catalystUser = catalystUser;
      return profile;
    }
  }
  return null;
}

/**
 * Verify session cookie or Catalyst Authentication and attach USER_PROFILES record.
 */
async function authenticate(req, res, next) {
  try {
    const adminApp = getAdminCatalystApp(req);
    req.adminApp = adminApp;

    const profile = await resolveSessionUser(req, adminApp);
    if (!profile) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    req.user = profile;
    return next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    return next(new AppError('Invalid or expired authentication session', 401, 'UNAUTHORIZED'));
  }
}

/**
 * Attach user if authenticated, otherwise proceed as public guest.
 */
async function optionalAuthenticate(req, res, next) {
  try {
    req.adminApp = getAdminCatalystApp(req);
  } catch (_) {
    return next(
      new AppError(
        'Catalyst project context missing. Run the app using `catalyst serve` or deploy to Catalyst AppSail.',
        503,
        'CATALYST_CONTEXT_MISSING'
      )
    );
  }

  try {
    const profile = await resolveSessionUser(req, req.adminApp);
    if (profile) {
      req.user = profile;
    }
  } catch (_) {
    // Public guest request
  }
  return next();
}

/**
 * Role-based authorization middleware.
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions for this action', 403, 'FORBIDDEN'));
    }
    return next();
  };
}

/**
 * Protect Catalyst Job Scheduling endpoints with a shared secret header.
 */
function requireCronSecret(req, res, next) {
  const provided = req.headers['x-cron-secret'];
  if (!config.cronJobSecret || provided !== config.cronJobSecret) {
    return next(new AppError('Invalid or missing cron job secret', 401, 'UNAUTHORIZED_JOB'));
  }
  req.adminApp = getAdminCatalystApp(req);
  return next();
}

module.exports = {
  SESSION_COOKIE_NAME,
  authenticate,
  optionalAuthenticate,
  authorize,
  requireCronSecret
};
