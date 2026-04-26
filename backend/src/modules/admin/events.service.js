import { query } from '../../db/client.js';

function toPositiveInteger(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${fieldName}`);
  }
  return parsed;
}

function parseFutureTimestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid start_time');
  }
  if (date.getTime() <= Date.now()) {
    throw new Error('Start time must be in future');
  }
  return date.toISOString();
}

export function validateEvent(data = {}) {
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  if (!title) throw new Error('Title required');

  const start_time = parseFutureTimestamp(data.start_time);
  const duration_minutes = toPositiveInteger(data.duration_minutes, 'duration_minutes');
  const max_male_slots = toPositiveInteger(data.max_male_slots, 'max_male_slots');
  const max_female_slots = toPositiveInteger(data.max_female_slots, 'max_female_slots');
  const total_rounds = toPositiveInteger(data.total_rounds, 'total_rounds');
  const match_duration_sec = toPositiveInteger(data.match_duration_sec, 'match_duration_sec');

  const totalMatchTime = total_rounds * match_duration_sec;
  if (totalMatchTime > duration_minutes * 60) {
    throw new Error('Duration too short for rounds');
  }

  const description =
    typeof data.description === 'string' && data.description.trim()
      ? data.description.trim()
      : null;

  return {
    title,
    description,
    start_time,
    duration_minutes,
    max_male_slots,
    max_female_slots,
    total_rounds,
    match_duration_sec,
  };
}

export async function createEvent(data, hostUserId = null) {
  const normalized = validateEvent(data);

  const result = await query(
    `INSERT INTO live_events (
      title,
      description,
      host_user_id,
      start_time,
      scheduled_at,
      duration_minutes,
      max_male_slots,
      max_female_slots,
      total_rounds,
      match_duration_sec,
      state,
      status,
      is_active
    )
    VALUES ($1,$2,$3,$4,$4,$5,$6,$7,$8,$9,'scheduled','scheduled',TRUE)
    RETURNING *`,
    [
      normalized.title,
      normalized.description,
      hostUserId,
      normalized.start_time,
      normalized.duration_minutes,
      normalized.max_male_slots,
      normalized.max_female_slots,
      normalized.total_rounds,
      normalized.match_duration_sec,
    ]
  );

  return result.rows[0];
}

export async function deleteEvent(eventId) {
  const result = await query(
    `DELETE FROM live_events
     WHERE id = $1
     RETURNING id, title, status`,
    [eventId]
  );

  if (result.rowCount === 0) {
    throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  }

  return result.rows[0];
}

export async function getDashboardAnalytics() {
  const [summaryRes, eventsRes, registrationsRes] = await Promise.all([
    query(
      `SELECT
         (SELECT COUNT(*)::int FROM live_events) AS total_events,
         (SELECT COUNT(*)::int FROM live_events WHERE status = 'scheduled') AS scheduled_events,
         (SELECT COUNT(*)::int FROM live_events WHERE status = 'live') AS live_events,
         (SELECT COUNT(*)::int FROM live_events WHERE status = 'ended') AS ended_events,
         (SELECT COUNT(*)::int FROM live_events WHERE status = 'cancelled') AS cancelled_events,
         (SELECT COUNT(*)::int FROM event_participants) AS total_registrations,
         (SELECT COUNT(DISTINCT user_id)::int FROM event_participants) AS registered_users,
         (SELECT COUNT(*)::int FROM users WHERE is_verified = TRUE) AS verified_users`
    ),
    query(
      `SELECT
         le.id,
         le.title,
         le.status,
         le.description,
         COALESCE(le.start_time, le.scheduled_at) AS start_time,
         le.duration_minutes,
         le.total_rounds,
         le.match_duration_sec,
         le.created_at,
         COUNT(ep.user_id)::int AS registrations,
         COUNT(*) FILTER (WHERE ep.status = 'waitlisted')::int AS waitlisted_count,
         COUNT(*) FILTER (WHERE ep.status = 'confirmed')::int AS confirmed_count,
         COUNT(*) FILTER (WHERE ep.status = 'joined_live')::int AS joined_live_count
       FROM live_events le
       LEFT JOIN event_participants ep ON ep.event_id = le.id
       GROUP BY le.id
       ORDER BY COALESCE(le.start_time, le.scheduled_at) DESC NULLS LAST`
    ),
    query(
      `SELECT
         ep.id,
         ep.event_id,
         le.title AS event_title,
         ep.status,
         u.name,
         u.email,
         u.is_verified,
         COALESCE(ep.confirmed_at, ep.joined_waitlist_at, ep.created_at) AS registered_at
       FROM event_participants ep
       JOIN users u ON u.id = ep.user_id
       JOIN live_events le ON le.id = ep.event_id
       ORDER BY registered_at DESC NULLS LAST, ep.created_at DESC`
    ),
  ]);

  return {
    summary: summaryRes.rows[0],
    events: eventsRes.rows,
    users: registrationsRes.rows,
  };
}
