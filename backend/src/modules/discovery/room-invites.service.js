import { pool } from '../../db/client.js';
import { conversation } from './chat.service.js';

const messages = {
  invite: 'Sent a private room invitation.',
  accept: 'Accepted the private room invitation.',
  decline: 'Declined the private room invitation.',
  cancel: 'Cancelled the private room invitation.',
};

export async function roomInvitation(userId, peer, action, inviteId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize competing invitations, responses and unmatches for this pair.
    const { rows } = await client.query(`
      ${conversation}
      SELECT m.id FROM matches m JOIN conversation c ON m.id = c.id
      WHERE m.ended_at IS NULL FOR UPDATE OF m`, [userId, peer]);
    const result = rows.length
      ? await changeInvitation(client, rows[0].id, userId, action, inviteId)
      : null;
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function changeInvitation(client, matchId, userId, action, inviteId) {
  const { rows: rooms } = await client.query(
    'SELECT r.id FROM rooms r JOIN couples c ON c.id = r.couple_id WHERE c.match_id = $1', [matchId]);
  if (rooms.length) return { conflict: 'A room already exists. Refresh the chat to enter it.' };

  await client.query(`
    UPDATE match_messages SET room_invite = 'expired'
    WHERE match_id = $1 AND room_invite = 'pending' AND created_at <= NOW() - INTERVAL '24 hours'`, [matchId]);

  if (action === 'invite') {
    const { rows } = await client.query(`
      INSERT INTO match_messages(match_id, sender_id, body, room_invite)
      VALUES ($1, $2, $3, 'pending') ON CONFLICT DO NOTHING RETURNING id`,
      [matchId, userId, messages.invite]);
    return rows.length ? { id: rows[0].id } : { conflict: 'An invitation is already pending.' };
  }

  const status = { accept: 'accepted', decline: 'declined', cancel: 'cancelled' }[action];
  const { rows } = await client.query(`
    UPDATE match_messages SET room_invite = $4
    WHERE match_id = $1 AND id = $2 AND room_invite = 'pending'
      AND (sender_id = $3) = $5::boolean RETURNING id`,
    [matchId, inviteId, userId, status, action === 'cancel']);
  if (!rows.length) return { conflict: 'This invitation is no longer available.' };

  await client.query('INSERT INTO match_messages(match_id, sender_id, body) VALUES ($1, $2, $3)',
    [matchId, userId, messages[action]]);
  if (action !== 'accept') return { status };

  // No invite code and no changes to either user's regular couple_members row.
  const result = await client.query(`
    WITH pair AS (
      INSERT INTO couples(match_id) VALUES ($1)
      ON CONFLICT (match_id) DO UPDATE SET match_id = EXCLUDED.match_id RETURNING id
    )
    INSERT INTO rooms(couple_id, empty_since) SELECT id, NOW() FROM pair RETURNING id`, [matchId]);
  return { status, roomId: result.rows[0].id };
}
