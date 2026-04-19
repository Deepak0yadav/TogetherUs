import { query } from '../../db/client.js';
import { notifyAllConfirmed, NOTIFICATION_TYPES } from './notification.service.js';

const POLL_INTERVAL_MS = 60_000; // every 60 seconds

// ---------- DB helpers ----------

/**
 * Find scheduled events whose scheduled_at falls within the given window.
 * e.g. windowStart = '23 hours 50 minutes', windowEnd = '24 hours 10 minutes'
 */
async function findScheduledEventsInWindow(windowStart, windowEnd) {
  const { rows } = await query(
    `SELECT id, title, scheduled_at
     FROM live_events
     WHERE status = 'scheduled'
       AND scheduled_at BETWEEN (NOW() + $1::interval) AND (NOW() + $2::interval)`,
    [windowStart, windowEnd]
  );
  return rows;
}

// ---------- Reminder passes ----------

function buildContext(event) {
  return (recipient) => ({
    email:       recipient.email,
    name:        recipient.name,
    eventTitle:  event.title,
    scheduledAt: event.scheduled_at,
  });
}

async function send24hReminders() {
  const events = await findScheduledEventsInWindow('23 hours 50 minutes', '24 hours 10 minutes');
  for (const event of events) {
    await notifyAllConfirmed(event.id, NOTIFICATION_TYPES.REMINDER_24H, buildContext(event))
      .catch(() => {});
  }
}

async function send1hReminders() {
  const events = await findScheduledEventsInWindow('50 minutes', '70 minutes');
  for (const event of events) {
    await notifyAllConfirmed(event.id, NOTIFICATION_TYPES.REMINDER_1H, buildContext(event))
      .catch(() => {});
  }
}

async function send10mReminders() {
  const events = await findScheduledEventsInWindow('8 minutes', '12 minutes');
  for (const event of events) {
    await notifyAllConfirmed(event.id, NOTIFICATION_TYPES.REMINDER_10M, buildContext(event))
      .catch(() => {});
  }
}

async function runPass() {
  await Promise.allSettled([
    send24hReminders(),
    send1hReminders(),
    send10mReminders(),
  ]);
}

// ---------- Worker lifecycle ----------

let _timer = null;

export function startNotificationWorker() {
  if (_timer) return;

  // Run once immediately so the first minute is covered on server restart
  runPass().catch(() => {});

  _timer = setInterval(() => {
    runPass().catch(() => {});
  }, POLL_INTERVAL_MS);
}

export function stopNotificationWorker() {
  if (_timer) {
    clearInterval(_timer);
    _timer = null;
  }
}

/**
 * Trigger event_live_now notifications.
 * Called directly from the controller when an event transitions to 'live'.
 * Fire-and-forget — does not block the HTTP response.
 */
export async function sendLiveNowNotifications(eventId, eventTitle, scheduledAt) {
  await notifyAllConfirmed(
    eventId,
    NOTIFICATION_TYPES.EVENT_LIVE_NOW,
    (recipient) => ({
      email:       recipient.email,
      name:        recipient.name,
      eventTitle,
      scheduledAt,
    })
  );
}
