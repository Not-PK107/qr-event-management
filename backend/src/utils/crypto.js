const crypto = require('crypto');
const config = require('../config/env');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Generate a cryptographically secure random ticket token (no PII).
 */
function generateTicketToken() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Hash a ticket token using HMAC-SHA256 so raw tokens are never stored in Data Store.
 */
function hashTicketToken(rawToken) {
  return crypto
    .createHmac('sha256', config.ticketTokenSecret)
    .update(String(rawToken))
    .digest('hex');
}

/**
 * Hash a user password with scrypt and a random 16-byte salt.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored salt:hash string.
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !String(storedHash).includes(':')) return false;
  const [salt, keyHex] = String(storedHash).split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

/**
 * Create an HMAC-SHA256 signed session token.
 */
function signSessionToken(payload) {
  const data = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', config.ticketTokenSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

/**
 * Verify and decode an HMAC-SHA256 signed session token.
 */
function verifySessionToken(token) {
  if (!token || !String(token).includes('.')) return null;
  const [encoded, sig] = String(token).split('.');
  const expectedSig = crypto
    .createHmac('sha256', config.ticketTokenSecret)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

/**
 * Parse HTTP Cookie header into a key-value map.
 */
function parseCookies(cookieHeader = '') {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

module.exports = {
  SESSION_TTL_MS,
  generateTicketToken,
  hashTicketToken,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  parseCookies
};
