const test = require('node:test');
const assert = require('node:assert/strict');

const {
  generateTicketToken,
  hashTicketToken,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  parseCookies
} = require('../src/utils/crypto');
const {
  unwrapZcql,
  extractCount,
  safeId,
  escapeZcql,
  parseDateTime,
  formatDateTime
} = require('../src/utils/zcql');
const { toCsv } = require('../src/utils/response');
const { withLock } = require('../src/utils/mutex');

test('ticket token generation and hashing produces unique deterministic hashes', () => {
  const token1 = generateTicketToken();
  const token2 = generateTicketToken();
  assert.notEqual(token1, token2);
  assert.equal(token1.length, 64);

  const hash1a = hashTicketToken(token1);
  const hash1b = hashTicketToken(token1);
  assert.equal(hash1a, hash1b);
  assert.notEqual(hash1a, token1);
});

test('password hashing and verification handles valid, wrong, and malformed hashes', () => {
  const stored = hashPassword('MySecretPass123');
  assert.equal(verifyPassword('MySecretPass123', stored), true);
  assert.equal(verifyPassword('WrongPass', stored), false);
  assert.equal(verifyPassword('MySecretPass123', 'invalid-hash'), false);
  assert.equal(verifyPassword('MySecretPass123', null), false);
});

test('session token signing and verification rejects tampering', () => {
  const token = signSessionToken({ uid: '108742000000080001', role: 'ADMIN' });
  const decoded = verifySessionToken(token);
  assert.equal(decoded.uid, '108742000000080001');
  assert.equal(decoded.role, 'ADMIN');

  const tampered = token.slice(0, -4) + 'xxxx';
  assert.equal(verifySessionToken(tampered), null);
  assert.equal(verifySessionToken('malformed'), null);
});

test('parseCookies parses cookie header cleanly', () => {
  const parsed = parseCookies('a=1; eventhub_session=abc%2E123; theme=dark');
  assert.deepEqual(parsed, {
    a: '1',
    eventhub_session: 'abc.123',
    theme: 'dark'
  });
  assert.deepEqual(parseCookies(''), {});
});

test('unwrapZcql and extractCount handle Catalyst ZCQL response shapes', () => {
  const raw = [
    { EVENTS: { ROWID: '1', event_name: 'Conf' } },
    { EVENTS: { ROWID: '2', event_name: 'Hack' } }
  ];
  assert.deepEqual(unwrapZcql(raw, 'EVENTS'), [
    { ROWID: '1', event_name: 'Conf' },
    { ROWID: '2', event_name: 'Hack' }
  ]);
  assert.equal(extractCount([{ REGISTRATIONS: { total: '4' } }], 'REGISTRATIONS'), 4);
  assert.equal(extractCount([{ REGISTRATIONS: { 'COUNT(ROWID)': '7' } }], 'REGISTRATIONS'), 7);
  assert.equal(extractCount([], 'REGISTRATIONS'), 0);
});

test('safeId preserves 18-digit 64-bit ROWIDs and rejects non-numeric input', () => {
  assert.equal(safeId('108742000000081002'), '108742000000081002');
  assert.equal(safeId('  108742000000081002  '), '108742000000081002');
  assert.throws(() => safeId('108742000000081002; DROP TABLE'), { code: 'INVALID_ID' });
  assert.throws(() => safeId('abc'), { code: 'INVALID_ID' });
});

test('escapeZcql escapes single quotes and backslashes', () => {
  assert.equal(escapeZcql("O'Reilly\\Test"), "O\\'Reilly\\\\Test");
});

test('parseDateTime and formatDateTime support datetime-local, DMY, and Catalyst formats', () => {
  const d1 = parseDateTime('2027-03-15T09:30');
  assert.equal(formatDateTime(d1), '2027-03-15 09:30:00');

  const d2 = parseDateTime('28/12/2026 14:05');
  assert.equal(formatDateTime(d2), '2026-12-28 14:05:00');

  assert.equal(parseDateTime('not-a-date'), null);
});

test('toCsv escapes commas and quotes properly', () => {
  const csv = toCsv(['Name', 'Note'], [['Alice, Bob', 'Said "Hi"']]);
  assert.equal(csv, 'Name,Note\n"Alice, Bob","Said ""Hi"""');
});

test('withLock serializes concurrent operations for the same key', async () => {
  const order = [];
  await Promise.all([
    withLock('k1', async () => {
      await new Promise((r) => setTimeout(r, 25));
      order.push(1);
    }),
    withLock('k1', async () => {
      order.push(2);
    })
  ]);
  assert.deepEqual(order, [1, 2]);
});
