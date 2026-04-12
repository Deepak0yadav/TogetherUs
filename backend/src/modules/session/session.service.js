import { query } from '../../db/client.js';

export const createSession = async ({ userId, roomId }) => {
  const result = await query(
    `INSERT INTO user_sessions (user_id, room_id, join_time)
     VALUES ($1, $2, NOW())
     RETURNING id`,
    [userId, roomId]
  );
  return result.rows[0].id;
};

export const updateSessionLeaveTime = async (sessionId) => {
  await query(
    `UPDATE user_sessions
     SET leave_time = NOW()
     WHERE id = $1`,
    [sessionId]
  );
};
