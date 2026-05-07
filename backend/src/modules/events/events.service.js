import { pool } from '../../db/client.js';

function normalizeGender(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === 'male' || normalized === 'female' ? normalized : null;
}

export async function joinEvent(eventId, user) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const gender = normalizeGender(user?.gender);
    if (!gender) {
      throw new Error('User gender must be male or female');
    }

    // 1) Idempotent behavior if user already joined.
    const existing = await client.query(
      `SELECT id
       FROM event_participants
       WHERE event_id = $1 AND user_id = $2`,
      [eventId, user.id]
    );

    if (existing.rowCount > 0) {
      await client.query('COMMIT');
      return { status: 'confirmed' };
    }

    // 2) Lock event row for safe slot checks.
    const eventRes = await client.query(
      `SELECT id, max_male_slots, max_female_slots
       FROM live_events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );

    if (eventRes.rowCount === 0) {
      throw new Error('Event not found');
    }

    const event = eventRes.rows[0];

    // 3) Count confirmed participants by gender.
    const countRes = await client.query(
      `SELECT COALESCE(NULLIF(gender, ''), NULLIF(gender_at_join, ''), 'unknown') AS gender_key,
              COUNT(*)::int AS count
       FROM event_participants
       WHERE event_id = $1
         AND status = 'confirmed'
       GROUP BY gender_key`,
      [eventId]
    );

    let maleCount = 0;
    let femaleCount = 0;

    for (const row of countRes.rows) {
      if (row.gender_key === 'male') maleCount = Number(row.count) || 0;
      if (row.gender_key === 'female') femaleCount = Number(row.count) || 0;
    }

    // 4) Availability check: only confirmed or full outcomes.
    if (
      (gender === 'male' && maleCount >= Number(event.max_male_slots)) ||
      (gender === 'female' && femaleCount >= Number(event.max_female_slots))
    ) {
      await client.query('ROLLBACK');
      return { status: 'full' };
    }

    // 5) Insert participant as confirmed.
    await client.query(
      `INSERT INTO event_participants (event_id, user_id, gender, gender_at_join, status, confirmed_at, updated_at)
       VALUES ($1, $2, $3, $3, 'confirmed', NOW(), NOW())`,
      [eventId, user.id, gender]
    );

    await client.query('COMMIT');
    return { status: 'confirmed' };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

