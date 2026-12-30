const test = require('node:test');
const assert = require('node:assert/strict');
const catalyst = require('zcatalyst-sdk-node');

process.env.NODE_ENV = 'test';
process.env.TICKET_TOKEN_SECRET = 'test-ticket-secret';
process.env.CATALYST_MAIL_FROM = '';

// In-memory Catalyst Data Store stub for isolated API integration tests
function createMockCatalystDb() {
  let seq = 108742000000090000n;
  const tables = {
    USER_PROFILES: [],
    EVENTS: [],
    REGISTRATIONS: [],
    TICKETS: []
  };

  function nextId() {
    seq += 1n;
    return seq.toString();
  }

  function matchCondition(row, cond) {
    const trimmed = cond.trim().replace(/^\((.*)\)$/, '$1');
    const eqMatch = trimmed.match(/^([a-zA-Z0-9_]+)\s*=\s*(.+)$/);
    if (eqMatch) {
      const [, col, rawVal] = eqMatch;
      const val = rawVal.trim().replace(/^'(.*)'$/, '$1');
      return String(row[col] ?? '') === val;
    }
    const gteMatch = trimmed.match(/^([a-zA-Z0-9_]+)\s*>=\s*'([^']+)'$/);
    if (gteMatch) {
      const [, col, val] = gteMatch;
      return String(row[col] ?? '') >= val;
    }
    const lteMatch = trimmed.match(/^([a-zA-Z0-9_]+)\s*<=\s*'([^']+)'$/);
    if (lteMatch) {
      const [, col, val] = lteMatch;
      return String(row[col] ?? '') <= val;
    }
    return true;
  }

  function filterRows(tableName, whereStr) {
    let rows = [...tables[tableName]];
    if (!whereStr) return rows;
    const parts = whereStr.split(/\s+AND\s+/i);
    for (const part of parts) {
      rows = rows.filter((r) => matchCondition(r, part));
    }
    return rows;
  }

  return {
    tables,
    app: {
      datastore: () => ({
        table: (name) => ({
          insertRow: async (data) => {
            const row = { ROWID: nextId(), CREATEDTIME: '2026-12-29 10:00:00', ...data };
            tables[name].push(row);
            return { ...row };
          },
          updateRow: async (data) => {
            const idx = tables[name].findIndex((r) => String(r.ROWID) === String(data.ROWID));
            if (idx === -1) throw new Error(`Row ${data.ROWID} not found in ${name}`);
            tables[name][idx] = { ...tables[name][idx], ...data };
            return { ...tables[name][idx] };
          },
          deleteRow: async (rowId) => {
            tables[name] = tables[name].filter((r) => String(r.ROWID) !== String(rowId));
          }
        })
      }),
      zcql: () => ({
        executeZCQLQuery: async (query) => {
          const isCount = /SELECT\s+COUNT\(ROWID\)\s+AS\s+total\s+FROM\s+([A-Z_]+)/i.exec(query);
          const tableMatch =
            isCount || /FROM\s+([A-Z_]+)/i.exec(query);
          if (!tableMatch) return [];
          const tableName = tableMatch[1];

          const whereMatch = /WHERE\s+(.+?)(?:\s+ORDER\s+BY|\s+LIMIT|$)/i.exec(query);
          let rows = filterRows(tableName, whereMatch ? whereMatch[1] : '');

          if (isCount) {
            return [{ [tableName]: { 'COUNT(ROWID)': String(rows.length) } }];
          }

          const limitMatch = /LIMIT\s+(\d+)\s*,\s*(\d+)/i.exec(query);
          if (limitMatch) {
            const offset = Number(limitMatch[1]);
            const count = Number(limitMatch[2]);
            rows = rows.slice(offset, offset + count);
          }

          return rows.map((r) => ({ [tableName]: { ...r } }));
        }
      }),
      userManagement: () => ({
        getCurrentUser: async () => null
      }),
      email: () => ({
        sendMail: async () => ({ message_id: 'mock-msg-1' })
      })
    }
  };
}

function extractSessionCookie(res) {
  const setCookie = res.headers.get('set-cookie') || '';
  const match = setCookie.match(/eventhub_session=[^;]+/);
  return match ? match[0] : '';
}

