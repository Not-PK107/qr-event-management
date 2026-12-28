# Catalyst Data Store Schema

This directory documents the six Catalyst Data Store tables used by the Event Management & Registration Platform.

## Tables Overview

| Table | Purpose | Key Constraints |
|---|---|---|
| `USER_PROFILES` | Application user profiles and roles (`ADMIN`, `PARTICIPANT`, `STAFF`) | `user_id` unique, `email` unique |
| `EVENTS` | Events managed by admins (`DRAFT`, `PUBLISHED`, `CANCELLED`, `COMPLETED`) | `organizer_id` FK -> `USER_PROFILES.ROWID` |
| `EVENT_STAFF` | Event-specific staff assignments | `event_id` FK -> `EVENTS.ROWID`, `user_id` FK -> `USER_PROFILES.ROWID` |
| `REGISTRATIONS` | Participant registrations (`CONFIRMED`, `CANCELLED`) | `event_id` FK -> `EVENTS.ROWID`, `user_id` FK -> `USER_PROFILES.ROWID` |
| `TICKETS` | QR ticket records (`ACTIVE`, `USED`, `REVOKED`) | `token_hash` unique, `registration_id` FK -> `REGISTRATIONS.ROWID` |
| `CHECKIN_LOGS` | Immutable audit log of QR scan attempts (`SUCCESS`, `DUPLICATE`, `INVALID`, `REVOKED`) | `ticket_id` FK -> `TICKETS.ROWID`, `event_id` FK -> `EVENTS.ROWID` |

All tables use Catalyst-managed `ROWID` as the primary key.

## Catalyst Data Store Concurrency & Transaction Notes

Catalyst Data Store (and ZCQL) **does not support multi-statement SQL transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) or row-level `SELECT ... FOR UPDATE` locks**.

To handle concurrency safely in Express:
1. **Duplicate Registration Prevention:** Before inserting a registration, the backend queries `REGISTRATIONS` for `(event_id, user_id)` with `registration_status = 'CONFIRMED'`.
2. **Capacity Management:** The backend counts confirmed registrations for the event (`SELECT COUNT(ROWID) AS total FROM REGISTRATIONS WHERE event_id = ... AND registration_status = 'CONFIRMED'`) and rejects if `total >= capacity`. In addition, an in-process per-event mutex serializes concurrent registration requests on the AppSail instance, and if an over-capacity race occurs across instances, the backend rolls back the newly inserted registration row.
3. **Check-in Protection:** The backend checks `ticket_status === 'ACTIVE'` before updating `TICKETS` to `USED`, and uses an in-process per-ticket lock to prevent simultaneous double-scan races, recording every scan attempt (`SUCCESS`, `DUPLICATE`, `REVOKED`) in `CHECKIN_LOGS`.
4. **ZCQL Limits:** Every ZCQL `SELECT` returns at most **300 rows** and wraps results as `[{ TableName: { ... } }]`. All services unwrap results and paginate via `LIMIT offset, count`.
