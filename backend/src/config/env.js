require('dotenv').config();

const parseCsv = (value = '') =>
  value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  // AppSail requires X_ZOHO_CATALYST_LISTEN_PORT
  port: Number(process.env.X_ZOHO_CATALYST_LISTEN_PORT || process.env.PORT || 9000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  stratusBucket: process.env.CATALYST_STRATUS_BUCKET || 'qr-mngmt-posters',
  mailFrom: process.env.CATALYST_MAIL_FROM || '',
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: String(process.env.SMTP_SECURE || 'true').toLowerCase() === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || ''
  },
  appName: process.env.APP_NAME || 'EventHub',
  orgName: process.env.ORG_NAME || 'Your Organization',
  adminBootstrapEmails: parseCsv(process.env.ADMIN_BOOTSTRAP_EMAILS || ''),
  adminPasskey: process.env.ADMIN_PASSKEY || '',
  zoho: {
    accountsDomain: process.env.ZOHO_ACCOUNTS_DOMAIN || 'https://accounts.zoho.in',
    clientId: process.env.ZOHO_CLIENT_ID || '',
    clientSecret: process.env.ZOHO_CLIENT_SECRET || '',
    redirectUri: process.env.ZOHO_REDIRECT_URI || 'http://localhost:3001/api/v1/auth/zoho/callback'
  },
  cronJobSecret: process.env.CRON_JOB_SECRET || '',
  ticketTokenSecret: process.env.TICKET_TOKEN_SECRET || 'change-me-in-production'
};

module.exports = config;
