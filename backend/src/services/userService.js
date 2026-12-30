const crypto = require('crypto');
const { TABLES, ROLES } = require('../config/catalyst');
const { AppError, unwrapZcql, escapeZcql, formatDateTime, safeId } = require('../utils/zcql');
const { hashPassword, verifyPassword } = require('../utils/crypto');

function sanitizeProfile(profile) {
  if (!profile) return null;
  const { password_hash: _removed, ...safe } = profile;
  return safe;
}

async function findProfileByUserId(adminApp, userId) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.USER_PROFILES} WHERE user_id = '${escapeZcql(userId)}' LIMIT 0, 1`
  );
  return unwrapZcql(rows, TABLES.USER_PROFILES)[0] || null;
}

async function findProfileByEmail(adminApp, email) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.USER_PROFILES} WHERE email = '${escapeZcql(email.toLowerCase())}' LIMIT 0, 1`
  );
  return unwrapZcql(rows, TABLES.USER_PROFILES)[0] || null;
}

async function findProfileByRowId(adminApp, rowId) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT * FROM ${TABLES.USER_PROFILES} WHERE ROWID = ${safeId(rowId)} LIMIT 0, 1`
  );
  return unwrapZcql(rows, TABLES.USER_PROFILES)[0] || null;
}

async function signupWithPassword(adminApp, { name, email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await findProfileByEmail(adminApp, normalizedEmail);
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = hashPassword(password);
  const table = adminApp.datastore().table(TABLES.USER_PROFILES);

  const created = await table.insertRow({
    user_id: `local-${crypto.randomUUID()}`,
    name: String(name).trim(),
    email: normalizedEmail,
    role: ROLES.PARTICIPANT,
    status: 'ACTIVE',
    password_hash: passwordHash,
    created_at: formatDateTime(new Date())
  });

  return sanitizeProfile(created);
}

async function loginWithPassword(adminApp, { email, password }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const profile = await findProfileByEmail(adminApp, normalizedEmail);
  if (!profile || !profile.password_hash) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!verifyPassword(password, profile.password_hash)) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (profile.status !== 'ACTIVE') {
    throw new AppError('Account is inactive.', 403, 'ACCOUNT_INACTIVE');
  }

  return sanitizeProfile(profile);
}

async function syncOrCreateProfile(adminApp, catalystUser) {
  const userId = String(catalystUser.user_id || `catalyst-${catalystUser.email_id || Date.now()}`);
  const email = String(catalystUser.email_id || '').trim().toLowerCase();
  const fullName =
    [catalystUser.first_name, catalystUser.last_name].filter(Boolean).join(' ').trim() ||
    email.split('@')[0] ||
    'User';

  let profile = await findProfileByUserId(adminApp, userId);
  if (!profile && email) {
    profile = await findProfileByEmail(adminApp, email);
  }

  if (profile) {
    const updateData = { ROWID: String(profile.ROWID) };
    if (!profile.user_id || profile.user_id !== userId) {
      updateData.user_id = userId;
      if (fullName) {
        updateData.name = fullName;
      }
    } else if (!profile.name && fullName) {
      updateData.name = fullName;
    }
    if (Object.keys(updateData).length > 1) {
      profile = await adminApp.datastore().table(TABLES.USER_PROFILES).updateRow(updateData);
    }
    if (profile.status !== 'ACTIVE') {
      throw new AppError('Account is inactive.', 403, 'ACCOUNT_INACTIVE');
    }
    return sanitizeProfile(profile);
  }

  const table = adminApp.datastore().table(TABLES.USER_PROFILES);
  const created = await table.insertRow({
    user_id: userId,
    name: fullName,
    email,
    role: ROLES.PARTICIPANT,
    status: 'ACTIVE',
    created_at: formatDateTime(new Date())
  });

  return sanitizeProfile(created);
}

async function updateOwnProfile(adminApp, userRowId, { name }) {
  const table = adminApp.datastore().table(TABLES.USER_PROFILES);
  const updated = await table.updateRow({
    ROWID: String(safeId(userRowId)),
    name: String(name).trim()
  });
  return sanitizeProfile(updated);
}

async function syncOrCreateZohoUser(adminApp, { zuid, email, name }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new AppError('Zoho account did not return an email address', 400, 'ZOHO_EMAIL_MISSING');
  }

  const userId = `zoho-${zuid || normalizedEmail}`;
  let profile = await findProfileByEmail(adminApp, normalizedEmail);

  if (profile) {
    if (!profile.user_id) {
      profile = await adminApp.datastore().table(TABLES.USER_PROFILES).updateRow({
        ROWID: String(profile.ROWID),
        user_id: userId
      });
    }
    if (profile.status !== 'ACTIVE') {
      throw new AppError('Account is inactive.', 403, 'ACCOUNT_INACTIVE');
    }
    return sanitizeProfile(profile);
  }

  const created = await adminApp.datastore().table(TABLES.USER_PROFILES).insertRow({
    user_id: userId,
    name: String(name || normalizedEmail.split('@')[0]).trim(),
    email: normalizedEmail,
    role: ROLES.PARTICIPANT,
    status: 'ACTIVE',
    created_at: formatDateTime(new Date())
  });

  return sanitizeProfile(created);
}

module.exports = {
  sanitizeProfile,
  findProfileByUserId,
  findProfileByEmail,
  findProfileByRowId,
  signupWithPassword,
  loginWithPassword,
  syncOrCreateZohoUser,
  syncOrCreateProfile,
  updateOwnProfile
};
