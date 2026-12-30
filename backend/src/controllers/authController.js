const config = require('../config/env');
const { getUserCatalystApp, getAdminCatalystApp } = require('../config/catalyst');
const { AppError } = require('../utils/zcql');
const { SESSION_TTL_MS, signSessionToken, verifySessionToken } = require('../utils/crypto');
const { SESSION_COOKIE_NAME } = require('../middleware/auth');
const userService = require('../services/userService');
const { sendSuccess } = require('../utils/response');

function setSessionCookie(res, user, req) {
  const token = signSessionToken({ uid: String(user.ROWID), role: user.role });
  const isHttps = req
    ? req.secure || req.headers['x-forwarded-proto'] === 'https'
    : config.nodeEnv === 'production';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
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
      password: req.body.password
    });
    setSessionCookie(res, user, req);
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
      password: req.body.password
    });
    setSessionCookie(res, user, req);
    return sendSuccess(res, user, 'Logged in');
  } catch (err) {
    return next(err);
  }
}

async function logout(_req, res) {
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

async function startZohoOAuth(_req, res, next) {
  try {
    if (!config.zoho.clientId || !config.zoho.clientSecret) {
      return res.redirect(
        `${config.frontendUrl}/login?error=${encodeURIComponent('Zoho OAuth is not configured yet. Set ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET in backend/.env.')}`
      );
    }

    const state = signSessionToken({ provider: 'zoho' });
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
      name: fullName || userInfo.Display_Name
    });

    setSessionCookie(res, user, req);
    return res.redirect(`${config.frontendUrl}/participant/dashboard`);
  } catch (err) {
    return res.redirect(
      `${config.frontendUrl}/login?error=${encodeURIComponent(err.message || 'Zoho login failed')}`
    );
  }
}

async function catalystSync(req, res, next) {
  try {
    const adminApp = getAdminCatalystApp(req);
    let catalystUser = null;
    try {
      const userApp = getUserCatalystApp(req);
      catalystUser = await userApp.userManagement().getCurrentUser();
    } catch (_) {
      catalystUser = null;
    }

    if (!catalystUser || (!catalystUser.user_id && !catalystUser.email_id)) {
      const { user_id, email_id, email, first_name, last_name, name, zuid } = req.body || {};
      const resolvedEmail = String(email_id || email || '').trim().toLowerCase();
      if (resolvedEmail || user_id) {
        catalystUser = {
          user_id: user_id ? String(user_id) : `catalyst-${zuid || resolvedEmail}`,
          email_id: resolvedEmail,
          first_name: first_name || (name ? String(name).trim() : ''),
          last_name: last_name || ''
        };
      }
    }

    if (!catalystUser || (!catalystUser.user_id && !catalystUser.email_id)) {
      return next(new AppError('No authenticated Catalyst user found', 401, 'UNAUTHORIZED'));
    }

    const profile = await userService.syncOrCreateProfile(adminApp, catalystUser);
    setSessionCookie(res, profile, req);
    return sendSuccess(res, profile, 'Catalyst user synced');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  signup,
  login,
  logout,
  catalystSync,
  startZohoOAuth,
  handleZohoOAuthCallback,
  getMe,
  updateMe
};
