import { getRedis, trialRoomKey, trialStayKey } from '../../db/redis.js';
import { query, pool } from '../../db/client.js';

const TRIAL_DURATION_MS = 30 * 60 * 1000;

export async function getTrialRoom(roomId) {
  const redis = getRedis();
  const raw = await redis.get(trialRoomKey(roomId));
  if (!raw) return null;
  return JSON.parse(raw);
}

export async function markStayLonger(roomId, userId) {
  const redis = getRedis();
  const raw = await redis.get(trialRoomKey(roomId));
  if (!raw) throw new Error('Trial room not found or expired');

  const data = JSON.parse(raw);
  if (data.user1_id !== userId && data.user2_id !== userId) {
    if (data.fromUserId !== userId && data.toUserId !== userId) {
      throw new Error('Not a participant of this trial room');
    }
  }

  const isFrom = data.fromUserId === userId;
  const field = isFrom ? 'user1StayLonger' : 'user2StayLonger';
  data[field] = true;

  const ttlRemaining = await redis.ttl(trialRoomKey(roomId));
  await redis.setex(trialRoomKey(roomId), Math.max(ttlRemaining, 120), JSON.stringify(data));

  const bothStayed = data.user1StayLonger && data.user2StayLonger;
  return { bothStayed, data };
}

export async function createCoupleFromTrial(user1Id, user2Id, trialId, {
  originLobbyId = null,
  originLobbyName = null,
} = {}) {
  const client = await pool.connect();
  let coupleId, newRoomId;

  try {
    await client.query('BEGIN');

    // Remove any existing couple memberships for both users (user_id is unique in couple_members)
    await client.query('DELETE FROM couple_members WHERE user_id = ANY($1)', [[user1Id, user2Id]]);

    // Create couple (no invite code — trial-based connection)
    const { rows: coupleRows } = await client.query(
      `INSERT INTO couples DEFAULT VALUES RETURNING id`,
      []
    );
    coupleId = coupleRows[0].id;

    // Add both members
    await client.query(
      `INSERT INTO couple_members (couple_id, user_id, role) VALUES ($1, $2, 'member'), ($1, $3, 'member')`,
      [coupleId, user1Id, user2Id]
    );

    // Create their shared room, storing where both users came from so they can return
    const { rows: roomRows } = await client.query(
      `INSERT INTO rooms (couple_id, layout_json, origin_lobby_id, origin_lobby_name)
       VALUES ($1, '{"furniture":[],"theme":"night"}', $2, $3)
       RETURNING id`,
      [coupleId, originLobbyId || null, originLobbyName || null]
    );
    newRoomId = roomRows[0].id;

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  // Log trial outcome (non-critical, outside transaction)
  try {
    await query(
      `INSERT INTO trial_room_outcomes (room_id, user1_id, user2_id, extended, resulted_in_couple, ended_at)
       VALUES ($1, $2, $3, TRUE, TRUE, NOW())`,
      [trialId, user1Id, user2Id]
    );
  } catch {
    // non-critical analytics
  }

  const redis = getRedis();
  await redis.del(trialRoomKey(trialId));

  return { coupleId, roomId: newRoomId };
}

export async function endTrialRoom(roomId, user1Id, user2Id) {
  try {
    await query(
      `INSERT INTO trial_room_outcomes (room_id, user1_id, user2_id, extended, resulted_in_couple, ended_at)
       VALUES ($1, $2, $3, FALSE, FALSE, NOW())
       ON CONFLICT DO NOTHING`,
      [roomId, user1Id, user2Id]
    );
  } catch {
    // non-critical
  }
  const redis = getRedis();
  await redis.del(trialRoomKey(roomId));
}
