import { query } from '../../db/client.js';
import { getRedis, lobbyRoomsKey, lobbyInstanceActiveKey, lobbyInstancePositionKey } from '../../db/redis.js';
import crypto from 'crypto';

const LOBBY_EXPIRY_MINUTES = 2;
const MAX_LOBBY_NAME_LENGTH = 50;
const MAX_VIBE_TAG_LENGTH = 30;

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
      // Validate inputs
      if (capacity < 2 || capacity > 20) {
            throw new Error('Capacity must be between 2 and 20');
      }

      if (name && name.length > MAX_LOBBY_NAME_LENGTH) {
            throw new Error(`Lobby name cannot exceed ${MAX_LOBBY_NAME_LENGTH} characters`);
      }

      if (vibeTag && vibeTag.length > MAX_VIBE_TAG_LENGTH) {
            throw new Error(`Vibe tag cannot exceed ${MAX_VIBE_TAG_LENGTH} characters`);
      }

      // Generate unique lobby ID
      const lobbyId = crypto.randomBytes(8).toString('hex');

      // Insert into database
      const { rows } = await query(
            `INSERT INTO public_lobbies 
      (lobby_id, name, vibe_tag, created_by, capacity, gender_balance_enabled, is_system_generated, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
     RETURNING *`,
            [lobbyId, name, vibeTag, createdBy, capacity, genderBalanceEnabled, isSystemGenerated]
      );

      // Add to Redis active lobbies set
      const redis = getRedis();
      await redis.sadd(lobbyRoomsKey(), lobbyId);

      // Log analytics event
      if (createdBy) {
            await logLobbyEvent(lobbyId, createdBy, 'create', {
                  name,
                  vibeTag,
                  capacity,
                  genderBalanceEnabled,
            });
      }

      return rows[0];
}

/**
 * Get lobby metadata from database
 */
export async function getLobbyMetadata(lobbyId) {
      const { rows } = await query(
            `SELECT * FROM public_lobbies WHERE lobby_id = $1`,
            [lobbyId]
      );
      return rows[0] || null;
}

/**
 * Get all active lobbies with real-time occupancy data
 */
export async function getActiveLobbies({ includeExpired = false } = {}) {
      const redis = getRedis();

      // Get all lobby IDs from Redis
      const lobbyIds = await redis.smembers(lobbyRoomsKey());

      if (!lobbyIds.length) {
            return [];
      }

      // Get metadata from database
      const statusFilter = includeExpired ? '' : `AND status = 'active'`;
      const { rows: lobbies } = await query(
            `SELECT pl.*,
            u.name as creator_name
     FROM public_lobbies pl
     LEFT JOIN users u ON u.id = pl.created_by
     WHERE pl.lobby_id = ANY($1) ${statusFilter}
     ORDER BY pl.last_active_at DESC, pl.created_at DESC`,
            [lobbyIds]
      );

      // Get real-time occupancy from Redis
      const pipeline = redis.pipeline();
      lobbyIds.forEach((lobbyId) => {
            pipeline.scard(lobbyInstanceActiveKey(lobbyId));
      });
      const results = await pipeline.exec();

      // Build occupancy map
      const occupancyMap = new Map();
      lobbyIds.forEach((lobbyId, index) => {
            const [err, count] = results[index];
            occupancyMap.set(lobbyId, err ? 0 : count);
      });

      // Merge metadata with occupancy
      return lobbies.map((lobby) => {
            const currentOccupancy = occupancyMap.get(lobby.lobby_id) || 0;
            const isFull = currentOccupancy >= lobby.capacity;

            return {
                  ...lobby,
                  current_occupancy: currentOccupancy,
                  is_full: isFull,
                  available_seats: Math.max(0, lobby.capacity - currentOccupancy),
            };
      });
}

/**
 * Get lobby directory with gender breakdown
 */
export async function getLobbyDirectory() {
      const lobbies = await getActiveLobbies();

      // Get gender breakdown for each lobby
      const enrichedLobbies = await Promise.all(
            lobbies.map(async (lobby) => {
                  const genderBreakdown = await getLobbyGenderBreakdown(lobby.lobby_id);
                  return {
                        ...lobby,
                        gender_breakdown: genderBreakdown,
                  };
            })
      );

      // Calculate network stats
      const totalUsers = enrichedLobbies.reduce((sum, l) => sum + l.current_occupancy, 0);
      const totalLobbies = enrichedLobbies.length;
      const activeLobbies = enrichedLobbies.filter((l) => l.current_occupancy > 0).length;

      return {
            lobbies: enrichedLobbies,
            network_stats: {
                  total_users_online: totalUsers,
                  total_lobbies: totalLobbies,
                  active_lobbies: activeLobbies,
                  available_seats: enrichedLobbies.reduce((sum, l) => sum + l.available_seats, 0),
            },
      };
}

/**
 * Get gender breakdown for a specific lobby
 */
