# Event Management & Registration Platform (Zoho Catalyst)

[![CI](https://github.com/Not-PK107/qr-event-management/actions/workflows/ci.yml/badge.svg)](https://github.com/Not-PK107/qr-event-management/actions/workflows/ci.yml)

A reusable, full-stack **Event Management & Registration Platform** built with **Next.js (JavaScript)**, **Node.js + Express.js**, and **Zoho Catalyst** (AppSail, Slate, Authentication, Data Store, Stratus, Mail, and Job Scheduling).

## Features

- **Three Role-Based Portals:**
  - **Admin:** Create/edit events, upload posters, manage registrations, assign event staff, monitor attendance, view analytics, and export CSV reports.
  - **Participant:** Discover published events, register with capacity/deadline checks, view registrations, and access dynamic QR tickets.
  - **Staff:** View assigned events, scan QR tickets via `react-qr-reader`, prevent duplicate/revoked check-ins, and review attendance history.
- **Security & Concurrency:**
  - Catalyst Authentication session verification (role never trusted from frontend).
  - Secure random QR tokens; only HMAC-SHA256 hashes stored in Data Store; zero PII in QR payloads.
  - In-process mutex + post-insert capacity verification for Catalyst Data Store concurrency safety.

---

## Project Structure

```text
qr-mngmt/
├── frontend/                  # React + Vite + JavaScript (Catalyst Slate)
├── backend/                   # Node.js + Express.js (Catalyst AppSail)
├── database/
│   ├── schema/                # Verified Data Store schema docs (schema.json, README.md)
│   └── seed-data/             # Sample event seed data
├── catalyst-config/           # AppSail, Stratus, Mail & Job Scheduling notes
├── .env.example
├── .gitignore
└── README.md
```

---

## 1. Prerequisites

- Node.js `>= 18`
- Zoho Catalyst CLI (`npm install -g zcatalyst-cli`)
- A Zoho Catalyst project

---

## 2. Catalyst Project Setup

1. Link your Catalyst project:
   ```bash
   catalyst init --org <ORG_ID> -p <PROJECT_ID> -ni
   ```
2. Create the six Data Store tables defined in `database/schema/schema.json`:
   - `USER_PROFILES`
   - `EVENTS`
   - `EVENT_STAFF`
   - `REGISTRATIONS`
   - `TICKETS`
   - `CHECKIN_LOGS`
3. **Authentication:** Enable Catalyst Authentication in Console → Authentication, and configure your redirect URLs.
   - Note: **ZAID** differs between Development and Production environments.
   - **Initial Admin Provisioning:** Set `ADMIN_BOOTSTRAP_EMAILS` in your backend environment variables (comma-separated). Alternatively, if `ADMIN_BOOTSTRAP_EMAILS` is empty and no admin exists yet, the first authenticated user is provisioned as `ADMIN`.
4. **Stratus (Object Storage):** Create a Stratus bucket (e.g., `qr-mngmt-posters`) and set `CATALYST_STRATUS_BUCKET`.
5. **Catalyst Mail:** Verify your sender address in Console → Mail and set `CATALYST_MAIL_FROM`.
6. **Job Scheduling:** Configure a recurring job targeting `POST https://<your-appsail-url>/api/v1/jobs/reminders` with header `x-cron-secret: <CRON_JOB_SECRET>`.

---

## 3. Environment Variables

Copy `.env.example` to `backend/.env` (and `frontend/.env` for Vite `VITE_*` variables) and configure:

- **Backend:** `X_ZOHO_CATALYST_LISTEN_PORT`, `FRONTEND_URL`, `CATALYST_STRATUS_BUCKET`, `CATALYST_MAIL_FROM`, `ADMIN_BOOTSTRAP_EMAILS`, `CRON_JOB_SECRET`, `TICKET_TOKEN_SECRET`
- **Frontend Customization:** `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_ORG_NAME`, `NEXT_PUBLIC_PRIMARY_COLOR`, `NEXT_PUBLIC_ACCENT_COLOR`, `NEXT_PUBLIC_EVENT_CATEGORIES`

---

## 4. Local Development

Install dependencies:

```bash
cd backend && npm install
cd ../frontend && npm install --legacy-peer-deps
```

Run with Catalyst CLI so Authentication (`/__catalyst/sdk/init.js`) and managed services work locally:

```bash
catalyst serve
```

Run backend unit tests:

```bash
cd backend && npm test
```

Build frontend for production:

```bash
cd frontend && npm run build
```

---

## 5. Deployment

### Backend (AppSail)
```bash
catalyst appsail:add -ni
catalyst deploy appsail -ni
```

### Frontend (Slate)
```bash
catalyst slate:create --name event-portal --framework nextjs -ni
catalyst deploy slate event-portal -ni
```

Set `NEXT_PUBLIC_API_BASE_URL` to `https://<your-appsail-url>/api/v1` and `FRONTEND_URL` to your Slate domain.
