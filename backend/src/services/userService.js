const crypto = require('crypto');
const config = require('../config/env');
const { TABLES, ROLES } = require('../config/catalyst');
const { AppError, unwrapZcql, extractCount, escapeZcql, formatDateTime, safeId } = require('../utils/zcql');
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

async function countAdmins(adminApp) {
  const zcql = adminApp.zcql();
  const rows = await zcql.executeZCQLQuery(
    `SELECT COUNT(ROWID) AS total FROM ${TABLES.USER_PROFILES} WHERE role = '${ROLES.ADMIN}'`
  );
  return extractCount(rows, TABLES.USER_PROFILES);
}

async function resolveInitialRole(adminApp, email) {
  if (email && config.adminBootstrapEmails.includes(email.toLowerCase())) {
    return ROLES.ADMIN;
  }
  if (config.adminBootstrapEmails.length === 0) {
    const adminCount = await countAdmins(adminApp);
    if (adminCount === 0) return ROLES.ADMIN;
  }
  return ROLES.PARTICIPANT;
}

function verifyAdminPasskey(provided) {
  if (!config.adminPasskey) {
    throw new AppError('Admin passkey is not configured on the server', 503, 'PASSKEY_NOT_CONFIGURED');
  }
  const a = Buffer.from(String(provided || ''));
  const b = Buffer.from(String(config.adminPasskey));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError('Invalid admin passkey', 403, 'INVALID_ADMIN_PASSKEY');
  }
}

async function signupWithPassword(adminApp, { name, email, password, accountType, adminPasskey }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await findProfileByEmail(adminApp, normalizedEmail);
  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  let assignedRole;
  if (accountType === 'ADMIN') {
    verifyAdminPasskey(adminPasskey);
    assignedRole = ROLES.ADMIN;
  } else {
    assignedRole = await resolveInitialRole(adminApp, normalizedEmail);
  }
  const passwordHash = hashPassword(password);
  const table = adminApp.datastore().table(TABLES.USER_PROFILES);

  const created = await table.insertRow({
    user_id: `local-${crypto.randomUUID()}`,
    name: String(name).trim(),
    email: normalizedEmail,
    role: assignedRole,
    status: 'ACTIVE',
    password_hash: passwordHash,
    created_at: formatDateTime(new Date())
  });

  return sanitizeProfile(created);
}

async function loginWithPassword(adminApp, { email, password, accountType, adminPasskey }) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const profile = await findProfileByEmail(adminApp, normalizedEmail);
  if (!profile || !profile.password_hash) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!verifyPassword(password, profile.password_hash)) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (profile.status !== 'ACTIVE') {
    throw new AppError('Account is inactive. Contact an administrator.', 403, 'ACCOUNT_INACTIVE');
  }

  if (accountType === 'ADMIN') {
    verifyAdminPasskey(adminPasskey);
    if (profile.role !== ROLES.ADMIN) {
      throw new AppError('This account does not have Admin privileges', 403, 'NOT_AN_ADMIN');
    }
  }

  return sanitizeProfile(profile);
}

/**
 * Resolve or provision a USER_PROFILES record for an authenticated Catalyst user.
 * Never trusts role information supplied by the frontend.
 */
async function syncOrCreateProfile(adminApp, catalystUser) {
  const userId = String(catalystUser.user_id);
  const email = String(catalystUser.email_id || '').trim().toLowerCase();
  const fullName =
    [catalystUser.first_name, catalystUser.last_name].filter(Boolean).join(' ').trim() ||
    email.split('@')[0] ||
    'User';

  let profile = await findProfileByUserId(adminApp, userId);
  if (profile) return sanitizeProfile(profile);

  if (email) {
    profile = await findProfileByEmail(adminApp, email);
    if (profile) {
      const table = adminApp.datastore().table(TABLES.USER_PROFILES);
      const updated = await table.updateRow({
        ROWID: profile.ROWID,
        user_id: userId,
        name: profile.name || fullName
      });
      return sanitizeProfile(updated);
    }
  }

  const assignedRole = await resolveInitialRole(adminApp, email);
  const table = adminApp.datastore().table(TABLES.USER_PROFILES);
  const created = await table.insertRow({
    user_id: userId,
    name: fullName,
    email,
    role: assignedRole,
    status: 'ACTIVE',
    created_at: formatDateTime(new Date())
  });

  return sanitizeProfile(created);
}