export async function getLobbyGenderBreakdown(lobbyId) {
      const redis = getRedis();
      const userIds = await redis.smembers(lobbyInstanceActiveKey(lobbyId));

      if (!userIds.length) {
            return { male: 0, female: 0, other: 0 };
      }

      // Get positions from Redis to extract gender
      const pipeline = redis.pipeline();
      userIds.forEach((userId) => {
            pipeline.get(lobbyInstancePositionKey(lobbyId, userId));
      });
      const results = await pipeline.exec();

      const breakdown = { male: 0, female: 0, other: 0 };

      results.forEach(([err, raw]) => {
            if (err || !raw) return;
            try {
                  const data = JSON.parse(raw);
                  if (data.__reserved) return; // Skip placeholder entries
                  const gender = String(data.gender || 'other').toLowerCase();
                  if (gender === 'male') breakdown.male++;
                  else if (gender === 'female') breakdown.female++;
                  else breakdown.other++;
            } catch {
                  // Ignore parse errors
            }
      });

      return breakdown;
}

/**
 * Update lobby status (active, full, expired)
 */
export async function updateLobbyStatus(lobbyId, status) {
      if (status === 'expired') {
            await query(
                  `UPDATE public_lobbies
                   SET status = $2, last_active_at = NOW(), expired_at = NOW()
                   WHERE lobby_id = $1`,
                  [lobbyId, 'expired']
            );
      } else if (status === 'active' || status === 'full') {
            await query(
                  `UPDATE public_lobbies
                   SET status = $2, last_active_at = NOW()
                   WHERE lobby_id = $1`,
                  [lobbyId, status]
            );
      } else {
            throw new Error(`Invalid status: ${status}`);
      }
}

/**
 * Touch lobby activity timestamp
 */
export async function touchLobbyActivity(lobbyId) {
      await query(
            `UPDATE public_lobbies SET last_active_at = NOW() WHERE lobby_id = $1`,
            [lobbyId]
      );
}

/**
 * Expire empty lobbies that have been inactive
 */
export async function expireInactiveLobbies() {
      const redis = getRedis();

      const { rows: activeLobbies } = await query(
            `SELECT lobby_id, is_system_generated FROM public_lobbies
             WHERE status = 'active'
             AND last_active_at < NOW() - ($1 * INTERVAL '1 minute')`,
            [LOBBY_EXPIRY_MINUTES]
      );

      const expiredCount = { system: 0, user: 0 };

      for (const { lobby_id, is_system_generated } of activeLobbies) {
            const occupancy = await redis.scard(lobbyInstanceActiveKey(lobby_id));

            if (occupancy === 0) {
                  await updateLobbyStatus(lobby_id, 'expired');
                  await redis.srem(lobbyRoomsKey(), lobby_id);

                  if (is_system_generated) {
                        expiredCount.system++;
                  } else {
                        expiredCount.user++;
                  }
            }
      }

      return expiredCount;
}

/**
 * Log lobby analytics event
 */
export async function logLobbyEvent(lobbyId, userId, eventType, metadata = {}) {
      await query(
            `INSERT INTO lobby_analytics (lobby_id, user_id, event_type, metadata)
     VALUES ($1, $2, $3, $4)`,
            [lobbyId, userId, eventType, JSON.stringify(metadata)]
      );
}

/**
 * Get lobby analytics summary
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
            `SELECT 
      event_type,
      COUNT(*) as count,
      COUNT(DISTINCT lobby_id) as unique_lobbies,
      COUNT(DISTINCT user_id) as unique_users
     FROM lobby_analytics
     ${whereClause}
     GROUP BY event_type`,
            params
      );

      return rows;
}

/**
 * Get recommended lobby for a user (highest activity, non-full)
 */
export async function getRecommendedLobby(userId, userGender) {
      const lobbies = await getActiveLobbies();

      // Filter out full lobbies
      const availableLobbies = lobbies.filter((l) => !l.is_full);

      if (!availableLobbies.length) {
            return null;
      }

      // Sort by occupancy (descending) to place users in busiest lobbies
      availableLobbies.sort((a, b) => b.current_occupancy - a.current_occupancy);

      // Check gender balance if enabled
      for (const lobby of availableLobbies) {
            if (!lobby.gender_balance_enabled) {
                  return lobby;
            }

            const breakdown = await getLobbyGenderBreakdown(lobby.lobby_id);
            const normalizedGender = String(userGender || 'other').toLowerCase();

            // Check if adding this user would violate balance
            const targetPerGender = Math.floor(lobby.capacity / 2);

            if (normalizedGender === 'male' && breakdown.male < targetPerGender) {
                  return lobby;
            }

            if (normalizedGender === 'female' && breakdown.female < targetPerGender) {
                  return lobby;
            }

            // Allow overflow if lobby is less than 75% full
            if (lobby.current_occupancy < lobby.capacity * 0.75) {
                  return lobby;
            }
      }

      // If no suitable lobby found, return the least full one
      return availableLobbies[availableLobbies.length - 1] || null;
}

/**
 * Check if a lobby exists in the database
 */
export async function lobbyExistsInDb(lobbyId) {
      const { rows } = await query(
            `SELECT 1 FROM public_lobbies WHERE lobby_id = $1 AND status = 'active'`,
            [lobbyId]
      );
      return rows.length > 0;
}

/**
 * Ensure a lobby exists in the database (create if system-generated)
 */
export async function ensureLobbyInDb(lobbyId) {
      const exists = await lobbyExistsInDb(lobbyId);

      if (!exists) {
            // Create as system-generated lobby
            await query(
                  `INSERT INTO public_lobbies 
        (lobby_id, name, is_system_generated, status)
       VALUES ($1, $2, TRUE, 'active')
       ON CONFLICT (lobby_id) DO NOTHING`,
                  [lobbyId, `Lobby ${lobbyId.slice(0, 6)}`]
            );
      }
}
