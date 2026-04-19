import { query, pool } from '../../db/client.js';

// Only these statuses count against slot capacity
const COUNTED_STATUSES = ['confirmed', 'joined_live'];
// Registration counts for event list display
const REGISTERED_STATUSES = ['waitlisted', 'confirmed', 'joined_live'];

/**
 * Count occupied slots per gender for an event.
 * Pass an active pg client to run inside a transaction.
 */
export async function getSlotCounts(eventId, client = null) {
  const run = (sql, params) =>
    client ? client.query(sql, params) : query(sql, params);

  const { rows } = await run(
    `SELECT gender_at_join, COUNT(*)::int AS count
     FROM event_participants
     WHERE event_id = $1
       AND status = ANY($2::text[])
     GROUP BY gender_at_join`,
    [eventId, COUNTED_STATUSES]
  );

  const counts = { male: 0, female: 0, other: 0 };
  for (const r of rows) {
    const g = normalizeGender(r.gender_at_join);
    counts[g] += r.count;
  }
  return counts;
}

/**
 * Count registered participants per gender for an event.
 * Includes waitlisted users for UI display in event cards.
 */
export async function getRegisteredCounts(eventId, client = null) {
  const run = (sql, params) =>
    client ? client.query(sql, params) : query(sql, params);

  const { rows } = await run(
    `SELECT gender_at_join, COUNT(*)::int AS count
     FROM event_participants
     WHERE event_id = $1
       AND status = ANY($2::text[])
     GROUP BY gender_at_join`,
    [eventId, REGISTERED_STATUSES]
  );

  const counts = { male: 0, female: 0, other: 0 };
  for (const r of rows) {
    const g = normalizeGender(r.gender_at_join);
    counts[g] += r.count;
  }
  return counts;
}

/**
 * Compute remaining available slots per gender.
 * Accepts a live_events row so slot limits are not re-fetched.
 */
export async function getAvailableSlots(event, client = null) {
  const used = await getSlotCounts(event.id, client);
  return {
    male: Math.max(0, event.max_male_slots - used.male),
    female: Math.max(0, event.max_female_slots - used.female),
    other: Math.max(0, event.max_other_slots - used.other),
  };
}

/**
 * Atomically reserve a slot for a user.
 * Locks the event row with SELECT FOR UPDATE to prevent race conditions.
 * Promotes a waitlisted participant to confirmed, or inserts confirmed directly.
 * Throws with statusCode if the event is closed or slots are full.
 */
export async function reserveSlot(eventId, userId, gender) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: eventRows } = await client.query(
      `SELECT id, status, max_male_slots, max_female_slots, max_other_slots
       FROM live_events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const event = eventRows[0];
    if (!event) {
      throw Object.assign(new Error('Event not found'), { statusCode: 404 });
    }
    if (!['scheduled', 'live'].includes(event.status)) {
      throw Object.assign(new Error('Event is not accepting participants'), { statusCode: 409 });
    }

    const gKey = normalizeGender(gender);
    const available = await getAvailableSlots(event, client);
    if (available[gKey] <= 0) {
      throw Object.assign(new Error(`No ${gKey} slots available`), { statusCode: 409 });
    }

    const { rows } = await client.query(
      `INSERT INTO event_participants
         (event_id, user_id, status, gender, gender_at_join, confirmed_at, updated_at)
       VALUES ($1, $2, 'confirmed', $3::varchar(10), $3::varchar(10), NOW(), NOW())
       ON CONFLICT (event_id, user_id) DO UPDATE SET
         status        = CASE
                           WHEN event_participants.status = 'waitlisted' THEN 'confirmed'
                           ELSE event_participants.status
                         END,
         gender        = CASE
                           WHEN event_participants.gender IS NULL
                             OR event_participants.gender = ''
                             OR event_participants.gender = 'unknown'
                             THEN EXCLUDED.gender
                           ELSE event_participants.gender
                         END,
         gender_at_join = CASE
                            WHEN event_participants.gender_at_join IS NULL
                              OR event_participants.gender_at_join = ''
                              THEN EXCLUDED.gender_at_join
                            ELSE event_participants.gender_at_join
                          END,
         confirmed_at  = CASE
                           WHEN event_participants.status = 'waitlisted' THEN NOW()
                           ELSE event_participants.confirmed_at
                         END,
         updated_at    = NOW()
       RETURNING *`,
      [eventId, userId, gKey]
    );

    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export function normalizeGender(gender) {
  const g = (gender || '').toLowerCase().trim();
  if (g === 'male') return 'male';
  if (g === 'female') return 'female';
  return 'other';
}