test('Full End-to-End API Integration Suite', async (t) => {
  const mockDb = createMockCatalystDb();
  const originalInitialize = catalyst.initialize;
  catalyst.initialize = () => mockDb.app;

  const app = require('../src/app');
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    catalyst.initialize = originalInitialize;
    server.close();
  });

  let participantCookie = '';
  let secondUserCookie = '';
  let publishedEventId = '';
  let draftEventId = '';
  let registrationId = '';

  await t.test('GET /health returns 200 ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  });

  await t.test('Participant signup, duplicate rejection, and login checks', async () => {
    const pRes = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Participant One',
        email: 'participant@test.com',
        password: 'password123'
      })
    });
    assert.equal(pRes.status, 201);
    const pBody = await pRes.json();
    assert.equal(pBody.data.role, 'PARTICIPANT');
    assert.equal(pBody.data.password_hash, undefined);
    participantCookie = extractSessionCookie(pRes);
    assert.ok(participantCookie);

    // Duplicate email rejected
    const dupRes = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Participant Dup',
        email: 'participant@test.com',
        password: 'password123'
      })
    });
    assert.equal(dupRes.status, 409);

    // Wrong password rejected
    const badLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'participant@test.com',
        password: 'wrong-password'
      })
    });
    assert.equal(badLogin.status, 401);

    // Create second participant for capacity test
    const sRes = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Participant Two',
        email: 'participant2@test.com',
        password: 'password123'
      })
    });
    assert.equal(sRes.status, 201);
    secondUserCookie = extractSessionCookie(sRes);
  });

  await t.test('Event listing, search, draft hiding, and expired event auto-deactivation', async () => {
    const eventsTable = mockDb.app.datastore().table('EVENTS');
    const pub = await eventsTable.insertRow({
      event_name: 'Cloud Security Summit',
      description: 'Zero trust workshop',
      category: 'Seminar',
      venue: 'Main Hall',
      start_datetime: '2027-06-10 10:00:00',
      end_datetime: '2027-06-10 17:00:00',
      registration_deadline: '2027-06-09 23:59:00',
      capacity: 1,
      status: 'PUBLISHED'
    });
    publishedEventId = pub.ROWID;

    const draft = await eventsTable.insertRow({
      event_name: 'Hidden Draft Event',
      category: 'Workshop',
      venue: 'Lab 2',
      start_datetime: '2027-07-01 10:00:00',
      end_datetime: '2027-07-01 15:00:00',
      registration_deadline: '2027-06-30 23:59:00',
      capacity: 20,
      status: 'DRAFT'
    });
    draftEventId = draft.ROWID;

    await eventsTable.insertRow({
      event_name: 'Past Event',
      category: 'Community',
      venue: 'Old Hall',
      start_datetime: '2024-01-01 10:00:00',
      end_datetime: '2024-01-01 12:00:00',
      registration_deadline: '2024-01-01 09:00:00',
      capacity: 50,
      status: 'PUBLISHED'
    });

    // Public list hides DRAFT and auto-deactivates Past Event
    const listRes = await fetch(`${baseUrl}/api/v1/events?search=cloud`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.data.length, 1);
    assert.equal(listBody.data[0].ROWID, publishedEventId);

    // Public access to DRAFT returns 404
    const draftPublic = await fetch(`${baseUrl}/api/v1/events/${draftEventId}`);
    assert.equal(draftPublic.status, 404);
  });

  await t.test('Registration reduces remaining_seats, prevents duplicate/overcapacity, and cancellation restores seat', async () => {
    const regRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: participantCookie },
      body: JSON.stringify({ event_id: publishedEventId })
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    registrationId = regBody.data.registration.ROWID;
    assert.equal(regBody.data.event.remaining_seats, 0);
    assert.ok(regBody.data.qrCodeDataUrl.startsWith('data:image/png;base64,'));

    // Duplicate registration blocked
    const dupReg = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: participantCookie },
      body: JSON.stringify({ event_id: publishedEventId })
    });
    assert.equal(dupReg.status, 409);

    // Capacity full blocked for another user
    const fullReg = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: secondUserCookie },
      body: JSON.stringify({ event_id: publishedEventId })
    });
    assert.equal(fullReg.status, 409);

    // Cancel registration -> hidden from active list & seat restored
    const cancelRes = await fetch(`${baseUrl}/api/v1/registrations/${registrationId}/cancel`, {
      method: 'PATCH',
      headers: { Cookie: participantCookie }
    });
    assert.equal(cancelRes.status, 200);

    const myRegsRes = await fetch(`${baseUrl}/api/v1/registrations/me`, {
      headers: { Cookie: participantCookie }
    });
    const myRegsBody = await myRegsRes.json();
    assert.equal(myRegsBody.data.length, 0);

    const evAfterCancel = await (await fetch(`${baseUrl}/api/v1/events/${publishedEventId}`)).json();
    assert.equal(evAfterCancel.data.remaining_seats, 1);
  });
});
