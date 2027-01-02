import { pool, query } from '../../db/client.js';

export const createSession = async ({ userId, roomId }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize joins for this account using a standard row lock.
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);

    const upserted = await client.query(
      `INSERT INTO user_sessions (user_id, room_id, join_time, leave_time, last_join_time, total_duration, session_count)
       VALUES ($1, $2, NOW(), NULL, NOW(), INTERVAL '0 seconds', 0)
       ON CONFLICT ON CONSTRAINT user_sessions_user_id_unique DO UPDATE
       SET
         total_duration = user_sessions.total_duration + CASE
           -- Active in another room: close that session into totals.
           WHEN user_sessions.join_time IS NOT NULL AND user_sessions.room_id IS DISTINCT FROM EXCLUDED.room_id
             THEN GREATEST(INTERVAL '0 seconds', NOW() - user_sessions.join_time)
           ELSE INTERVAL '0 seconds'
         END,
         session_count = user_sessions.session_count + CASE
           WHEN user_sessions.join_time IS NOT NULL AND user_sessions.room_id IS DISTINCT FROM EXCLUDED.room_id
             THEN 1
           ELSE 0
         END,
         room_id = EXCLUDED.room_id,
         last_join_time = CASE
           -- New active session.
           WHEN user_sessions.join_time IS NULL THEN NOW()
           -- Room switch while active starts a fresh active segment.
           WHEN user_sessions.room_id IS DISTINCT FROM EXCLUDED.room_id THEN NOW()
           -- Same room duplicate join: keep existing last join.
           ELSE user_sessions.last_join_time
         END,
         join_time = CASE
           -- New active session.
           WHEN user_sessions.join_time IS NULL THEN NOW()
           -- Room switch while active starts a fresh active segment.
           WHEN user_sessions.room_id IS DISTINCT FROM EXCLUDED.room_id THEN NOW()
           -- Same room duplicate join: keep existing active start.
           ELSE user_sessions.join_time
         END,
         leave_time = CASE
           WHEN user_sessions.join_time IS NULL THEN NULL
           WHEN user_sessions.room_id IS DISTINCT FROM EXCLUDED.room_id THEN NULL
           ELSE user_sessions.leave_time
         END
       RETURNING id`,
      [userId, roomId]
    );

    await client.query('COMMIT');
    return upserted.rows[0].id;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

export const updateSessionLeaveTime = async (sessionId, userId = null) => {
  const result = await query(
       `UPDATE user_sessions
     SET
       total_duration = total_duration + CASE
         WHEN join_time IS NOT NULL
           THEN GREATEST(INTERVAL '0 seconds', NOW() - join_time)
         ELSE INTERVAL '0 seconds'
       END,
       session_count = session_count + CASE
         WHEN join_time IS NOT NULL THEN 1 ELSE 0
       END,
       last_leave_time = CASE
         WHEN join_time IS NOT NULL THEN NOW() ELSE last_leave_time
       END,
       leave_time = CASE
         WHEN join_time IS NOT NULL THEN NOW() ELSE leave_time
       END,
       join_time = NULL
     WHERE id = $1
       AND ($2::uuid IS NULL OR user_id = $2::uuid)
     RETURNING id`,
    [sessionId, userId]
  );
  return result.rowCount;
};

export const closeOpenSessionsForUser = async (userId) => {
  const result = await query(
    `UPDATE user_sessions
     SET
       total_duration = total_duration + CASE
         WHEN join_time IS NOT NULL
           THEN GREATEST(INTERVAL '0 seconds', NOW() - join_time)
         ELSE INTERVAL '0 seconds'
       END,
       session_count = session_count + CASE
         WHEN join_time IS NOT NULL THEN 1 ELSE 0
       END,
       last_leave_time = CASE
         WHEN join_time IS NOT NULL THEN NOW() ELSE last_leave_time
       END,
       leave_time = CASE
         WHEN join_time IS NOT NULL THEN NOW() ELSE leave_time
       END,
       join_time = NULL
     WHERE user_id = $1
       AND join_time IS NOT NULL`,
    [userId]
  );
  return result.rowCount;
};
