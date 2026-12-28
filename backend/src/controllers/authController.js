const config = require('../config/env');
const { getAdminCatalystApp } = require('../config/catalyst');
const { AppError } = require('../utils/zcql');
const { SESSION_TTL_MS, signSessionToken } = require('../utils/crypto');
const { SESSION_COOKIE_NAME } = require('../middleware/auth');
const userService = require('../services/userService');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

function setSessionCookie(res, user) {
  const token = signSessionToken({ uid: String(user.ROWID), role: user.role });
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.nodeEnv === 'production',
    maxAge: SESSION_TTL_MS,
    path: '/'
  });
}

async function signup(req, res, next) {
  try {
    let adminApp;
    try {
      adminApp = getAdminCatalystApp(req);
    } catch (_) {
      return next(
        new AppError(
          'Catalyst project context missing. Run via `catalyst serve` or deploy to AppSail.',
          503,
          'CATALYST_CONTEXT_MISSING'
        )
      );
    }

    const user = await userService.signupWithPassword(adminApp, {
      name: req.body.name,
      email: req.body.email,
      password: req.body.password,
      accountType: req.body.account_type,
      adminPasskey: req.body.admin_passkey
    });
    setSessionCookie(res, user);
    return sendSuccess(res, user, 'Account created', 201);
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    let adminApp;
    try {
      adminApp = getAdminCatalystApp(req);
    } catch (_) {
      return next(
        new AppError(
          'Catalyst project context missing. Run via `catalyst serve` or deploy to AppSail.',
          503,
          'CATALYST_CONTEXT_MISSING'
        )
      );
    }

    const user = await userService.loginWithPassword(adminApp, {
      email: req.body.email,
      password: req.body.password,
      accountType: req.body.account_type,
      adminPasskey: req.body.admin_passkey
    });
    setSessionCookie(res, user);
    return sendSuccess(res, user, 'Logged in');
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res) {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  return sendSuccess(res, null, 'Logged out');
}

async function getMe(req, res, next) {
  try {
    return sendSuccess(res, req.user, 'Profile fetched');
  } catch (err) {
    return next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const updated = await userService.updateOwnProfile(req.adminApp, req.user.ROWID, {
      name: req.body.name
    });
    return sendSuccess(res, updated, 'Profile updated');
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
    const { items, total } = await userService.listUsers(req.adminApp, {
      role: req.query.role,
      search: req.query.search,
      page,
      limit
    });
    return sendPaginated(res, items, { page, limit, total }, 'Users fetched');
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const updated = await userService.updateUserByAdmin(
      req.adminApp,
      req.params.id,
      { role: req.body.role, status: req.body.status },
      req.user
    );
    return sendSuccess(res, updated, 'User updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  signup,
  login,
  logout,
  getMe,
  updateMe,
  listUsers,
  updateUser
};
