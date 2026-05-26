import { query } from '../../db/client.js';

export async function blockUser(blockerId, blockedId, { roomId = null } = {}) {
  if (blockerId === blockedId) throw new Error('Cannot block yourself');
  await query(
    `INSERT INTO blocks (blocker_id, blocked_id, room_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (blocker_id, blocked_id) DO NOTHING`,
    [blockerId, blockedId, roomId || null]
  );
}

export async function unblockUser(blockerId, blockedId) {
  await query(
    `DELETE FROM blocks WHERE blocker_id = $1 AND blocked_id = $2`,
    [blockerId, blockedId]
  );
}

// Returns array of blocked user IDs — used by lobby-handlers.js for real-time enforcement
export async function getBlockList(blockerId) {
  const { rows } = await query(
    `SELECT blocked_id FROM blocks WHERE blocker_id = $1`,
    [blockerId]
  );
  return rows.map((r) => r.blocked_id);
}

// Returns block list with profile data — used by the REST "my blocks" endpoint
export async function getMyBlocks(blockerId) {
  const { rows } = await query(
    `SELECT b.blocked_id, b.created_at, b.room_id, pp.display_name, pp.avatar_url
     FROM blocks b
     LEFT JOIN public_profiles pp ON pp.user_id = b.blocked_id
     WHERE b.blocker_id = $1
     ORDER BY b.created_at DESC`,
    [blockerId]
  );
  return rows;
}

export async function reportUser(reporterId, reportedId, { reason, details, context } = {}) {
  if (reporterId === reportedId) throw new Error('Cannot report yourself');
  if (!reason || typeof reason !== 'string') throw new Error('reason is required');
  await query(
    `INSERT INTO reports (reporter_id, reported_id, reason, details, context)
     VALUES ($1, $2, $3, $4, $5)`,
    [reporterId, reportedId, reason.trim(), details?.trim() || null, context?.trim() || null]
  );
}
