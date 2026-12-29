const test = require('node:test');
const assert = require('node:assert/strict');
const catalyst = require('zcatalyst-sdk-node');

process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSKEY = 'PK107119';
process.env.CRON_JOB_SECRET = 'test-cron-secret';
process.env.TICKET_TOKEN_SECRET = 'test-ticket-secret';
process.env.CATALYST_MAIL_FROM = '';

// In-memory Catalyst Data Store stub for isolated API integration tests
function createMockCatalystDb() {
  let seq = 108742000000090000n;
  const tables = {
    USER_PROFILES: [],
    EVENTS: [],
    EVENT_STAFF: [],
    REGISTRATIONS: [],
    TICKETS: [],
    CHECKIN_LOGS: []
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

  let adminCookie = '';
  let participantCookie = '';
  let staffCookie = '';
  let participantRowId = '';
  let staffRowId = '';
  let publishedEventId = '';
  let draftEventId = '';
  let registrationId = '';
  let ticketId = '';
  let qrPayload = '';

  await t.test('GET /health returns 200 ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
  });

  await t.test('Admin signup rejects wrong passkey and succeeds with valid passkey', async () => {
    const badRes = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin One',
        email: 'admin@test.com',
        password: 'password123',
        account_type: 'ADMIN',
        admin_passkey: 'WRONG'
      })
    });
    assert.equal(badRes.status, 403);

    const okRes = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Admin One',
        email: 'admin@test.com',
        password: 'password123',
        account_type: 'ADMIN',
        admin_passkey: 'PK107119'
      })
    });
    assert.equal(okRes.status, 201);
    const body = await okRes.json();
    assert.equal(body.data.role, 'ADMIN');
    assert.equal(body.data.password_hash, undefined);
    adminCookie = extractSessionCookie(okRes);
    assert.ok(adminCookie);
  });

  await t.test('Participant and Staff signups, duplicate rejection, and login checks', async () => {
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
    participantRowId = pBody.data.ROWID;
    participantCookie = extractSessionCookie(pRes);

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

    // Participant cannot log in as ADMIN even with passkey
    const elevLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'participant@test.com',
        password: 'password123',
        account_type: 'ADMIN',
        admin_passkey: 'PK107119'
      })
    });
    assert.equal(elevLogin.status, 403);

    // Create second user for staff assignment
    const sRes = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Staff Member',
        email: 'staff@test.com',
        password: 'password123'
      })
    });
    assert.equal(sRes.status, 201);
    const sBody = await sRes.json();
    staffRowId = sBody.data.ROWID;
    staffCookie = extractSessionCookie(sRes);
  });

  await t.test('Event creation, RBAC, search, and expired event auto-deactivation', async () => {
    // Participant blocked from creating event
    const forbiddenRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: participantCookie },
      body: JSON.stringify({
        event_name: 'Unauthorized Event',
        category: 'Workshop',
        venue: 'Room 1',
        start_datetime: '2027-06-01T10:00',
        end_datetime: '2027-06-01T12:00',
        registration_deadline: '2027-05-31T23:59',
        capacity: 10
      })
    });
    assert.equal(forbiddenRes.status, 403);

    // Invalid date range rejected
    const badDateRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        event_name: 'Bad Dates',
        category: 'Workshop',
        venue: 'Room 1',
        start_datetime: '2027-06-01T12:00',
        end_datetime: '2027-06-01T10:00',
        registration_deadline: '2027-05-31T23:59',
        capacity: 10
      })
    });
    assert.equal(badDateRes.status, 400);

    // Create PUBLISHED event with capacity 1
    const pubRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        event_name: 'Cloud Security Summit',
        description: 'Zero trust workshop',
        category: 'Seminar',
        venue: 'Main Hall',
        start_datetime: '2027-06-10T10:00',
        end_datetime: '2027-06-10T17:00',
        registration_deadline: '2027-06-09T23:59',
        capacity: 1,
        status: 'PUBLISHED'
      })
    });
    assert.equal(pubRes.status, 201);
    const pubBody = await pubRes.json();
    publishedEventId = pubBody.data.ROWID;

    // Create DRAFT event
    const draftRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        event_name: 'Hidden Draft Event',
        category: 'Workshop',
        venue: 'Lab 2',
        start_datetime: '2027-07-01T10:00',
        end_datetime: '2027-07-01T15:00',
        registration_deadline: '2027-06-30T23:59',
        capacity: 20,
        status: 'DRAFT'
      })
    });
    assert.equal(draftRes.status, 201);
    draftEventId = (await draftRes.json()).data.ROWID;

    // Create an already-expired PUBLISHED event to test auto-deactivation
    const expRes = await fetch(`${baseUrl}/api/v1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        event_name: 'Past Event',
        category: 'Community',
        venue: 'Old Hall',
        start_datetime: '2024-01-01T10:00',
        end_datetime: '2024-01-01T12:00',
        registration_deadline: '2024-01-01T09:00',
        capacity: 50,
        status: 'PUBLISHED'
      })
    });
    assert.equal(expRes.status, 201);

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
    ticketId = regBody.data.ticket.ROWID;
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
      headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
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

  await t.test('Staff assignment, Ticket ID check-in, and duplicate check-in protection', async () => {
    // Re-register participant to get a fresh ACTIVE ticket
    const regRes = await fetch(`${baseUrl}/api/v1/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: participantCookie },
      body: JSON.stringify({ event_id: publishedEventId })
    });
    assert.equal(regRes.status, 201);
    const regBody = await regRes.json();
    ticketId = regBody.data.ticket.ROWID;

    // Assign staff member (upgrades PARTICIPANT -> STAFF)
    const assignRes = await fetch(`${baseUrl}/api/v1/staff/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ event_id: publishedEventId, user_id: staffRowId })
    });
    assert.equal(assignRes.status, 201);

    // Staff checks in participant using Ticket ID with leading '#'
    const checkinRes = await fetch(`${baseUrl}/api/v1/staff/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
      body: JSON.stringify({ event_id: publishedEventId, ticket_id: `#${ticketId}` })
    });
    assert.equal(checkinRes.status, 200);
    const checkinBody = await checkinRes.json();
    assert.equal(checkinBody.data.status, 'SUCCESS');
    assert.equal(checkinBody.data.ticket.ticket_status, 'USED');

    // Second check-in attempt is rejected as DUPLICATE
    const dupCheckin = await fetch(`${baseUrl}/api/v1/staff/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
      body: JSON.stringify({ event_id: publishedEventId, ticket_id: ticketId })
    });
    assert.equal(dupCheckin.status, 409);
  });

  await t.test('Cron reminder job enforces x-cron-secret', async () => {
    const unauth = await fetch(`${baseUrl}/api/v1/jobs/reminders`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    const ok = await fetch(`${baseUrl}/api/v1/jobs/reminders`, {
      method: 'POST',
      headers: { 'x-cron-secret': 'test-cron-secret' }
    });
    assert.equal(ok.status, 200);
  });
});
