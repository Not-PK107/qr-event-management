# Catalyst Configuration Guide

## 1. AppSail (Backend)
- The Express backend lives in `backend/` with `backend/app-config.json`.
- Always read the port from `process.env.X_ZOHO_CATALYST_LISTEN_PORT` (fallback `9000` locally).
- Set `catalyst_auth: false` in `app-config.json` so Express handles Catalyst session/token verification and custom CORS cleanly.

## 2. Slate (Frontend)
- The React + Vite frontend lives in `frontend/`.
- Build command: `npm run build`, output directory: `dist`.
- Set `VITE_API_BASE_URL` to your AppSail URL + `/api/v1` for cross-domain production/development deployments.

## 3. Catalyst Stratus (Poster Storage)
- Create a Stratus bucket in Catalyst Console -> Cloud Scale -> Stratus (e.g., `qr-mngmt-108742000000068001`).
- Set `CATALYST_STRATUS_BUCKET` in your AppSail environment variables.

## 4. Catalyst Mail (Confirmations & Reminders)
- Verify your sender email address in Catalyst Console -> Mail.
- Set `CATALYST_MAIL_FROM` in your AppSail environment variables.

## 5. Catalyst Job Scheduling (Event Reminders)
- Configure a recurring Job in Catalyst Console -> Job Scheduling (e.g., daily at 08:00 AM or hourly).
- Target the AppSail webhook endpoint: `POST https://<your-appsail-url>/api/v1/jobs/reminders`
- Include header: `x-cron-secret: <CRON_JOB_SECRET>`