async function listUsers(adminApp, { role, search, page = 1, limit = 20 }) {
  const zcql = adminApp.zcql();
  const conditions = [];
  if (role) {
    conditions.push(`role = '${escapeZcql(role)}'`);
  }
  if (search) {
    const term = escapeZcql(search);
    conditions.push(`(name LIKE '%${term}%' OR email LIKE '%${term}%')`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (page - 1) * limit;

  const [countRes, rowsRes] = await Promise.all([
    zcql.executeZCQLQuery(`SELECT COUNT(ROWID) AS total FROM ${TABLES.USER_PROFILES} ${whereClause}`),
    zcql.executeZCQLQuery(
      `SELECT ROWID, user_id, name, email, role, status, created_at FROM ${TABLES.USER_PROFILES} ${whereClause} ORDER BY CREATEDTIME DESC LIMIT ${offset}, ${limit}`
    )
  ]);

  const total = extractCount(countRes, TABLES.USER_PROFILES);
  const items = unwrapZcql(rowsRes, TABLES.USER_PROFILES).map(sanitizeProfile);

  return { items, total };
}

async function updateOwnProfile(adminApp, profileRowId, { name }) {
  const table = adminApp.datastore().table(TABLES.USER_PROFILES);
  const updated = await table.updateRow({
    ROWID: String(profileRowId),
    name: String(name).trim()
  });
  return sanitizeProfile(updated);
}

async function updateUserByAdmin(adminApp, targetRowId, { role, status }, actorProfile) {
  const target = await findProfileByRowId(adminApp, targetRowId);
  if (!target) {
    throw new AppError('User profile not found', 404, 'USER_NOT_FOUND');
  }

  if (String(target.ROWID) === String(actorProfile.ROWID) && role && role !== ROLES.ADMIN) {
    throw new AppError('Administrators cannot demote themselves', 400, 'SELF_DEMOTION_FORBIDDEN');
  }

  const payload = { ROWID: String(target.ROWID) };
  if (role) payload.role = role;
  if (status) payload.status = status;

  const table = adminApp.datastore().table(TABLES.USER_PROFILES);
  const updated = await table.updateRow(payload);
  return sanitizeProfile(updated);
}

async function elevateToAdminWithPasskey(adminApp, profileRowId, adminPasskey) {
  verifyAdminPasskey(adminPasskey);
  const table = adminApp.datastore().table(TABLES.USER_PROFILES);
  const updated = await table.updateRow({
    ROWID: String(profileRowId),
    role: ROLES.ADMIN
  });
  return sanitizeProfile(updated);
}

async function syncOrCreateZohoUser(adminApp, { zuid, email, name, accountType }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new AppError('Zoho account did not return an email address', 400, 'ZOHO_EMAIL_MISSING');
  }

  const userId = `zoho-${zuid || normalizedEmail}`;
  let profile = await findProfileByEmail(adminApp, normalizedEmail);

  if (profile) {
    const updateData = { ROWID: String(profile.ROWID) };
    if (accountType === 'ADMIN' && profile.role !== ROLES.ADMIN) {
      updateData.role = ROLES.ADMIN;
    }
    if (!profile.user_id) {
      updateData.user_id = userId;
    }
    if (Object.keys(updateData).length > 1) {
      profile = await adminApp.datastore().table(TABLES.USER_PROFILES).updateRow(updateData);
    }
    if (profile.status !== 'ACTIVE') {
      throw new AppError('Account is inactive. Contact an administrator.', 403, 'ACCOUNT_INACTIVE');
    }
    return sanitizeProfile(profile);
  }

  const assignedRole =
    accountType === 'ADMIN' ? ROLES.ADMIN : await resolveInitialRole(adminApp, normalizedEmail);

  const created = await adminApp.datastore().table(TABLES.USER_PROFILES).insertRow({
    user_id: userId,
    name: String(name || normalizedEmail.split('@')[0]).trim(),
    email: normalizedEmail,
    role: assignedRole,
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
  elevateToAdminWithPasskey,
  syncOrCreateZohoUser,
  syncOrCreateProfile,
  listUsers,
  updateOwnProfile,
  updateUserByAdmin
};
