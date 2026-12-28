const fs = require('fs');
const os = require('os');
const path = require('path');
const nodemailer = require('nodemailer');
const config = require('../config/env');

function formatMailError(err) {
  return (
    err?.message ||
    err?.errorInfo?.message ||
    (err?.errorInfo ? JSON.stringify(err.errorInfo) : null) ||
    String(err || 'Unknown mail error')
  );
}

function getSmtpTransporter() {
  if (!config.smtp.user || !config.smtp.pass) return null;
  return nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass
    }
  });
}

async function sendViaSmtp({ toEmail, subject, html, qrBuffer, ticketId }) {
  const transporter = getSmtpTransporter();
  if (!transporter) return null;

  const fromAddress = config.mailFrom || config.smtp.user;
  const attachments = [];
  let emailHtml = html;

  if (qrBuffer) {
    const cid = `qr-ticket-${ticketId}@eventhub`;
    attachments.push({
      filename: `qr-ticket-${ticketId}.png`,
      content: qrBuffer,
      cid
    });
    // Replace data URI with CID for reliable rendering in Gmail/Outlook
    emailHtml = emailHtml.replace(/src="data:image\/png;base64,[^"]+"/, `src="cid:${cid}"`);
  }

  const info = await transporter.sendMail({
    from: `"${config.appName}" <${fromAddress}>`,
    to: toEmail,
    subject,
    html: emailHtml,
    attachments
  });

  console.log(`[Mail:SMTP] Sent email to ${toEmail} (messageId: ${info.messageId})`);
  return { skipped: false, provider: 'smtp', messageId: info.messageId };
}

let cachedEtherealAccount = null;

