import { query } from '../../db/client.js';
import { getRedis, lobbyRoomsKey, lobbyInstanceActiveKey, lobbyInstancePositionKey } from '../../db/redis.js';
import crypto from 'crypto';

const LOBBY_EXPIRY_MINUTES = 2;
const MAX_LOBBY_NAME_LENGTH = 50;

// The one permanent lobby — always in Redis, never expired.
export const DEFAULT_LOBBY_ID = 'DEFAULT-LOBBY-001';

/**
 * Guarantee the default lobby row exists in the DB and is present in the
 * Redis active-lobby set.  Called before every directory fetch.
 */
export async function ensureDefaultLobby() {
  const redis = getRedis();

  // Fast path: already in the Redis active set — skip all DB writes.
  // This turns every repeated call (15 s poll × N clients) into a single
  // cheap O(1) Redis SISMEMBER instead of 2 sequential DB round-trips.
  const alreadyActive = await redis.sismember(lobbyRoomsKey(), DEFAULT_LOBBY_ID);
  if (alreadyActive) return;

  // Slow path (cold start / Redis flush): upsert the DB row then re-add.
  // Use only columns guaranteed to exist in the base schema; is_default is
  // stamped separately so older deployments without the column don't break.
  await query(
    `INSERT INTO public_lobbies (lobby_id, name, vibe_tag, is_system_generated, status)
     VALUES ($1, 'Default Lobby', 'Chill Vibes', TRUE, 'active')
     ON CONFLICT (lobby_id) DO UPDATE
       SET status = 'active', last_active_at = NOW()`,
    [DEFAULT_LOBBY_ID],
  );
  try {
    await query(
      `UPDATE public_lobbies SET is_default = TRUE WHERE lobby_id = $1`,
      [DEFAULT_LOBBY_ID],
    );
  } catch { /* column not yet migrated — harmless */ }

  await redis.sadd(lobbyRoomsKey(), DEFAULT_LOBBY_ID);
}

/**
 * Generate a human-readable lobby code: LBY-XXXX-XXXX
 */
function generateLobbyCode() {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `LBY-${part()}-${part()}`;
}

/**
 * Create a new public lobby (user-created or system-generated)
 */
export async function createPublicLobby({
  createdBy = null,
  name = null,
  vibeTag = null,
  capacity = 20,
  genderBalanceEnabled = true,
  isSystemGenerated = false,
}) {
  if (capacity < 2 || capacity > 20) throw new Error('Capacity must be between 2 and 20');
  if (name && name.length > MAX_LOBBY_NAME_LENGTH) {
    throw new Error(`Lobby name cannot exceed ${MAX_LOBBY_NAME_LENGTH} characters`);
  }

  // Generate collision-safe readable code
  let lobbyId;
  for (let i = 0; i < 5; i++) {
    const candidate = generateLobbyCode();
    const { rows } = await query('SELECT 1 FROM public_lobbies WHERE lobby_id = $1', [candidate]);
    if (!rows.length) { lobbyId = candidate; break; }
  }
  if (!lobbyId) lobbyId = crypto.randomBytes(8).toString('hex'); // extremely unlikely fallback

  const { rows } = await query(
    `INSERT INTO public_lobbies
       (lobby_id, name, vibe_tag, created_by, capacity, gender_balance_enabled, is_system_generated, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
     RETURNING *`,
    [lobbyId, name, vibeTag, createdBy, capacity, genderBalanceEnabled, isSystemGenerated],
  );

  const redis = getRedis();
  await redis.sadd(lobbyRoomsKey(), lobbyId);

  if (createdBy) {
    await logLobbyEvent(lobbyId, createdBy, 'create', { name, vibeTag, capacity, genderBalanceEnabled });
  }

  return rows[0];
}

/**
 * Get lobby metadata from database
 */
export async function getLobbyMetadata(lobbyId) {
  const { rows } = await query('SELECT * FROM public_lobbies WHERE lobby_id = $1', [lobbyId]);
  return rows[0] || null;
}

/**
 * Get all active lobbies with real-time occupancy data.
 * The default lobby is always included even when it has 0 users.
 */
