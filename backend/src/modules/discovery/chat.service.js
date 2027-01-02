import { PRIVATE_ROOM_EMPTY_GRACE_SECONDS } from '../room/constants.js';
import { query } from '../../db/client.js';
import { eligibleProfiles, notBlocked } from './discovery.service.js';

// Scope every read and write to the authenticated user's current mutual matches.
// Pausing discovery hides the conversation without deleting it.
export const activeMatches = `
  SELECT m.id, m.created_at,
    CASE WHEN m.user_low = $1 THEN m.user_high ELSE m.user_low END AS peer
  FROM matches m
  WHERE (m.user_low = $1 OR m.user_high = $1) AND m.ended_at IS NULL
    AND EXISTS (SELECT 1 ${eligibleProfiles} AND p.user_id = $1)
    AND EXISTS (SELECT 1 ${eligibleProfiles} AND ${notBlocked}
      AND p.user_id = CASE WHEN m.user_low = $1 THEN m.user_high ELSE m.user_low END)`;

export const conversation = `WITH conversation AS (
  ${activeMatches}
    AND m.user_low = LEAST($1::uuid, $2::uuid)
    AND m.user_high = GREATEST($1::uuid, $2::uuid)
)`;

export async function getUnreadCount(userId) {
  const { rows } = await query(`
    SELECT count(*)::int AS unread FROM (${activeMatches}) m
    JOIN match_messages msg ON msg.match_id = m.id
    WHERE msg.sender_id = m.peer AND msg.read_at IS NULL`, [userId]);
  return rows[0];
}

export async function listChats(userId) {
  const { rows } = await query(`
    SELECT p.user_id, p.display_name, p.gender, p.avatar_url, p.additional_photo_urls,
      p.avatar_selection, p.custom_avatar_url,
      COALESCE(latest.created_at, m.created_at) AS "updatedAt",
      left(latest.body, 120) AS preview, latest.sender_id = $1 AS mine,
      (SELECT count(*)::int FROM match_messages msg WHERE msg.match_id = m.id
        AND msg.sender_id = m.peer AND msg.read_at IS NULL) AS unread
    FROM (${activeMatches}) m JOIN public_profiles p ON p.user_id = m.peer
    LEFT JOIN LATERAL (
      SELECT body, sender_id, created_at FROM match_messages WHERE match_id = m.id
      ORDER BY created_at DESC, id DESC LIMIT 1
    ) latest ON true
    ORDER BY "updatedAt" DESC, p.user_id DESC`, [userId]);
  return { chats: rows, unread: rows.reduce((total, chat) => total + chat.unread, 0) };
}

const PAGE_SIZE = 40;

export async function getMessages(userId, peer, before) {
  const { rows } = await query(`
    ${conversation}
    SELECT msg.id, msg.body, msg.created_at AS "createdAt", msg.sender_id = $1 AS mine,
      r.id AS "roomId", pending.id AS "inviteId", pending.sender_id = $1 AS "invitedByMe",
      pending.created_at + INTERVAL '24 hours' AS "expiresAt"
    FROM conversation c
    LEFT JOIN couples pair ON pair.match_id = c.id
    LEFT JOIN rooms r ON r.couple_id = pair.id
      AND (r.empty_since IS NULL OR r.empty_since > NOW() - make_interval(secs => $5::double precision))
    LEFT JOIN match_messages pending ON pending.match_id = c.id AND pending.room_invite = 'pending'
      AND pending.created_at > NOW() - INTERVAL '24 hours'
    LEFT JOIN match_messages msg ON msg.match_id = c.id
      AND ($3::uuid IS NULL OR (msg.created_at, msg.id) < (
        SELECT created_at, id FROM match_messages WHERE match_id = c.id AND id = $3))
    ORDER BY msg.created_at DESC, msg.id DESC LIMIT $4`, [userId, peer, before, PAGE_SIZE + 1, PRIVATE_ROOM_EMPTY_GRACE_SECONDS]);
  if (!rows.length) return null;
  const { roomId, inviteId, invitedByMe, expiresAt } = rows[0];
  return {
    roomId,
    invitation: inviteId ? { id: inviteId, mine: invitedByMe, expiresAt } : null,
    messages: rows.filter(row => row.id).slice(0, PAGE_SIZE).reverse()
      .map(({ id, body, createdAt, mine }) => ({ id, body, createdAt, mine })),
    hasOlder: rows.length > PAGE_SIZE,
  };
}

export async function sendMessage(userId, peer, body) {
  const { rows } = await query(`
    ${conversation}
    INSERT INTO match_messages(match_id, sender_id, body)
    SELECT id, $1, $3 FROM conversation
    RETURNING id, body, created_at AS "createdAt", true AS mine`, [userId, peer, body]);
  return rows[0];
}

// A new arrival after the displayed message must stay unread, even if the
// acknowledgement was delayed. The boundary must belong to this conversation.
export async function markRead(userId, peer, through) {
  const { rows } = await query(`
    ${conversation}, boundary AS (
      SELECT msg.* FROM match_messages msg JOIN conversation c ON c.id = msg.match_id
      WHERE msg.id = $3 AND msg.sender_id = $2
    ), updated AS (
      UPDATE match_messages msg SET read_at = NOW() FROM boundary b
      WHERE msg.match_id = b.match_id AND msg.sender_id = $2 AND msg.read_at IS NULL
        AND (msg.created_at, msg.id) <= (b.created_at, b.id)
      RETURNING msg.id
    )
    SELECT (SELECT count(*)::int FROM updated) AS changed FROM boundary`, [userId, peer, through]);
  return rows[0];
}
