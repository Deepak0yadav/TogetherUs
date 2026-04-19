import { pool, query } from '../../db/client.js';

export const createSession = async ({ userId, roomId }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1::text))', [String(userId)]);

    const existingOpen = await client.query(
      `SELECT id, room_id
       FROM user_sessions
       WHERE user_id = $1
         AND leave_time IS NULL
       ORDER BY join_time DESC
       LIMIT 1
       FOR UPDATE`,
      [userId]
    );

    if (existingOpen.rowCount > 0) {
      const openRow = existingOpen.rows[0];
      if (String(openRow.room_id) === String(roomId)) {
        await client.query('COMMIT');
        return openRow.id;
      }

      await client.query(
        `UPDATE user_sessions
         SET leave_time = NOW()
         WHERE id = $1
           AND leave_time IS NULL`,
        [openRow.id]
      );
    }

    const inserted = await client.query(
      `INSERT INTO user_sessions (user_id, room_id, join_time)
       VALUES ($1, $2, NOW())
       RETURNING id`,
      [userId, roomId]
    );

    await client.query('COMMIT');
    return inserted.rows[0].id;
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
     SET leave_time = NOW()
     WHERE id = $1
       AND leave_time IS NULL
       AND ($2::uuid IS NULL OR user_id = $2::uuid)
     RETURNING id`,
    [sessionId, userId]
  );
  return result.rowCount;
};

export const closeOpenSessionsForUser = async (userId) => {
  const result = await query(
    `UPDATE user_sessions
     SET leave_time = NOW()
     WHERE user_id = $1
       AND leave_time IS NULL`,
    [userId]
  );
  return result.rowCount;
};