export async function getActiveLobbies({ includeExpired = false } = {}) {
  // Best-effort: a DB/Redis hiccup here must not kill the entire directory.
  try { await ensureDefaultLobby(); } catch { /* non-fatal — serve what Redis has */ }

  const redis = getRedis();
  const lobbyIds = await redis.smembers(lobbyRoomsKey());

  if (!lobbyIds.length) return [];

  const statusFilter = includeExpired ? '' : `AND status = 'active'`;
  const { rows: lobbies } = await query(
    `SELECT pl.*,
            u.name AS creator_name,
            COALESCE(ps.total_pairs_matched, 0)::int AS total_pairs_matched
     FROM public_lobbies pl
     LEFT JOIN users u ON u.id = pl.created_by
     -- join stats even if the lobby later expires (no FK, always persists)
     LEFT JOIN public_room_pair_stats ps ON ps.lobby_id = pl.lobby_id
     WHERE pl.lobby_id = ANY($1) ${statusFilter}
     ORDER BY (pl.lobby_id = $2) DESC, pl.last_active_at DESC, pl.created_at DESC`,
    [lobbyIds, DEFAULT_LOBBY_ID],
  );

  // Real-time occupancy: count only visible users (exclude __reserved in-flight
  // placeholders and users hidden inside private rooms).  scard() would count
  // all active-set members and diverge from the socket-event-based counter.
  //
  // Two-pipeline approach keeps this to 2 Redis round-trips regardless of
  // lobby count: one SMEMBERS per lobby, then one MGET for all position keys.
  const smemPipeline = redis.pipeline();
  lobbies.forEach(({ lobby_id }) => smemPipeline.smembers(lobbyInstanceActiveKey(lobby_id)));
  const smemResults = await smemPipeline.exec();

  // Flatten all position keys across lobbies for a single MGET
  const allPositionKeys = [];
  const lobbyRanges = lobbies.map((lobby, i) => {
    const [err, userIds] = smemResults[i];
    const start = allPositionKeys.length;
    if (!err && Array.isArray(userIds)) {
      userIds.forEach((uid) => allPositionKeys.push(lobbyInstancePositionKey(lobby.lobby_id, uid)));
    }
    return start;
  });

  const positionValues = allPositionKeys.length > 0
    ? await redis.mget(...allPositionKeys)
    : [];

  return lobbies.map((lobby, i) => {
    const start = lobbyRanges[i];
    const end = i + 1 < lobbyRanges.length ? lobbyRanges[i + 1] : allPositionKeys.length;
    let visibleCount = 0;
    for (let j = start; j < end; j++) {
      const raw = positionValues[j];
      if (!raw) continue;
      try {
        const d = JSON.parse(raw);
        if (!d.__reserved && !d.hiddenFromLobby && !d.inPrivateRoom) visibleCount++;
      } catch { /* skip malformed entries */ }
    }
    return {
      ...lobby,
      current_occupancy: visibleCount,
      is_full: visibleCount >= lobby.capacity,
      available_seats: Math.max(0, lobby.capacity - visibleCount),
    };
  });
}

/**
 * Get lobby directory with gender breakdown and network stats.
 */
export async function getLobbyDirectory() {
  const lobbies = await getActiveLobbies();

  const enrichedLobbies = await Promise.all(
    lobbies.map(async (lobby) => ({
      ...lobby,
      gender_breakdown: await getLobbyGenderBreakdown(lobby.lobby_id),
    })),
  );

  const totalUsers = enrichedLobbies.reduce((sum, l) => sum + l.current_occupancy, 0);
  const totalPairsMatched = enrichedLobbies.reduce((sum, l) => sum + (l.total_pairs_matched || 0), 0);

  return {
    lobbies: enrichedLobbies,
    network_stats: {
      total_users_online: totalUsers,
      total_lobbies: enrichedLobbies.length,
      active_lobbies: enrichedLobbies.filter((l) => l.current_occupancy > 0).length,
      available_seats: enrichedLobbies.reduce((sum, l) => sum + l.available_seats, 0),
      total_pairs_matched: totalPairsMatched,
    },
  };
}

/**
 * Get gender breakdown for a lobby from Redis position data.
 */
