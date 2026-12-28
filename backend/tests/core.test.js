const test = require('node:test');
const assert = require('node:assert/strict');

const { generateTicketToken, hashTicketToken } = require('../src/utils/crypto');
const { unwrapZcql, escapeZcql, formatDateTime } = require('../src/utils/zcql');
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

test('unwrapZcql unwraps Catalyst table-keyed rows', () => {
  const raw = [
    { EVENTS: { ROWID: '1', event_name: 'Conf' } },
    { EVENTS: { ROWID: '2', event_name: 'Hack' } }
  ];
  const rows = unwrapZcql(raw, 'EVENTS');
  assert.deepEqual(rows, [
    { ROWID: '1', event_name: 'Conf' },
    { ROWID: '2', event_name: 'Hack' }
  ]);
});

test('escapeZcql escapes single quotes and backslashes', () => {
  assert.equal(escapeZcql("O'Reilly\\Test"), "O\\'Reilly\\\\Test");
});

test('formatDateTime outputs YYYY-MM-DD HH:mm:ss', () => {
  const formatted = formatDateTime(new Date(2027, 0, 5, 9, 4, 3));
  assert.equal(formatted, '2027-01-05 09:04:03');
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
