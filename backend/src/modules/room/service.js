import { activeMatches } from '../discovery/chat.service.js';
import { query } from '../../db/client.js';
import { PRIVATE_ROOM_EMPTY_GRACE_SECONDS } from './constants.js';

const DEFAULT_LAYOUT = { furniture: [], theme: 'night' };
const ACTIVE_ROOM_WHERE_SQL =
  'empty_since IS NULL OR empty_since > NOW() - make_interval(secs => $2::double precision)';

export async function getRoomByCoupleId(coupleId) {
  const { rows } = await query(
    `
      SELECT id, couple_id, layout_json, created_at, updated_at, empty_since
      FROM rooms
      WHERE couple_id = $1
        AND (${ACTIVE_ROOM_WHERE_SQL})
    `,
    [coupleId, PRIVATE_ROOM_EMPTY_GRACE_SECONDS]
  );
  return rows[0];
}

export async function getRoomById(roomId) {
  const { rows } = await query(
    `
      SELECT id, couple_id, layout_json, created_at, updated_at, empty_since
      FROM rooms
      WHERE id = $1
        AND (${ACTIVE_ROOM_WHERE_SQL})
    `,
    [roomId, PRIVATE_ROOM_EMPTY_GRACE_SECONDS]
  );
  return rows[0];
}

export async function updateRoomLayout(roomId, layoutJson) {
  await query(
    'UPDATE rooms SET layout_json = $1, updated_at = NOW() WHERE id = $2',
    [JSON.stringify(layoutJson), roomId]
  );
  return getRoomById(roomId);
}

// Match rooms use Discover names and have no entry in the code-based membership table.
export async function getRoomAccess(userId, roomId) {
  const { rows } = await query(`
    SELECT r.id, CASE WHEN c.match_id IS NOT NULL THEN
      COALESCE(NULLIF(trim(p.display_name), ''), 'Player') END AS "matchName"
    FROM rooms r JOIN couples c ON c.id = r.couple_id
    LEFT JOIN public_profiles p ON p.user_id = $1
    WHERE r.id = $3 AND (${ACTIVE_ROOM_WHERE_SQL}) AND (
      (c.match_id IS NULL AND EXISTS (SELECT 1 FROM couple_members cm
        WHERE cm.couple_id = c.id AND cm.user_id = $1))
      OR c.match_id IN (SELECT id FROM (${activeMatches}) active)
    )`, [userId, PRIVATE_ROOM_EMPTY_GRACE_SECONDS, roomId]);
  return rows[0];
}

export async function getRoomIdForUser(userId, requestedId) {
  if (requestedId) return (await getRoomAccess(userId, requestedId))?.id;
  const { rows } = await query(
    `SELECT r.id FROM rooms r
     JOIN couples c ON c.id = r.couple_id
     JOIN couple_members cm ON cm.couple_id = c.id
     WHERE cm.user_id = $1
       AND (${ACTIVE_ROOM_WHERE_SQL})`,
    [userId, PRIVATE_ROOM_EMPTY_GRACE_SECONDS]
  );
  return rows[0]?.id;
}

export async function getCoupleMembers(coupleId) {
  const { rows } = await query(
    'SELECT user_id FROM couple_members WHERE couple_id = $1',
    [coupleId]
  );
  return rows.map((r) => r.user_id);
}

export async function getAnyRoomByCoupleId(coupleId) {
  const { rows } = await query(
    `
      SELECT id, couple_id, layout_json, created_at, updated_at, empty_since
      FROM rooms
      WHERE couple_id = $1
    `,
    [coupleId]
  );
  return rows[0];
}

export async function createRoomForCouple(coupleId, layoutJson = DEFAULT_LAYOUT) {
  const { rows } = await query(
    `
      INSERT INTO rooms (couple_id, layout_json, empty_since)
      VALUES ($1, $2, NULL)
      RETURNING id, couple_id, layout_json, created_at, updated_at, empty_since
    `,
    [coupleId, JSON.stringify(layoutJson || DEFAULT_LAYOUT)]
  );
  return rows[0];
}