export async function getLobbyGenderBreakdown(lobbyId) {
  const redis = getRedis();
  const userIds = await redis.smembers(lobbyInstanceActiveKey(lobbyId));
  if (!userIds.length) return { male: 0, female: 0, other: 0 };

  const pipeline = redis.pipeline();
  userIds.forEach((uid) => pipeline.get(lobbyInstancePositionKey(lobbyId, uid)));
  const results = await pipeline.exec();

  const breakdown = { male: 0, female: 0, other: 0 };
  results.forEach(([err, raw]) => {
    if (err || !raw) return;
    try {
      const data = JSON.parse(raw);
      // Exclude the same entries that getActiveLobbies excludes so that
      // gender counts stay consistent with the visible-user count.
      if (data.__reserved || data.hiddenFromLobby || data.inPrivateRoom) return;
      const g = String(data.gender || 'other').toLowerCase();
      if (g === 'male') breakdown.male++;
      else if (g === 'female') breakdown.female++;
      else breakdown.other++;
    } catch { /* ignore */ }
  });
  return breakdown;
}

/**
 * Update lobby status (active, full, expired).
 */
export async function updateLobbyStatus(lobbyId, status) {
  if (status === 'expired') {
    await query(
      `UPDATE public_lobbies SET status = $2, last_active_at = NOW(), expired_at = NOW() WHERE lobby_id = $1`,
      [lobbyId, 'expired'],
    );
  } else if (status === 'active' || status === 'full') {
    await query(
      `UPDATE public_lobbies SET status = $2, last_active_at = NOW() WHERE lobby_id = $1`,
      [lobbyId, status],
    );
  } else {
    throw new Error(`Invalid status: ${status}`);
  }
}

/**
 * Touch lobby activity timestamp.
 */
export async function touchLobbyActivity(lobbyId) {
  await query('UPDATE public_lobbies SET last_active_at = NOW() WHERE lobby_id = $1', [lobbyId]);
}

/**
 * Expire empty lobbies that have been inactive — the default lobby is never expired.
 */
export async function expireInactiveLobbies() {
  const redis = getRedis();

  const { rows: activeLobbies } = await query(
    `SELECT lobby_id, is_system_generated FROM public_lobbies
     WHERE status = 'active'
       AND lobby_id != $2
       AND last_active_at < NOW() - ($1 * INTERVAL '1 minute')`,
    [LOBBY_EXPIRY_MINUTES, DEFAULT_LOBBY_ID],
  );

  const expiredCount = { system: 0, user: 0 };

  for (const { lobby_id, is_system_generated } of activeLobbies) {
    const occupancy = await redis.scard(lobbyInstanceActiveKey(lobby_id));
    if (occupancy === 0) {
      await updateLobbyStatus(lobby_id, 'expired');
      await redis.srem(lobbyRoomsKey(), lobby_id);
      if (is_system_generated) expiredCount.system++;
      else expiredCount.user++;
    }
  }

  return expiredCount;
}

/**
 * Log lobby analytics event.
 */
export async function logLobbyEvent(lobbyId, userId, eventType, metadata = {}) {
  await query(
    `INSERT INTO lobby_analytics (lobby_id, user_id, event_type, metadata) VALUES ($1, $2, $3, $4)`,
    [lobbyId, userId, eventType, JSON.stringify(metadata)],
  );
}

/**
 * Get lobby analytics summary.
 */
export async function getLobbyAnalytics({ lobbyId = null, startDate = null, endDate = null } = {}) {
  let whereClause = 'WHERE 1=1';
  const params = [];

  if (lobbyId) {
    params.push(lobbyId);
    whereClause += ` AND lobby_id = $${params.length}`;
  }
  if (startDate) {
    params.push(startDate);
    whereClause += ` AND created_at >= $${params.length}`;
  }
  if (endDate) {
    params.push(endDate);
    whereClause += ` AND created_at <= $${params.length}`;
  }

  const { rows } = await query(
    `SELECT event_type,
            COUNT(*) AS count,
            COUNT(DISTINCT lobby_id) AS unique_lobbies,
            COUNT(DISTINCT user_id) AS unique_users
     FROM lobby_analytics ${whereClause}
     GROUP BY event_type`,
    params,
  );
  return rows;
}

/**
 * Get recommended lobby for a user.
 */
export async function getRecommendedLobby(userId, userGender) {
  const lobbies = await getActiveLobbies();
  const available = lobbies.filter((l) => !l.is_full);
  if (!available.length) return null;

  available.sort((a, b) => b.current_occupancy - a.current_occupancy);

  for (const lobby of available) {
    if (!lobby.gender_balance_enabled) return lobby;

    const breakdown = await getLobbyGenderBreakdown(lobby.lobby_id);
    const g = String(userGender || 'other').toLowerCase();
    const target = Math.floor(lobby.capacity / 2);

    if (g === 'male' && breakdown.male < target) return lobby;
    if (g === 'female' && breakdown.female < target) return lobby;
    if (lobby.current_occupancy < lobby.capacity * 0.75) return lobby;
  }

  return available[available.length - 1] || null;
}

