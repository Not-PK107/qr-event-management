const config = require('../config/env');
const { getAdminCatalystApp } = require('../config/catalyst');
const { AppError } = require('../utils/zcql');
const { SESSION_TTL_MS, signSessionToken, verifySessionToken } = require('../utils/crypto');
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

async function verifyAdminPasskey(req, res, next) {
  try {
    const updated = await userService.elevateToAdminWithPasskey(
      req.adminApp,
      req.user.ROWID,
      req.body.admin_passkey
    );
    setSessionCookie(res, updated);
    return sendSuccess(res, updated, 'Admin access verified');
  } catch (err) {
    return next(err);
  }
}

async function startZohoOAuth(req, res, next) {
  try {
    if (!config.zoho.clientId || !config.zoho.clientSecret) {
      return res.redirect(
        `${config.frontendUrl}/login?error=${encodeURIComponent('Zoho OAuth is not configured yet. Set ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET in backend/.env.')}`
      );
    }

    const accountType = req.query.account_type === 'ADMIN' ? 'ADMIN' : 'PARTICIPANT';
    if (accountType === 'ADMIN') {
      const provided = String(req.query.admin_passkey || '');
      if (!config.adminPasskey || provided !== config.adminPasskey) {
        return res.redirect(
          `${config.frontendUrl}/login?error=${encodeURIComponent('Invalid admin passkey')}`
        );
      }
    }

    const state = signSessionToken({ accountType });
    const params = new URLSearchParams({
      scope: 'AaaServer.profile.READ',
      client_id: config.zoho.clientId,
      response_type: 'code',
      access_type: 'online',
      redirect_uri: config.zoho.redirectUri,
      state,
      prompt: 'consent'
    });

    return res.redirect(`${config.zoho.accountsDomain}/oauth/v2/auth?${params.toString()}`);
  } catch (err) {
    return next(err);
  }
}

async function handleZohoOAuthCallback(req, res) {
  try {
    const { code, state, error } = req.query;
    if (error || !code) {
      return res.redirect(
        `${config.frontendUrl}/login?error=${encodeURIComponent(error || 'Zoho login cancelled')}`
      );
    }

    const parsedState = verifySessionToken(state);
    if (!parsedState) {
      return res.redirect(
        `${config.frontendUrl}/login?error=${encodeURIComponent('Invalid or expired Zoho OAuth state')}`
      );
    }

    const tokenRes = await fetch(`${config.zoho.accountsDomain}/oauth/v2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: config.zoho.clientId,
        client_secret: config.zoho.clientSecret,
        redirect_uri: config.zoho.redirectUri,
        code: String(code)
      }).toString()
    });
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      return res.redirect(
        `${config.frontendUrl}/login?error=${encodeURIComponent(tokenData.error || 'Failed to exchange Zoho OAuth code')}`
      );
    }

    const userInfoRes = await fetch(`${config.zoho.accountsDomain}/oauth/user/info`, {
      headers: { Authorization: `Zoho-oauthtoken ${tokenData.access_token}` }
    });
    const userInfo = await userInfoRes.json();
    const fullName = [userInfo.First_Name, userInfo.Last_Name].filter(Boolean).join(' ').trim();

    const adminApp = getAdminCatalystApp(req);
    const user = await userService.syncOrCreateZohoUser(adminApp, {
      zuid: userInfo.ZUID,
      email: userInfo.Email,
      name: fullName || userInfo.Display_Name,
      accountType: parsedState.accountType
    });

    setSessionCookie(res, user);

    const dest =
      user.role === 'ADMIN'
        ? '/admin/dashboard'
        : user.role === 'STAFF'
          ? '/staff/events'
          : '/participant/dashboard';
    return res.redirect(`${config.frontendUrl}${dest}`);
  } catch (err) {
    return res.redirect(
      `${config.frontendUrl}/login?error=${encodeURIComponent(err.message || 'Zoho login failed')}`
    );
  }
}

module.exports = {
  signup,
  login,
  logout,
  startZohoOAuth,
  handleZohoOAuthCallback,
  verifyAdminPasskey,
  getMe,
  updateMe,
  listUsers,
  updateUser
};
