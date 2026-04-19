import nodemailer from 'nodemailer';
import { query } from '../../db/client.js';

// Supported notification types (mirrors event_notification_logs.notification_type)
export const NOTIFICATION_TYPES = {
  WAITLIST_JOINED:  'waitlist_joined',
  SEAT_CONFIRMED:   'seat_confirmed',
  REMINDER_24H:     'reminder_24h',
  REMINDER_1H:      'reminder_1h',
  REMINDER_10M:     'reminder_10m',
  EVENT_LIVE_NOW:   'event_live_now',
};

const MAX_ATTEMPTS = 3;

// ---------- SMTP transport (same env vars as auth-smtp.js) ----------

let _transporter = null;

function getTransporter() {
  if (_transporter) return _transporter;
  const user = String(process.env.EMAIL_USER || '').trim();
  const pass = String(process.env.EMAIL_PASS || '').trim();
  if (!user || !pass) return null;
  _transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  return _transporter;
}

function fromAddress() {
  const user = String(process.env.EMAIL_USER || '').trim();
  return user ? `TogetherUs <${user}>` : '';
}

// ---------- HTML helpers ----------

function escapeHtml(v) {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildEventEmailHtml({ eyebrow, title, body, footer }) {
  return `
    <div style="background:#9ed3f8;padding:32px 16px;color:#14213d;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">
        <tr>
          <td align="center">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"
              style="max-width:560px;border-collapse:collapse;background:#fffdf4;border:4px solid #14213d;box-shadow:8px 8px 0 #14213d;">
              <tr>
                <td style="padding:28px 24px;border-bottom:4px solid #14213d;background:#ffe082;">
                  <div style="font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#14213d;">
                    ${escapeHtml(eyebrow)}
                  </div>
                  <div style="margin-top:18px;font-family:'Arial Black',Arial,sans-serif;font-size:24px;font-weight:900;line-height:1.25;color:#14213d;">
                    ${escapeHtml(title)}
                  </div>
                </td>
              </tr>
              <tr>
                <td style="padding:30px 24px 26px;">
                  <div style="font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:16px;font-weight:600;line-height:1.8;color:#14213d;">
                    ${body}
                  </div>
                  <div style="margin-top:22px;font-family:'Trebuchet MS',Verdana,Arial,sans-serif;font-size:13px;font-weight:600;line-height:1.7;color:#4b5563;">
                    ${escapeHtml(footer)}
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;
}

// ---------- Template builders ----------

function buildTemplate(type, { name, eventTitle, scheduledAt }) {
  const firstName = escapeHtml((name || 'there').trim());
  const evTitle   = escapeHtml(eventTitle || 'the event');
  const timeStr   = scheduledAt ? new Date(scheduledAt).toUTCString() : '';

  const templates = {
    waitlist_joined: {
      subject: `You're on the waitlist — ${eventTitle}`,
      title:   "You're on the waitlist!",
      body:    `Hi ${firstName}, you've been added to the waitlist for <strong>${evTitle}</strong>. We'll notify you the moment a slot opens up.`,
      footer:  'You will receive another email if a seat is confirmed for you.',
      text:    `Hi ${name}, you're on the waitlist for ${eventTitle}. We'll email you when a seat is available.`,
    },
    seat_confirmed: {
      subject: `Your seat is confirmed — ${eventTitle}`,
      title:   'Your seat is confirmed!',
      body:    `Hi ${firstName}, great news! Your spot in <strong>${evTitle}</strong> is confirmed. The event starts at <strong>${timeStr}</strong>.`,
      footer:  'Join the event from the TogetherUs app when it goes live.',
      text:    `Hi ${name}, your seat for ${eventTitle} is confirmed. It starts at ${timeStr}.`,
    },
    reminder_24h: {
      subject: `${eventTitle} starts tomorrow`,
      title:   'Event reminder — 24 hours to go',
      body:    `Hi ${firstName}, just a reminder that <strong>${evTitle}</strong> starts in about 24 hours at <strong>${timeStr}</strong>.`,
      footer:  'Open the TogetherUs app to join when it goes live.',
      text:    `Hi ${name}, reminder: ${eventTitle} starts in ~24h at ${timeStr}.`,
    },
    reminder_1h: {
      subject: `${eventTitle} starts in 1 hour`,
      title:   'Starting in 1 hour!',
      body:    `Hi ${firstName}, <strong>${evTitle}</strong> is starting very soon — about 1 hour from now at <strong>${timeStr}</strong>.`,
      footer:  'Open the TogetherUs app and head to the Public Room.',
      text:    `Hi ${name}, ${eventTitle} starts in ~1h at ${timeStr}.`,
    },
    reminder_10m: {
      subject: `${eventTitle} starts in 10 minutes!`,
      title:   'Starting in 10 minutes!',
      body:    `Hi ${firstName}, <strong>${evTitle}</strong> is about to begin! Open the app and head to the Public Room now.`,
      footer:  "Don't miss it — the event goes live in 10 minutes.",
      text:    `Hi ${name}, ${eventTitle} starts in ~10 minutes!`,
    },
    event_live_now: {
      subject: `${eventTitle} is LIVE now!`,
      title:   'The event is live!',
      body:    `Hi ${firstName}, <strong>${evTitle}</strong> is live right now! Jump in before the session fills up.`,
      footer:  'Open the TogetherUs app and enter the Public Room.',
      text:    `Hi ${name}, ${eventTitle} is live now! Join in the TogetherUs app.`,
    },
  };

  return templates[type] ?? null;
}