/**
 * Check if a lobby exists in the database.
 */
export async function lobbyExistsInDb(lobbyId) {
  const { rows } = await query(
    `SELECT 1 FROM public_lobbies WHERE lobby_id = $1 AND status = 'active'`,
    [lobbyId],
  );
  return rows.length > 0;
}

/**
 * Ensure a lobby exists in the database (create if system-generated).
 */
export async function ensureLobbyInDb(lobbyId) {
  const exists = await lobbyExistsInDb(lobbyId);
  if (!exists) {
    await query(
      `INSERT INTO public_lobbies (lobby_id, name, is_system_generated, status)
       VALUES ($1, $2, TRUE, 'active')
       ON CONFLICT (lobby_id) DO NOTHING`,
      [lobbyId, `Lobby ${lobbyId.slice(0, 6)}`],
    );
  }
}

// ── Slot Reservation ─────────────────────────────────────────────────────────

/**
 * Mark both users' lobby_members records as 'reserved' (they're in a private room).
 * Call after invite is accepted and couple is created.
 */
export async function reserveLobbySlots(lobbyId, userIdA, userIdB, privateRoomId) {
  if (!lobbyId || !privateRoomId) return;
  await query(
    `UPDATE public_lobby_members
     SET status          = 'reserved',
         private_room_id = $3,
         reserved_at     = NOW(),
         last_seen       = NOW()
     WHERE lobby_id = $1
       AND user_id = ANY($2::uuid[])
       AND status  = 'active'`,
    [lobbyId, [userIdA, userIdB], privateRoomId],
  );
}

/**
 * Delete a user's reservation when they permanently leave (logout / close browser).
 */
export async function freeReservedSlot(userId, privateRoomId) {
  if (!userId || !privateRoomId) return;
  await query(
    `DELETE FROM public_lobby_members WHERE user_id = $1 AND private_room_id = $2`,
    [userId, privateRoomId],
  );
}

/**
 * Reactivate a reserved slot when the user returns to the lobby from a private room.
 * If the reservation was already cleaned up, re-inserts a fresh active record.
 */
export async function reactivateLobbySlot(lobbyId, userId, gender = 'other') {
  if (!lobbyId || !userId) return;
  const { rows } = await query(
    `UPDATE public_lobby_members
     SET status          = 'active',
         private_room_id = NULL,
         reserved_at     = NULL,
         last_seen       = NOW()
     WHERE lobby_id = $1 AND user_id = $2
     RETURNING user_id`,
    [lobbyId, userId],
  );
  if (!rows.length) {
    await query(
      `INSERT INTO public_lobby_members (lobby_id, user_id, gender, status, joined_at, last_seen)
       VALUES ($1, $2, $3, 'active', NOW(), NOW())
       ON CONFLICT (lobby_id, user_id)
       DO UPDATE SET status = 'active', last_seen = NOW()`,
      [lobbyId, userId, gender],
    );
  }
}

/**
 * Upsert a lobby member record (called from heartbeat endpoint).
 * Does NOT downgrade 'reserved' records back to 'active'.
 */
export async function upsertLobbyMember(lobbyId, userId, gender = 'other') {
  if (!lobbyId || !userId) return;
  await query(
    `INSERT INTO public_lobby_members (lobby_id, user_id, gender, status, joined_at, last_seen)
     VALUES ($1, $2, $3, 'active', NOW(), NOW())
     ON CONFLICT (lobby_id, user_id) DO UPDATE
       SET last_seen = NOW(),
           status    = CASE
             WHEN public_lobby_members.status = 'reserved' THEN 'reserved'
             ELSE 'active'
           END`,
    [lobbyId, userId, gender],
  );
}

/**
 * Remove stale lobby member records.
 * - Active members with no heartbeat in 2 minutes are removed.
 * - Reserved slots older than 2 hours (abandoned private rooms) are freed.
 */
export async function removeStaleMembers() {
  await query(
    `DELETE FROM public_lobby_members
     WHERE status = 'active' AND last_seen < NOW() - INTERVAL '2 minutes'`,
  );
  await query(
    `DELETE FROM public_lobby_members
     WHERE status = 'reserved' AND reserved_at < NOW() - INTERVAL '2 hours'`,
  );
}