async function sendViaEthereal({ toEmail, subject, html, qrBuffer, ticketId }) {
  if (!cachedEtherealAccount) {
    cachedEtherealAccount = await nodemailer.createTestAccount();
  }
  const transporter = nodemailer.createTransport({
    host: cachedEtherealAccount.smtp.host,
    port: cachedEtherealAccount.smtp.port,
    secure: cachedEtherealAccount.smtp.secure,
    auth: {
      user: cachedEtherealAccount.user,
      pass: cachedEtherealAccount.pass
    }
  });

  const attachments = [];
  let emailHtml = html;
  if (qrBuffer) {
    const cid = `qr-ticket-${ticketId}@eventhub`;
    attachments.push({
      filename: `qr-ticket-${ticketId}.png`,
      content: qrBuffer,
      cid
    });
    emailHtml = emailHtml.replace(/src="data:image\/png;base64,[^"]+"/, `src="cid:${cid}"`);
  }

  const info = await transporter.sendMail({
    from: `"${config.appName}" <${cachedEtherealAccount.user}>`,
    to: toEmail,
    subject,
    html: emailHtml,
    attachments
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  console.log(`[Mail:Ethereal] Preview email for ${toEmail}: ${previewUrl}`);
  return { skipped: false, provider: 'ethereal', previewUrl, messageId: info.messageId };
}

async function sendMailSafe(adminApp, { toEmail, subject, html, qrBuffer, ticketId }) {
  if (!toEmail) {
    return { skipped: true, reason: 'Recipient email is missing' };
  }

  // 1. Use SMTP if configured (ideal for Gmail / local dev without a verified Catalyst domain)
  if (config.smtp.user && config.smtp.pass) {
    try {
      return await sendViaSmtp({ toEmail, subject, html, qrBuffer, ticketId });
    } catch (smtpErr) {
      const msg = formatMailError(smtpErr);
      console.error('[Mail:SMTP] Failed:', msg);
      return { skipped: true, reason: `SMTP error: ${msg}` };
    }
  }

  // 2. Otherwise use Catalyst Mail
  if (!config.mailFrom) {
    console.warn('[Mail] Skipped: neither CATALYST_MAIL_FROM nor SMTP credentials are configured');
    return { skipped: true, reason: 'Configure CATALYST_MAIL_FROM (verified domain) or SMTP_USER/SMTP_PASS' };
  }

  let tempFilePath = null;
  const attachments = [];
  try {
    if (qrBuffer) {
      tempFilePath = path.join(os.tmpdir(), `qr-ticket-${ticketId}-${Date.now()}.png`);
      fs.writeFileSync(tempFilePath, qrBuffer);
      attachments.push(fs.createReadStream(tempFilePath));
    }

    const email = adminApp.email();
    const basePayload = {
      from_email: config.mailFrom,
      to_email: toEmail,
      subject,
      content: html,
      html_mode: true,
      display_name: config.appName
    };

    try {
      const payload = attachments.length > 0 ? { ...basePayload, attachments } : basePayload;
      const res = await email.sendMail(payload);
      console.log(`[Mail:Catalyst] Sent email to ${toEmail} from ${config.mailFrom}`);
      return { skipped: false, provider: 'catalyst', result: res };
    } catch (err) {
      const errMsg = formatMailError(err);
      console.warn('[Mail:Catalyst] Primary sendMail failed:', errMsg);
      if (attachments.length > 0) {
        try {
          const res = await email.sendMail(basePayload);
          console.log(`[Mail:Catalyst] Sent email (without attachment) to ${toEmail}`);
          return { skipped: false, provider: 'catalyst', result: res };
        } catch (retryErr) {
          const retryMsg = formatMailError(retryErr);
          console.error('[Mail:Catalyst] Retry failed:', retryMsg);
          if (config.nodeEnv !== 'production') {
            try {
              return await sendViaEthereal({ toEmail, subject, html, qrBuffer, ticketId });
            } catch (ethErr) {
              return { skipped: true, reason: `${retryMsg} (Ethereal fallback: ${formatMailError(ethErr)})` };
            }
          }
          return { skipped: true, reason: retryMsg };
        }
      }
      if (config.nodeEnv !== 'production') {
        try {
          return await sendViaEthereal({ toEmail, subject, html, qrBuffer, ticketId });
        } catch (ethErr) {
          return { skipped: true, reason: `${errMsg} (Ethereal fallback: ${formatMailError(ethErr)})` };
        }
      }
      return { skipped: true, reason: errMsg };
    }
  } finally {
    if (tempFilePath && fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch (_) {
        // Ignore cleanup errors
      }
    }
  }
}

async function sendRegistrationConfirmation(
  adminApp,
  { toEmail, participantName, event, ticketId, qrCodeDataUrl, qrBuffer, qrHtmlTable }
) {
  const subject = `Thank You for Registering! ${event.event_name} (Ticket #${ticketId})`;
  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  .qt{border-collapse:collapse;border-spacing:0;margin:0 auto;background:#ffffff;border:12px solid #ffffff}
  .qt td{width:5px;height:5px;padding:0;margin:0;font-size:0;line-height:0}
  .qt .b{background:#000000}
  .qt .w{background:#ffffff}
</style>
</head>
<body style="margin:0;padding:16px;background:#05060b;font-family:'Segoe UI',Arial,sans-serif;color:#f8fafc;">
  <div style="max-width:580px;margin:0 auto;background:#0b0d17;border:1px solid #1e293b;border-radius:14px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#2563eb,#7c3aed);padding:26px 24px;text-align:center;">
      <h1 style="margin:0;font-size:22px;color:#ffffff;">Thank You for Registering!</h1>
      <p style="margin:6px 0 0;font-size:14px;color:#e0e7ff;">Your registration for <strong>${event.event_name}</strong> is confirmed.</p>
    </div>
    <div style="padding:24px;">
      <p style="margin:0 0 12px;color:#e2e8f0;font-size:15px;">Dear ${participantName || 'Participant'},</p>
      <p style="margin:0 0 18px;color:#cbd5e1;font-size:14px;line-height:1.6;">
        Thank you for registering with <strong>${config.appName}</strong>! We look forward to welcoming you. Please present the QR pass below (or the attached PNG ticket) at the check-in desk.
      </p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:#111827;border:1px solid #334155;border-radius:10px;margin-bottom:20px;">
        <tr><td style="padding:10px 16px;color:#94a3b8;font-size:13px;width:130px;">Ticket ID</td><td style="padding:10px 16px;color:#38bdf8;font-size:14px;font-weight:700;">#${ticketId}</td></tr>
        <tr><td style="padding:8px 16px;color:#94a3b8;font-size:13px;">Event</td><td style="padding:8px 16px;color:#f8fafc;font-size:14px;font-weight:600;">${event.event_name}</td></tr>
        <tr><td style="padding:8px 16px;color:#94a3b8;font-size:13px;">Venue</td><td style="padding:8px 16px;color:#e2e8f0;font-size:14px;">${event.venue}</td></tr>
        <tr><td style="padding:8px 16px;color:#94a3b8;font-size:13px;">Starts</td><td style="padding:8px 16px;color:#e2e8f0;font-size:14px;">${event.start_datetime}</td></tr>
        <tr><td style="padding:8px 16px 12px;color:#94a3b8;font-size:13px;">Ends</td><td style="padding:8px 16px 12px;color:#e2e8f0;font-size:14px;">${event.end_datetime}</td></tr>
      </table>
      ${
        qrHtmlTable
          ? `<div style="text-align:center;margin:0 0 20px;padding:18px;background:#ffffff;border-radius:12px;">
               ${qrHtmlTable}
               <p style="margin:10px 0 0;color:#0f172a;font-size:13px;font-weight:700;">Ticket #${ticketId}</p>
             </div>`
          : ''
      }
      <p style="margin:0 0 10px;color:#94a3b8;font-size:13px;line-height:1.5;">
        Your QR ticket is also attached as <strong>qr-ticket-${ticketId}.png</strong>. You can view or manage your tickets anytime in your <a href="${config.frontendUrl}/participant/tickets" style="color:#60a5fa;text-decoration:underline;">Participant Dashboard</a>.
      </p>
      <p style="margin:16px 0 0;color:#64748b;font-size:12px;">Best regards,<br/>${config.orgName}</p>
    </div>
  </div>
</body>
</html>`;

  return await sendMailSafe(adminApp, { toEmail, subject, html, qrBuffer, ticketId });
}

async function sendEventReminder(adminApp, { toEmail, participantName, event }) {
  const subject = `Reminder: ${event.event_name} starts soon`;
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0b0d17; color: #f8fafc; border-radius: 16px; overflow: hidden; border: 1px solid #1e293b;">
      <div style="background: linear-gradient(135deg, #2563eb, #7c3aed); padding: 24px; text-align: center;">
        <h2 style="margin: 0; color: #ffffff;">Upcoming Event Reminder</h2>
      </div>
      <div style="padding: 24px;">
        <p style="color: #cbd5e1;">Hi ${participantName || 'Participant'},</p>
        <p style="color: #cbd5e1;">This is a friendly reminder that <strong>${event.event_name}</strong> is coming up soon.</p>
        <div style="background: #111827; border: 1px solid #334155; border-radius: 12px; padding: 16px; margin: 16px 0;">
          <p style="margin: 6px 0; color: #e2e8f0;"><strong>Venue:</strong> ${event.venue}</p>
          <p style="margin: 6px 0; color: #e2e8f0;"><strong>Starts:</strong> ${event.start_datetime}</p>
        </div>
        <p style="color: #94a3b8;">Open your <a href="${config.frontendUrl}/participant/tickets" style="color: #60a5fa;">QR Ticket</a> before arriving for fast check-in.</p>
      </div>
    </div>
  `;
  return sendMailSafe(adminApp, { toEmail, subject, html });
}

module.exports = {
  sendRegistrationConfirmation,
  sendEventReminder
};
