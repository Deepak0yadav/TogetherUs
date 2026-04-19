import { query } from '../../db/client.js';
import { getSlotCounts, getAvailableSlots, getRegisteredCounts, normalizeGender } from './slot.service.js';

// Allowed event state transitions
const EVENT_TRANSITIONS = {
  scheduled: ['live', 'cancelled'],
  live:      ['ended', 'cancelled'],
  ended:     [],
  cancelled: [],
};

// Allowed participant state transitions
const PARTICIPANT_TRANSITIONS = {
  waitlisted:  ['confirmed', 'no_show'],
  confirmed:   ['joined_live', 'no_show'],
  joined_live: ['left_live'],
  left_live:   [],
  no_show:     [],
};

// Columns returned on event queries
const EVENT_COLS = `
  id, title, description, host_user_id, status,
  scheduled_at, live_at, ended_at,
  max_male_slots, max_female_slots, max_other_slots,
  duration_minutes, metadata, created_at, updated_at
`;

export async function createEvent({
  title,
  description,
  host_user_id,
  scheduled_at,
  max_male_slots = 10,
  max_female_slots = 10,
  max_other_slots = 5,
  duration_minutes = 60,
  metadata = {},
}) {
  const { rows } = await query(
    `INSERT INTO live_events
       (title, description, host_user_id, scheduled_at,
        max_male_slots, max_female_slots, max_other_slots,
        duration_minutes, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING ${EVENT_COLS}`,
    [
      title,
      description ?? null,
      host_user_id ?? null,
      scheduled_at,
      max_male_slots,
      max_female_slots,
      max_other_slots,
      duration_minutes,
      JSON.stringify(metadata),
    ]
  );
  return rows[0];
}

export async function getEvent(eventId) {
  const { rows } = await query(
    `SELECT ${EVENT_COLS} FROM live_events WHERE id = $1`,
    [eventId]
  );
  return rows[0] ?? null;
}

export async function listEvents({ status, limit = 20, offset = 0 } = {}) {
  const params = [];
  const conditions = [];

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit, offset);

  const { rows } = await query(
    `SELECT ${EVENT_COLS}
     FROM live_events
     ${where}
     ORDER BY scheduled_at ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const enriched = await Promise.all(
    rows.map(async (event) => {
      const [used_slots, registered_slots, available_slots, participantStatsRes] = await Promise.all([
        getSlotCounts(event.id),
        getRegisteredCounts(event.id),
        getAvailableSlots(event),
        query(
          `SELECT
             COUNT(*)::int AS joined_count,
             COUNT(*) FILTER (WHERE status = 'waitlisted')::int AS waitlist_count
           FROM event_participants
           WHERE event_id = $1`,
          [event.id]
        ),
      ]);

      return {
        ...event,
        used_slots,
        registered_slots,
        available_slots,
        joined_count: Number(participantStatsRes.rows[0]?.joined_count ?? 0),
        waitlist_count: Number(participantStatsRes.rows[0]?.waitlist_count ?? 0),
      };
    })
  );

  return enriched;
}

/**
 * Advance an event through the state machine.
 * Sets live_at / ended_at timestamps automatically.
 */
export async function transitionEventStatus(eventId, newStatus) {
  const event = await getEvent(eventId);
  if (!event) throw Object.assign(new Error('Event not found'), { statusCode: 404 });

  const allowed = EVENT_TRANSITIONS[event.status] ?? [];
  if (!allowed.includes(newStatus)) {
    throw Object.assign(
      new Error(`Cannot transition event from '${event.status}' to '${newStatus}'`),
      { statusCode: 409 }
    );
  }

  const extra =
    newStatus === 'live'   ? ', live_at = NOW()' :
    newStatus === 'ended'  ? ', ended_at = NOW()' :
    '';

  const { rows } = await query(
    `UPDATE live_events
     SET status = $1, updated_at = NOW() ${extra}
     WHERE id = $2
     RETURNING ${EVENT_COLS}`,
    [newStatus, eventId]
  );
  return rows[0];
}

/**
 * Full snapshot for real-time broadcast: event + slot counts.
 */
export async function getEventSnapshot(eventId) {
  const event = await getEvent(eventId);
  if (!event) return null;
  const [used, registered, available, participantStatsRes] = await Promise.all([
    getSlotCounts(eventId),
    getRegisteredCounts(eventId),
    getAvailableSlots(event),
    query(
      `SELECT
         COUNT(*)::int AS joined_count,
         COUNT(*) FILTER (WHERE status = 'waitlisted')::int AS waitlist_count
       FROM event_participants
       WHERE event_id = $1`,
      [eventId]
    ),
  ]);
  return {
    event,
    used_slots: used,
    registered_slots: registered,
    available_slots: available,
    joined_count: Number(participantStatsRes.rows[0]?.joined_count ?? 0),
    waitlist_count: Number(participantStatsRes.rows[0]?.waitlist_count ?? 0),
  };
}

/**
 * Add a user to the waitlist. Idempotent — returns existing row if already registered.
 */
export async function joinWaitlist(eventId, userId, gender) {
  const event = await getEvent(eventId);
  if (!event) throw Object.assign(new Error('Event not found'), { statusCode: 404 });
  if (!['scheduled', 'live'].includes(event.status)) {
    throw Object.assign(new Error('Event is not open for registration'), { statusCode: 409 });
  }

  const gKey = normalizeGender(gender);
  const { rows } = await query(
    `INSERT INTO event_participants
       (event_id, user_id, status, gender, gender_at_join, joined_waitlist_at, updated_at)
     VALUES ($1, $2, 'waitlisted', $3::varchar(10), $3::varchar(10), NOW(), NOW())
     ON CONFLICT (event_id, user_id) DO NOTHING
     RETURNING *`,
    [eventId, userId, gKey]
  );

  if (rows.length === 0) {
    const { rows: existing } = await query(
      `SELECT * FROM event_participants WHERE event_id = $1 AND user_id = $2`,
      [eventId, userId]
    );
    return { participant: existing[0], created: false };
  }
  return { participant: rows[0], created: true };
}

export async function getParticipant(eventId, userId) {
  const { rows } = await query(
    `SELECT * FROM event_participants WHERE event_id = $1 AND user_id = $2`,
    [eventId, userId]
  );
  return rows[0] ?? null;
}

/**
 * Advance a participant through the state machine.
 * Sets confirmed_at / joined_live_at / left_live_at automatically.
 */
export async function updateParticipantStatus(eventId, userId, newStatus) {
  const participant = await getParticipant(eventId, userId);
  if (!participant) throw Object.assign(new Error('Participant not found'), { statusCode: 404 });

  const allowed = PARTICIPANT_TRANSITIONS[participant.status] ?? [];
  if (!allowed.includes(newStatus)) {
    throw Object.assign(
      new Error(`Cannot transition participant from '${participant.status}' to '${newStatus}'`),
      { statusCode: 409 }
    );
  }

  const extra =
    newStatus === 'confirmed'   ? ', confirmed_at = NOW()' :
    newStatus === 'joined_live' ? ', joined_live_at = NOW()' :
    newStatus === 'left_live'   ? ', left_live_at = NOW()' :
    '';

  const { rows } = await query(
    `UPDATE event_participants
     SET status = $1, updated_at = NOW() ${extra}
     WHERE event_id = $2 AND user_id = $3
     RETURNING *`,
    [newStatus, eventId, userId]
  );
  return rows[0];
}