// ---------- DB helpers ----------

async function hasAlreadySent(eventId, userId, notificationType) {
  const { rows } = await query(
    `SELECT 1 FROM event_notification_logs
     WHERE event_id = $1 AND user_id = $2 AND notification_type = $3
       AND status = 'sent'
     LIMIT 1`,
    [eventId, userId, notificationType]
  );
  return rows.length > 0;
}

async function logNotification(eventId, userId, notificationType, status, errorMessage = null) {
  await query(
    `INSERT INTO event_notification_logs
       (event_id, user_id, notification_type, status, error_message, attempt_count, sent_at)
     VALUES ($1, $2, $3, $4, $5, 1, NOW())
     ON CONFLICT (event_id, user_id, notification_type) DO UPDATE SET
       status        = EXCLUDED.status,
       error_message = EXCLUDED.error_message,
       attempt_count = event_notification_logs.attempt_count + 1,
       sent_at       = CASE WHEN EXCLUDED.status = 'sent' THEN NOW()
                            ELSE event_notification_logs.sent_at END`,
    [eventId, userId, notificationType, status, errorMessage]
  );
}

// ---------- Public API ----------

/**
 * Send a notification email for an event to a user.
 * Idempotent — skips send if already sent successfully.
 * Retries on transient SMTP failure up to MAX_ATTEMPTS (tracked in DB).
 *
 * @param {string} eventId
 * @param {string} userId
 * @param {string} notificationType  — one of NOTIFICATION_TYPES values
 * @param {object} context           — { email, name, eventTitle, scheduledAt }
 * @returns {{ sent: boolean, skipped?: boolean }}
 */
export async function sendNotification(eventId, userId, notificationType, context) {
  // Idempotency check
  const alreadySent = await hasAlreadySent(eventId, userId, notificationType);
  if (alreadySent) return { sent: false, skipped: true };

  // Check attempt count before trying again
  const { rows: logRows } = await query(
    `SELECT attempt_count FROM event_notification_logs
     WHERE event_id = $1 AND user_id = $2 AND notification_type = $3`,
    [eventId, userId, notificationType]
  );
  const attempts = logRows[0]?.attempt_count ?? 0;
  if (attempts >= MAX_ATTEMPTS) {
    return { sent: false, skipped: true, reason: 'max_attempts_reached' };
  }

  const tmpl = buildTemplate(notificationType, context);
  if (!tmpl) {
    throw Object.assign(new Error(`Unknown notification type: ${notificationType}`), { statusCode: 400 });
  }

  const transport = getTransporter();
  const from = fromAddress();

  if (!transport || !from) {
    await logNotification(eventId, userId, notificationType, 'failed', 'SMTP not configured');
    return { sent: false, reason: 'smtp_not_configured' };
  }

  try {
    const html = buildEventEmailHtml({
      eyebrow: 'TogetherUs — Public Room',
      title:   tmpl.title,
      body:    tmpl.body,
      footer:  tmpl.footer,
    });

    await transport.sendMail({
      from,
      to:      context.email,
      subject: tmpl.subject,
      text:    tmpl.text,
      html,
    });

    await logNotification(eventId, userId, notificationType, 'sent');
    return { sent: true };
  } catch (err) {
    await logNotification(eventId, userId, notificationType, 'failed', err?.message ?? 'unknown');
    throw err;
  }
}

/**
 * Bulk notify all confirmed participants of an event.
 * Skips any that have already received this type.
 */
export async function notifyAllConfirmed(eventId, notificationType, buildContext) {
  const { rows } = await query(
    `SELECT ep.user_id, u.email, u.name, ep.gender_at_join
     FROM event_participants ep
     JOIN users u ON u.id = ep.user_id
     WHERE ep.event_id = $1 AND ep.status IN ('confirmed', 'joined_live')`,
    [eventId]
  );

  const results = await Promise.allSettled(
    rows.map((r) =>
      sendNotification(eventId, r.user_id, notificationType, buildContext(r))
    )
  );

  return {
    total:   rows.length,
    sent:    results.filter((r) => r.status === 'fulfilled' && r.value?.sent).length,
    skipped: results.filter((r) => r.status === 'fulfilled' && r.value?.skipped).length,
    failed:  results.filter((r) => r.status === 'rejected').length,
  };
}
