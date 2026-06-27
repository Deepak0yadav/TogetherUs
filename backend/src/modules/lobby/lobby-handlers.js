import {
  getRedis,
  lobbyRoomsKey,
  lobbyInstanceActiveKey,
  lobbyInstancePositionKey,
  lobbyUserRoomKey,
  trialRoomKey,
  lobbyInviteFromKey,
  lobbyInviteToKey,
  lobbyInviteCooldownKey,
  lobbyInviteCodeKey,
  lobbyPrivatePairsKey,
  privateRoomLobbyKey,
} from '../../db/redis.js';
import { query } from '../../db/client.js';
import { blockUser, getBlockList } from './block.service.js';
import { getLobbyEligibility } from '../public-room/publicProfile.service.js';
import { createCoupleFromTrial } from './trial-room.service.js';
import { incrementMatchedPairs, incrementLobbyMatchedPairs } from '../stats/stats.service.js';
import { closeOpenSessionsForUser, createSession } from '../session/session.service.js';
import {
  ensureLobbyInDb,
  touchLobbyActivity,
  logLobbyEvent,
  getLobbyDirectory,
  ensureDefaultLobby,
  DEFAULT_LOBBY_ID,
  reserveLobbySlots,
  getLobbyMetadata,
} from './public-lobby.service.js';
import crypto from 'crypto';

const LOBBY_MAX_USERS = 20;
const LOBBY_TARGET_MALE = 10;
const LOBBY_TARGET_FEMALE = 10;
const POSITION_TTL = 300;
const PRIVATE_LOBBY_PRESENCE_TTL = 86400;
const INVITE_TTL = 35;
const INVITE_COOLDOWN_TTL = 45;
const INVITE_DELIVERY_TIMEOUT_MS = 5000;
const MOVE_RATE_LIMIT = 30;      // max moves per 1-second window per socket (client sends ~20/sec)
const TILE_SIZE = 32;
const LOBBY_WORLD_MAX_X = 6400;  // ~200 tiles at 32 px — rejects clearly invalid coordinates
const LOBBY_WORLD_MAX_Y = 6400;
const PRIVATE_ROOM_INVITE_SPAWN = {
  sender: { x: 22 * TILE_SIZE + TILE_SIZE / 2, y: 13 * TILE_SIZE + TILE_SIZE / 2 },
  receiver: { x: 24 * TILE_SIZE + TILE_SIZE / 2, y: 13 * TILE_SIZE + TILE_SIZE / 2 },
};

// Lua: release lock only if we still own it
const LUA_RELEASE_LOCK = `
  if redis.call('get', KEYS[1]) == ARGV[1] then
    return redis.call('del', KEYS[1])
  else
    return 0
  end
`;

function getUserId(socket) {
  return socket?.user?.id || null;
}

function normalizeGender(gender) {
  const g = String(gender || '').toLowerCase().trim();
  if (g === 'male') return 'male';
  if (g === 'female') return 'female';
  return 'other';
}

function privateRoomUrl(roomId) {
  const params = new URLSearchParams({
    autoJoin: '1',
    inviteSession: '1',
    privateRoomId: String(roomId || ''),
  });
  return `/home?${params.toString()}`;
}

function privateRoomPayload(roomId) {
  return {
    roomId,
    roomUrl: privateRoomUrl(roomId),
    source: 'lobby_invite',
  };
}

function deriveCharacterFromGender(gender) {
  const normalizedGender = normalizeGender(gender);
  if (normalizedGender === 'female') {
    return { gender: 'female', palette: 'default' };
  }
  return { gender: 'male', palette: 'default' };
}

function getInviteSpawnPosition(role) {
  return PRIVATE_ROOM_INVITE_SPAWN[role] || PRIVATE_ROOM_INVITE_SPAWN.receiver;
}

function getLobbyDisplayName(socket, profile, fallback = 'Wanderer') {
  const profileName = String(profile?.display_name || profile?.displayName || '').trim();
  if (profileName) return profileName;

  const directName = String(socket?.user?.name || '').trim();
  if (directName) return directName;

  return fallback;
}

async function getLiveUserSocketIds(io, targetUserId) {
  if (!targetUserId) return [];
  try {
    const sockets = await io.in(`user:${targetUserId}`).fetchSockets();
    return [...new Set((sockets || []).map((s) => s?.id).filter(Boolean))];
  } catch {
    return [];
  }
}

async function emitWithAck(io, socketId, eventName, payload, timeoutMs = INVITE_DELIVERY_TIMEOUT_MS) {
  if (!socketId) return null;
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    }, timeoutMs);

    io.to(socketId).emit(eventName, payload, (ack) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ack ?? true);
    });
  });
}

async function emitInviteWithDeliveryAck(io, receiverSocketIds, payload) {
  for (const socketId of receiverSocketIds) {
    const ack = await emitWithAck(io, socketId, 'lobby:invite_received', payload);
    if (ack) return socketId;
  }
  return null;
}

function emitPrivateRoomJoin(io, participants, roomId) {
  for (const participant of participants) {
    const participantId = participant?.userId || participant;
    if (!participantId) continue;
    const payload = {
      ...privateRoomPayload(roomId),
      spawnData: {
        character: {
          ...deriveCharacterFromGender(participant?.gender),
          name: String(participant?.display_name || participant?.displayName || '').trim(),
        },
        position: getInviteSpawnPosition(participant?.role),
      },
    };
    io.to(`user:${participantId}`).emit('join_private_room', payload);
    io.to(`user:${participantId}`).emit('lobby:trial_room_started', payload);
  }
}

async function getPublicProfile(userId, requesterId = null) {
  const { rows } = await query(
    `SELECT p.id, p.user_id, p.display_name, p.bio, p.gender, p.interested_in, p.city_region,
            p.languages, p.interests, p.interest_genres, p.avatar_url, p.additional_photo_urls,
            p.personality, p.conversation_styles, p.relationship_intent, p.preferred_event_times,
            p.pronouns, p.profile_anthem, p.profile_anthem_url, p.usual_free_window, p.vibe_tags,
            p.sleep_schedule, p.work_study_status, p.is_complete,
            EXTRACT(YEAR FROM AGE(NOW(), p.date_of_birth))::int AS age,
            (SELECT COUNT(*) FROM profile_likes WHERE liked_id = p.user_id)::int AS likes_count,
            FLOOR(EXTRACT(EPOCH FROM (
              COALESCE(us.total_duration, INTERVAL '0 seconds') +
              CASE
                WHEN us.join_time IS NOT NULL
                  THEN GREATEST(INTERVAL '0 seconds', NOW() - us.join_time)
                ELSE INTERVAL '0 seconds'
              END
            )))::int AS overall_time_seconds,
            EXISTS(SELECT 1 FROM profile_likes WHERE liker_id = $2 AND liked_id = p.user_id) AS is_liked,
            EXISTS(SELECT 1 FROM blocks b WHERE b.blocker_id = p.user_id AND b.blocked_id = $2) AS blocks_requester,
            EXISTS(SELECT 1 FROM blocks b WHERE b.blocker_id = $2 AND b.blocked_id = p.user_id) AS requester_has_blocked
     FROM public_profiles p
     LEFT JOIN user_sessions us ON us.user_id = p.user_id
     WHERE p.user_id = $1 AND p.is_complete = TRUE`,
    [userId, requesterId || userId]
  );
  if (rows[0] && !requesterId) rows[0].is_liked = false;
  return rows[0] || null;
}

async function getOverallTimeByUserId(userIds = []) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return new Map();

  const { rows } = await query(
    `SELECT user_id,
            FLOOR(EXTRACT(EPOCH FROM (
              COALESCE(total_duration, INTERVAL '0 seconds') +
              CASE
                WHEN join_time IS NOT NULL
                  THEN GREATEST(INTERVAL '0 seconds', NOW() - join_time)
                ELSE INTERVAL '0 seconds'
              END
            )))::int AS overall_time_seconds
       FROM user_sessions
      WHERE user_id = ANY($1::uuid[])`,
    [ids]
  );

  return new Map(rows.map((row) => [row.user_id, Number(row.overall_time_seconds) || 0]));
}

function getFallbackLobbyTimeSeconds(user = {}) {
  const baseSeconds =
    Number.isFinite(Number(user.overallTimeSeconds)) ? Number(user.overallTimeSeconds) :
      Number.isFinite(Number(user.overall_time_seconds)) ? Number(user.overall_time_seconds) :
        0;
  const joinedAt = Number(user.joinedAt);
  if (!Number.isFinite(joinedAt) || joinedAt <= 0) return baseSeconds;
  return Math.max(baseSeconds, baseSeconds + Math.floor(Math.max(0, Date.now() - joinedAt) / 1000));
}

async function createNewLobbyId(redis) {
  for (let i = 0; i < 8; i++) {
    const candidate = crypto.randomBytes(6).toString('hex');
    if (!(await lobbyExists(redis, candidate))) {
      return candidate;
    }
  }

  throw new Error('Unable to allocate lobby id');
}

async function lobbyExists(redis, lobbyId) {
  if (!lobbyId) return false;
  return (await redis.sismember(lobbyRoomsKey(), lobbyId)) === 1;
}

async function removeLobbyMembership(redis, io, socket, userId, lobbyId, lobbyRoomName, emitLeft = true) {
  if (!lobbyId || !lobbyRoomName) return;

  const remaining = await redis.scard(lobbyInstanceActiveKey(lobbyId));
  await Promise.all([
    redis.srem(lobbyInstanceActiveKey(lobbyId), userId),
    redis.del(lobbyInstancePositionKey(lobbyId, userId)),
    redis.del(lobbyUserRoomKey(userId)),
  ]);

  // When last user leaves, reset last_active_at so the 2-minute expiry
  // timer starts from this moment. Lobby stays in lobby:rooms so it
  // remains visible in the directory until the expiry worker cleans it up.
  if (remaining <= 1) {
    touchLobbyActivity(lobbyId).catch(() => {});
  }

  socket.leave(lobbyRoomName);
  if (emitLeft) {
    socket.to(lobbyRoomName).emit('lobby:user_left', { userId });
  }

  // Notify all directory clients with the authoritative visible count so they
  // can update inline without an HTTP round-trip.  getLobbyUsers filters out
  // reserved placeholders and hidden-in-private-room users — the same view
  // that socket-event-based counts use — ensuring both counters agree.
  try {
    const visibleUsers = await getLobbyUsers(redis, lobbyId);
    io.emit('lobby:directory_update', { lobbyId, count: visibleUsers.length, updatedAt: Date.now() });
  } catch {
    io.emit('lobby:directory_update', { lobbyId, updatedAt: Date.now() });
  }
}

function isHiddenFromLobby(data) {
  return Boolean(data?.inPrivateRoom || data?.hiddenFromLobby);
}

// Returns visible (non-placeholder) users with valid positions in a lobby.
// __reserved entries are in-flight joins whose real posData hasn't been written yet;
// they count toward capacity in assignLobby but are invisible to snapshots/collisions.
async function getLobbyUsers(redis, lobbyId) {
  const userIds = await redis.smembers(lobbyInstanceActiveKey(lobbyId));
  if (!userIds.length) return [];

  const pipeline = redis.pipeline();
  userIds.forEach((uid) => pipeline.get(lobbyInstancePositionKey(lobbyId, uid)));
  const results = await pipeline.exec();

  const users = [];
  const staleUserIds = [];
  results.forEach(([err, raw], i) => {
    if (err || !raw) {
      staleUserIds.push(userIds[i]);
      return;
    }
    try {
      const data = JSON.parse(raw);
      if (data.__reserved) return; // placeholder — don't expose, don't prune
      if (isHiddenFromLobby(data)) return; // private-room users keep position but disappear from lobby
      users.push({ userId: userIds[i], ...data });
    } catch {
      staleUserIds.push(userIds[i]);
    }
  });
  if (staleUserIds.length) {
    await redis.srem(lobbyInstanceActiveKey(lobbyId), ...staleUserIds);
  }
  const overallTimeByUserId = await getOverallTimeByUserId(users.map((u) => u.userId));
  return users.map((u) => {
    const dbSeconds = overallTimeByUserId.get(u.userId);
    const seconds = Number.isFinite(dbSeconds) ? dbSeconds : getFallbackLobbyTimeSeconds(u);
    return {
      ...u,
      overallTimeSeconds: seconds,
      overall_time_seconds: seconds,
      overallTimeUpdatedAt: Date.now(),
      overall_time_updated_at: Date.now(),
    };
  });
}

async function broadcastLobbySnapshot(io, redis, lobbyId, lobbyRoomName) {
  if (!lobbyId || !lobbyRoomName) return;
  const users = await getLobbyUsers(redis, lobbyId);
  io.to(lobbyRoomName).emit('lobby:snapshot', { users });
}

async function markLobbyUsersInPrivateRoom(redis, io, lobbyId, participants, privateRoomId) {
  if (!lobbyId || !privateRoomId) return;

  const lobbyRoomName = `lobby:${lobbyId}`;
  const participantIds = [...new Set(
    (participants || [])
      .map((participant) => participant?.userId || participant)
      .filter(Boolean)
  )];
  if (!participantIds.length) return;

  const now = Date.now();
  await Promise.all(participantIds.map(async (participantId) => {
    const key = lobbyInstancePositionKey(lobbyId, participantId);
    const raw = await redis.get(key);
    if (!raw) return;

    try {
      const current = JSON.parse(raw);
      if (current?.__reserved) return;
      const updated = {
        ...current,
        inPrivateRoom: privateRoomId,
        hiddenFromLobby: true,
        privateRoomStartedAt: now,
        updatedAt: now,
      };
      await Promise.all([
        redis.setex(key, PRIVATE_LOBBY_PRESENCE_TTL, JSON.stringify(updated)),
        redis.set(lobbyUserRoomKey(participantId), lobbyId, 'EX', PRIVATE_LOBBY_PRESENCE_TTL),
      ]);
    } catch {
      // Ignore malformed position state; normal lobby cleanup will prune it later.
    }
  }));

  participantIds.forEach((participantId) => {
    io.to(lobbyRoomName).emit('lobby:user_left', {
      userId: participantId,
      reason: 'private_room',
      privateRoomId,
    });
  });
  await broadcastLobbySnapshot(io, redis, lobbyId, lobbyRoomName);
}

async function touchLobbyPresence(redis, lobbyId, userId) {
  if (!lobbyId || !userId) return null;
  const key = lobbyInstancePositionKey(lobbyId, userId);
  const raw = await redis.get(key);
  if (!raw) return null;

  try {
    const current = JSON.parse(raw);
    if (current?.__reserved) return null;

    const updated = {
      ...current,
      updatedAt: Date.now(),
    };

    if (isHiddenFromLobby(current)) {
      await redis.setex(key, PRIVATE_LOBBY_PRESENCE_TTL, JSON.stringify(updated));
      return null;
    }

    await redis.setex(key, POSITION_TTL, JSON.stringify(updated));
    return updated;
  } catch {
    return null;
  }
}

async function isLobbyUserVisible(redis, lobbyId, targetUserId) {
  if (!lobbyId || !targetUserId) return false;
  const raw = await redis.get(lobbyInstancePositionKey(lobbyId, targetUserId));
  if (!raw) return false;
  try {
    const data = JSON.parse(raw);
    return Boolean(!data?.__reserved && !isHiddenFromLobby(data));
  } catch {
    return false;
  }
}

async function findSafePosition(redis, lobbyId, userId, x, y) {
  const TILE = 32;
  const existing = await getLobbyUsers(redis, lobbyId);
  const others = existing.filter((u) => u.userId !== userId);

  const collides = (px, py) =>
    others.some((u) => Math.abs(u.x - px) < TILE && Math.abs(u.y - py) < TILE);

  if (!collides(x, y)) return { x, y };

  const offsets = [
    [TILE, 0], [-TILE, 0], [0, TILE], [0, -TILE],
    [TILE, TILE], [-TILE, TILE], [TILE, -TILE], [-TILE, -TILE],
  ];
  for (const [dx, dy] of offsets) {
    if (!collides(x + dx, y + dy)) return { x: x + dx, y: y + dy };
  }
  return { x, y };
}

// Select (or create) the best lobby shard for a user of the given gender.
// Holds a short Redis lock so concurrent joins don't over-fill a shard.
// Claims the slot for `userId` inside the lock so subsequent assignLobby calls
// see this user and don't prune the shard as empty.
async function assignLobby(redis, userId, gender) {
  const lockKey = 'lobby:assign:lock';
  const lockToken = crypto.randomBytes(8).toString('hex');
  // Placeholder written atomically with the slot claim so the shard isn't pruned
  // before this user's real posData arrives.
  const reservedPos = JSON.stringify({ gender, __reserved: true, updatedAt: Date.now() });

  let acquired = false;
  for (let i = 0; i < 10; i++) {
    const r = await redis.set(lockKey, lockToken, 'NX', 'EX', 5);
    if (r === 'OK') { acquired = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  if (!acquired) {
    // Fallback under extreme contention: spin up a fresh shard
    const newId = await createNewLobbyId(redis);
    await redis.multi()
      .sadd(lobbyRoomsKey(), newId)
      .sadd(lobbyInstanceActiveKey(newId), userId)
      .setex(lobbyInstancePositionKey(newId, userId), POSITION_TTL, reservedPos)
      .exec();
    return newId;
  }

  try {
    const lobbyIds = await redis.smembers(lobbyRoomsKey());

    let bestLobbyId = null;
    let bestScore = -Infinity;
    const emptyLobbyIds = [];

    for (const lid of lobbyIds) {
      const userIds = await redis.smembers(lobbyInstanceActiveKey(lid));

      if (!userIds.length) {
        emptyLobbyIds.push(lid);
        continue;
      }

      const pipeline = redis.pipeline();
      userIds.forEach((uid) => pipeline.get(lobbyInstancePositionKey(lid, uid)));
      const results = await pipeline.exec();

      let male = 0, female = 0, other = 0;
      const stale = [];
      results.forEach(([err, raw], i) => {
        if (err || !raw) { stale.push(userIds[i]); return; }
        try {
          const d = JSON.parse(raw);
          if (isHiddenFromLobby(d)) return;
          // Count both real users and reserved placeholders by gender
          if (d.gender === 'male') male++;
          else if (d.gender === 'female') female++;
          else other++;
        } catch { stale.push(userIds[i]); }
      });

      if (stale.length) await redis.srem(lobbyInstanceActiveKey(lid), ...stale);

      const total = male + female + other;
      if (total === 0) { emptyLobbyIds.push(lid); continue; }
      if (total >= LOBBY_MAX_USERS) continue;

      let score;
      if (gender === 'male') {
        if (male >= LOBBY_TARGET_MALE) continue;
        // Prefer lowest post-join imbalance; break ties by preferring more populated shards
        score = -Math.abs((male + 1) - female) * 100 + total;
      } else if (gender === 'female') {
        if (female >= LOBBY_TARGET_FEMALE) continue;
        score = -Math.abs(male - (female + 1)) * 100 + total;
      } else {
        // 'other': prefer least-crowded shard to avoid disrupting forming 10/10 rooms
        score = -total;
      }

      if (score > bestScore) {
        bestScore = score;
        bestLobbyId = lid;
      }
    }

    // Remove stale empty shards — but keep user-created lobbies even when empty
    // (they may be waiting for the creator to join via /lobby/:id)
    if (emptyLobbyIds.length) {
      const { rows: userCreated } = await query(
        `SELECT lobby_id FROM public_lobbies
         WHERE lobby_id = ANY($1) AND is_system_generated = FALSE AND status = 'active'`,
        [emptyLobbyIds]
      );
      const keepSet = new Set(userCreated.map((r) => r.lobby_id));
      const toPrune = emptyLobbyIds.filter((id) => !keepSet.has(id));
      if (toPrune.length) await redis.srem(lobbyRoomsKey(), ...toPrune);
    }

    if (!bestLobbyId) {
      const newId = await createNewLobbyId(redis);
      await redis.sadd(lobbyRoomsKey(), newId);
      bestLobbyId = newId;
    }

    // Claim the slot atomically before releasing the lock so the next
    // assignLobby call sees this user and doesn't prune the shard.
    await redis.multi()
      .sadd(lobbyInstanceActiveKey(bestLobbyId), userId)
      .setex(lobbyInstancePositionKey(bestLobbyId, userId), POSITION_TTL, reservedPos)
      .exec();

    return bestLobbyId;
  } finally {
    await redis.eval(LUA_RELEASE_LOCK, 1, lockKey, lockToken);
  }
}

export function registerLobbyHandlers(io, socket) {
  const userId = getUserId(socket);
  if (!userId) return;

  let moveCount = 0;
  let moveWindowStart = 0;

  // ── lobby:directory ───────────────────────────────────────────────────────
  // Get real-time lobby directory with network stats
  socket.on('lobby:directory', async (_, cb) => {
    try {
      const directory = await getLobbyDirectory();
      cb?.(directory);
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // ── lobby:network_stats ───────────────────────────────────────────────────
  // Get just the network stats (lighter weight for frequent polling)
  socket.on('lobby:network_stats', async (_, cb) => {
    try {
      const redis = getRedis();
      const lobbyIds = await redis.smembers(lobbyRoomsKey());

      // Get occupancy for each lobby
      const pipeline = redis.pipeline();
      lobbyIds.forEach((lobbyId) => {
        pipeline.scard(lobbyInstanceActiveKey(lobbyId));
      });
      const results = await pipeline.exec();

      const totalUsers = results.reduce((sum, [err, count]) => sum + (err ? 0 : count), 0);
      const activeLobbies = results.filter(([err, count]) => !err && count > 0).length;

      cb?.({
        total_users_online: totalUsers,
        total_lobbies: lobbyIds.length,
        active_lobbies: activeLobbies,
      });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:join', async ({ avatarId, x, y, lobbyId: requestedLobbyId } = {}, cb) => {
    socket._joiningLobby = true;
    try {
      const eligibility = await getLobbyEligibility(userId);
      if (!eligibility.eligible) {
        return cb?.({ error: 'Complete your public profile and community rules before entering the lobby.' });
      }

      const profile = await getPublicProfile(userId, userId);
      if (!profile) return cb?.({ error: 'Complete your public profile first.' });

      const gender = normalizeGender(profile.gender);
      const redis = getRedis();
      const desiredLobbyId = String(requestedLobbyId || '').trim();

      // Reconnect / second-tab / refresh: reuse the shard and restore last position
      let lobbyId;
      let restoredPos = null;

      const existingLobbyId = await redis.get(lobbyUserRoomKey(userId));
      if (existingLobbyId) {
        const inLobby = await redis.sismember(lobbyInstanceActiveKey(existingLobbyId), userId);
        if (inLobby) {
          lobbyId = existingLobbyId;
          // Restore last known position (disconnect/refresh case)
          const rawPos = await redis.get(lobbyInstancePositionKey(existingLobbyId, userId));
          if (rawPos) {
            try {
              const stored = JSON.parse(rawPos);
              if (!stored.__reserved && stored.x != null && stored.y != null) {
                restoredPos = { x: stored.x, y: stored.y, joinedAt: stored.joinedAt };
              }
            } catch { /* ignore */ }
          }
        } else {
          await redis.del(lobbyUserRoomKey(userId));
        }
      }

      if (desiredLobbyId && lobbyId && lobbyId !== desiredLobbyId) {
        const oldLobbyRoomName = `lobby:${lobbyId}`;
        await removeLobbyMembership(redis, io, socket, userId, lobbyId, oldLobbyRoomName, true);
        lobbyId = null;
      }

      if (!lobbyId && desiredLobbyId) {
        // Default lobby: guarantee it exists in Redis before checking membership
        if (desiredLobbyId === DEFAULT_LOBBY_ID) {
          await ensureDefaultLobby();
        }
        if (await lobbyExists(redis, desiredLobbyId)) {
          lobbyId = desiredLobbyId;
        }
      }

      if (!lobbyId) {
        lobbyId = await assignLobby(redis, userId, gender);
      }

      const lobbyRoomName = `lobby:${lobbyId}`;

      // Use restored position on reconnect; find a safe spawn only for first join
      const safe = restoredPos ?? await findSafePosition(redis, lobbyId, userId, Number(x) || 400, Number(y) || 300);
      const posData = {
        userId,
        avatarId: String(avatarId || 'char_1'),
        x: safe.x,
        y: safe.y,
        displayName: getLobbyDisplayName(socket, profile),
        name: getLobbyDisplayName(socket, profile),
        vibeTag: Array.isArray(profile.interests) ? (profile.interests[0] || '') : '',
        likesCount: Number(profile.likes_count) || 0,
        likes_count: Number(profile.likes_count) || 0,
        overallTimeSeconds: Number(profile.overall_time_seconds) || 0,
        overall_time_seconds: Number(profile.overall_time_seconds) || 0,
        overallTimeUpdatedAt: Date.now(),
        overall_time_updated_at: Date.now(),
        direction: 'down',
        gender,
        // Include user's public-profile photos so clients can display uploaded main photo
        avatar_url: profile.avatar_url || null,
        additional_photo_urls: Array.isArray(profile.additional_photo_urls) ? profile.additional_photo_urls : (profile.additional_photo_urls || null),
        lobbyId,
        joinedAt: restoredPos?.joinedAt || Date.now(),
        updatedAt: Date.now(),
      };

      await Promise.all([
        redis.sadd(lobbyInstanceActiveKey(lobbyId), userId),
        redis.setex(lobbyInstancePositionKey(lobbyId, userId), POSITION_TTL, JSON.stringify(posData)),
        redis.set(lobbyUserRoomKey(userId), lobbyId, 'EX', 86400),
        redis.sadd(lobbyRoomsKey(), lobbyId),
        socket.join(lobbyRoomName),
      ]);

      // Analytics: fire-and-forget so DB latency doesn't block the join path
      Promise.all([
        ensureLobbyInDb(lobbyId),
        touchLobbyActivity(lobbyId),
        logLobbyEvent(lobbyId, userId, 'join', { gender, avatarId }),
      ]).catch(() => {});

      try {
        await createSession({ userId, roomId: lobbyRoomName });
      } catch (err) {
        // session timer start failure is non-critical; swallow silently
      }

      // For compatibility with existing room-scoped handlers (music, watch, etc.)
      // set socket.roomId so those modules can operate against the lobby room.
      socket.roomId = lobbyRoomName;

      socket.lobbyUserId = userId;
      socket.lobbyId = lobbyId;
      socket.lobbyRoomName = lobbyRoomName;
      // Cache avatar so the chat handler can embed it in every outgoing message
      // without an extra DB round-trip per message.
      socket.lobbyAvatarUrl = profile?.avatar_url || null;
      socket._joiningLobby = false;

      // Apply any move that arrived while lobby:join was still in-flight
      if (socket._pendingMove) {
        const { x: pmx, y: pmy, direction: pmd } = socket._pendingMove;
        socket._pendingMove = null;
        const pmNx = Number(pmx), pmNy = Number(pmy);
        if (Number.isFinite(pmNx) && Number.isFinite(pmNy) && pmNx >= 0 && pmNy >= 0 && pmNx <= LOBBY_WORLD_MAX_X && pmNy <= LOBBY_WORLD_MAX_Y) {
          try {
            const rawPos = await redis.get(lobbyInstancePositionKey(lobbyId, userId));
            if (rawPos) {
              const cur = JSON.parse(rawPos);
              if (!cur?.__reserved && !isHiddenFromLobby(cur)) {
                const updated = { ...cur, x: pmNx, y: pmNy, direction: pmd || cur.direction, updatedAt: Date.now() };
                await redis.setex(lobbyInstancePositionKey(lobbyId, userId), POSITION_TTL, JSON.stringify(updated));
                socket.to(lobbyRoomName).emit('lobby:user_moved', {
                  userId, avatarId: updated.avatarId, displayName: updated.displayName,
                  vibeTag: updated.vibeTag, x: updated.x, y: updated.y,
                  direction: updated.direction, updatedAt: updated.updatedAt,
                });
              }
            }
          } catch { /* best effort */ }
        }
      }

      const [allUsers, myBlockList] = await Promise.all([
        getLobbyUsers(redis, lobbyId),
        getBlockList(userId),
      ]);

      const blockSet = new Set(myBlockList);
      const filteredUsers = allUsers.filter((u) => !blockSet.has(u.userId));
      socket.emit('lobby:snapshot', { users: filteredUsers });

      // Send current private-pairs count so the joining client starts with the correct value.
      try {
        const pairsCount = await redis.scard(lobbyPrivatePairsKey(lobbyId));
        socket.emit('lobby:pairs_count', { count: pairsCount });
      } catch (_) {}

      socket.to(lobbyRoomName).emit('lobby:user_joined', posData);

      cb?.({ ok: true, self: posData, users: allUsers });

      // Notify all directory clients with the authoritative visible count.
      // allUsers is already filtered (no reserved/hidden) so its length is
      // the same value the socket-event-based counter inside LobbyPage uses.
      io.emit('lobby:directory_update', { lobbyId, count: allUsers.length, updatedAt: Date.now() });
    } catch (err) {
      socket._joiningLobby = false;
      socket._pendingMove = null;
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:move', async ({ x, y, direction } = {}) => {
    const nx = Number(x);
    const ny = Number(y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
    if (nx < 0 || ny < 0 || nx > LOBBY_WORLD_MAX_X || ny > LOBBY_WORLD_MAX_Y) return;

    if (!socket.lobbyUserId || !socket.lobbyId) {
      // Buffer the latest position while lobby:join is still in-flight so the
      // first move is applied as soon as the join completes rather than dropped.
      if (socket._joiningLobby) socket._pendingMove = { x: nx, y: ny, direction };
      return;
    }

    const now = Date.now();
    if (now - moveWindowStart > 1000) {
      moveWindowStart = now;
      moveCount = 0;
    }
    if (++moveCount > MOVE_RATE_LIMIT) return;

    try {
      const redis = getRedis();
      const raw = await redis.get(lobbyInstancePositionKey(socket.lobbyId, userId));
      if (!raw) return;

      const current = JSON.parse(raw);
      if (current?.__reserved || isHiddenFromLobby(current)) return;
      const updated = {
        ...current,
        x: nx,
        y: ny,
        direction: direction || current.direction,
        updatedAt: now,
      };

      await redis.setex(lobbyInstancePositionKey(socket.lobbyId, userId), POSITION_TTL, JSON.stringify(updated));

      socket.to(socket.lobbyRoomName).emit('lobby:user_moved', {
        userId,
        avatarId: updated.avatarId,
        displayName: updated.displayName,
        vibeTag: updated.vibeTag,
        x: updated.x,
        y: updated.y,
        direction: updated.direction,
        updatedAt: updated.updatedAt,
      });
    } catch {
      // best effort
    }
  });

  socket.on('lobby:update_avatar', async ({ avatarId } = {}) => {
    if (!socket.lobbyUserId || !socket.lobbyId || !avatarId) return;
    try {
      const redis = getRedis();
      const key = lobbyInstancePositionKey(socket.lobbyId, userId);
      const raw = await redis.get(key);
      if (!raw) return;
      const current = JSON.parse(raw);
      if (current?.__reserved || isHiddenFromLobby(current)) return;
      const updated = { ...current, avatarId: String(avatarId), updatedAt: Date.now() };
      await redis.setex(key, POSITION_TTL, JSON.stringify(updated));
      socket.to(socket.lobbyRoomName).emit('lobby:user_moved', {
        userId,
        avatarId: updated.avatarId,
        displayName: updated.displayName,
        vibeTag: updated.vibeTag,
        x: updated.x,
        y: updated.y,
        direction: updated.direction || 'down',
        updatedAt: updated.updatedAt,
      });
    } catch {
      // best effort
    }
  });

  socket.on('lobby:get_profile', async ({ targetUserId } = {}, cb) => {
    try {
      if (!targetUserId) return cb?.({ error: 'Missing targetUserId' });

      const profile = await getPublicProfile(targetUserId, userId);
      if (!profile) return cb?.({ error: 'Profile not found' });
      const invitesDisabled = Boolean(profile.blocks_requester || profile.requester_has_blocked);
      profile.invites_disabled = invitesDisabled;
      profile.invitesDisabled = invitesDisabled;
      delete profile.blocks_requester;
      delete profile.requester_has_blocked;
      if (invitesDisabled) {
        profile.invites_disabled_message = 'This user is not accepting invites';
        profile.invitesDisabledMessage = 'This user is not accepting invites';
      }

      cb?.({ ok: true, profile });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:invite', async ({ toUserId } = {}, cb) => {
    try {
      if (!toUserId) return cb?.({ error: 'Missing toUserId' });
      if (toUserId === userId) return cb?.({ error: 'Cannot invite yourself' });
      if (!socket.lobbyId) return cb?.({ error: 'Not in lobby' });

      const redis = getRedis();
      const fromKey = lobbyInviteFromKey(userId);
      const toKey = lobbyInviteToKey(toUserId);
      const cooldownKey = lobbyInviteCooldownKey(userId, toUserId);

      const existingFromRoomId = await redis.get(fromKey);
      if (existingFromRoomId) {
        const rawFromInvite = await redis.get(trialRoomKey(existingFromRoomId));
        if (rawFromInvite) {
          try {
            const parsedFromInvite = JSON.parse(rawFromInvite);
            if (parsedFromInvite.status === 'pending') {
              return cb?.({ error: 'You already have an active invite out' });
            }
          } catch {
            // stale/corrupt data: clear key and continue
          }
        }
        await redis.del(fromKey);
      }

      if (await redis.get(cooldownKey)) {
        return cb?.({ error: 'Please wait before inviting this person again' });
      }

      const existingToRoomId = await redis.get(toKey);
      if (existingToRoomId) {
        const rawToInvite = await redis.get(trialRoomKey(existingToRoomId));
        if (rawToInvite) {
          try {
            const parsedToInvite = JSON.parse(rawToInvite);
            if (parsedToInvite.status === 'pending') {
              return cb?.({ error: 'That person already has a pending invite' });
            }
          } catch {
            // stale/corrupt data: clear key and continue
          }
        }
        await redis.del(toKey);
      }

      const [myProfile, theirProfile, myBlockList, theirBlockList] = await Promise.all([
        getPublicProfile(userId, userId),
        getPublicProfile(toUserId, userId),
        getBlockList(userId),
        getBlockList(toUserId),
      ]);

      if (!myProfile) return cb?.({ error: 'Complete your profile first' });
      if (!theirProfile) return cb?.({ error: 'That user has no public profile' });

      if (myBlockList.includes(toUserId) || theirBlockList.includes(userId)) {
        return cb?.({ error: 'This user is not accepting invites' });
      }

      // Direct invites only work within the same lobby shard
      const inSameLobby = await redis.sismember(lobbyInstanceActiveKey(socket.lobbyId), toUserId);
      if (!inSameLobby) return cb?.({ error: 'That person is no longer available' });

      const receiverVisible = await isLobbyUserVisible(redis, socket.lobbyId, toUserId);
      if (!receiverVisible) return cb?.({ error: 'That person is no longer available', reason: 'receiver_left' });

      const receiverLobbyId = await redis.get(lobbyUserRoomKey(toUserId));
      if (!receiverLobbyId || receiverLobbyId !== socket.lobbyId) {
        return cb?.({ error: 'That person is no longer available', reason: 'receiver_left' });
      }

      const receiverSocketIds = await getLiveUserSocketIds(io, toUserId);
      if (!receiverSocketIds.length) {
        const failPayload = { reason: 'user_offline', toUserId };
        socket.emit('invite_failed', failPayload);
        socket.emit('lobby:invite_failed', failPayload);
        return cb?.({ error: 'That person is offline right now', reason: 'user_offline' });
      }

      const roomId = crypto.randomUUID();
      const inviteCode = crypto.randomBytes(6).toString('hex');
      const inviteData = {
        roomId,
        inviteCode,
        fromUserId: userId,
        toUserId,
        lobbyId: socket.lobbyId,
        fromProfile: {
          display_name: getLobbyDisplayName(socket, myProfile),
          name: getLobbyDisplayName(socket, myProfile),
          avatar_url: myProfile.avatar_url,
          bio: myProfile.bio,
          interests: myProfile.interests,
          age: myProfile.age,
          city_region: myProfile.city_region,
        },
        status: 'pending',
        createdAt: Date.now(),
      };

      const invitePayload = {
        roomId,
        fromUserId: userId,
        fromProfile: inviteData.fromProfile,
        roomUrl: privateRoomUrl(roomId),
      };

      await Promise.all([
        redis.setex(trialRoomKey(roomId), INVITE_TTL, JSON.stringify(inviteData)),
        redis.setex(fromKey, INVITE_TTL, roomId),
        redis.setex(toKey, INVITE_TTL, roomId),
        redis.setex(lobbyInviteCodeKey(inviteCode), INVITE_TTL, roomId),
      ]);

      const deliveredToSocketId = await emitInviteWithDeliveryAck(io, receiverSocketIds, invitePayload);
      if (!deliveredToSocketId) {
        await Promise.all([
          redis.del(trialRoomKey(roomId)),
          redis.del(fromKey),
          redis.del(toKey),
          redis.del(lobbyInviteCodeKey(inviteCode)),
        ]);

        const failPayload = { reason: 'not_delivered', toUserId, roomId };
        socket.emit('invite_failed', failPayload);
        socket.emit('lobby:invite_failed', failPayload);
        return cb?.({
          error: 'Invite could not be delivered - user may be away',
          reason: 'not_delivered',
        });
      }

      // Compatibility alias for clients that listen to room_invite.
      io.to(`user:${toUserId}`).emit('room_invite', invitePayload);

      setTimeout(async () => {
        try {
          const r = getRedis();
          const still = await r.get(trialRoomKey(roomId));
          if (!still) return;
          const parsed = JSON.parse(still);
          if (parsed.status !== 'pending') return;

          await Promise.all([
            r.del(trialRoomKey(roomId)),
            r.del(fromKey),
            r.del(toKey),
            r.del(lobbyInviteCodeKey(inviteCode)),
            r.setex(cooldownKey, INVITE_COOLDOWN_TTL, '1'),
          ]);

          io.to(`user:${userId}`).emit('lobby:invite_expired', { roomId });
          io.to(`user:${toUserId}`).emit('lobby:invite_expired', { roomId });
        } catch {
          // best effort
        }
      }, INVITE_TTL * 1000);

      cb?.({ ok: true, roomId, inviteCode, deliveredToSocketId });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:invite_respond', async ({ roomId, accept } = {}, cb) => {
    try {
      const redis = getRedis();
      const raw = await redis.get(trialRoomKey(roomId));
      if (!raw) return cb?.({ error: 'Invite expired or not found' });

      const inviteData = JSON.parse(raw);
      if (inviteData.toUserId !== userId) return cb?.({ error: 'Not your invite' });
      if (inviteData.status !== 'pending') return cb?.({ error: 'Invite already handled' });

      const fromKey = lobbyInviteFromKey(inviteData.fromUserId);
      const toKey = lobbyInviteToKey(userId);

      if (!accept) {
        await Promise.all([
          redis.del(trialRoomKey(roomId)),
          redis.del(fromKey),
          redis.del(toKey),
          inviteData.inviteCode ? redis.del(lobbyInviteCodeKey(inviteData.inviteCode)) : Promise.resolve(),
        ]);

        io.to(`user:${inviteData.fromUserId}`).emit('lobby:invite_declined', { roomId });

        return cb?.({ ok: true, accepted: false });
      }

      // Distributed lock prevents duplicate couples when the receiver double-taps
      // or when the sender leaves between the visibility check and couple creation.
      const inviteLockKey = `lobby:invite:lock:${roomId}`;
      const inviteLockToken = crypto.randomUUID();
      const lockAcquired = await redis.set(inviteLockKey, inviteLockToken, 'NX', 'EX', 10);
      if (!lockAcquired) return cb?.({ error: 'Invite is already being processed' });

      try {

      const senderLobbyId = await redis.get(lobbyUserRoomKey(inviteData.fromUserId));
      const receiverLobbyId = socket.lobbyId || await redis.get(lobbyUserRoomKey(userId));
      const senderSocketIds = await getLiveUserSocketIds(io, inviteData.fromUserId);

      const senderStillInLobby = Boolean(senderLobbyId && inviteData.lobbyId && senderLobbyId === inviteData.lobbyId);
      const receiverStillInLobby = Boolean(receiverLobbyId && inviteData.lobbyId && receiverLobbyId === inviteData.lobbyId);
      const [senderVisibleInLobby, receiverVisibleInLobby] = await Promise.all([
        isLobbyUserVisible(redis, inviteData.lobbyId, inviteData.fromUserId),
        isLobbyUserVisible(redis, inviteData.lobbyId, inviteData.toUserId),
      ]);

      if (
        !senderStillInLobby ||
        !receiverStillInLobby ||
        !senderVisibleInLobby ||
        !receiverVisibleInLobby ||
        !senderSocketIds.length
      ) {
        await Promise.all([
          redis.del(trialRoomKey(roomId)),
          redis.del(fromKey),
          redis.del(toKey),
          inviteData.inviteCode ? redis.del(lobbyInviteCodeKey(inviteData.inviteCode)) : Promise.resolve(),
          redis.setex(lobbyInviteCooldownKey(inviteData.fromUserId, inviteData.toUserId), INVITE_COOLDOWN_TTL, '1'),
        ]);

        const failPayload = { roomId, reason: 'sender_left' };
        socket.emit('join_private_room_failed', failPayload);
        socket.emit('lobby:join_private_room_failed', failPayload);
        return cb?.({ error: 'User left before you could join', reason: 'sender_left' });
      }
      // Resolve origin lobby name for storage on the room record
      let originLobbyName = null;
      try {
        if (inviteData.lobbyId) {
          const meta = await getLobbyMetadata(inviteData.lobbyId);
          originLobbyName = meta?.name || null;
        }
      } catch { /* best-effort */ }

      const { roomId: privateRoomId, coupleId } = await createCoupleFromTrial(
        inviteData.fromUserId,
        inviteData.toUserId,
        roomId,
        {
          originLobbyId:   inviteData.lobbyId   || null,
          originLobbyName: originLobbyName,
        },
      );

      // Reserve lobby slots so both users' positions are held during private room
      try {
        if (inviteData.lobbyId) {
          await reserveLobbySlots(
            inviteData.lobbyId,
            inviteData.fromUserId,
            inviteData.toUserId,
            privateRoomId,
          );
        }
      } catch (err) {
        console.error('Slot reservation failed:', err);
      }

      try {
        await incrementMatchedPairs();
      } catch (err) {
        console.error('Pairs counter failed:', err);
      }

      try {
        await incrementLobbyMatchedPairs(inviteData?.lobbyId);
      } catch (err) {
        console.error('Lobby pairs counter failed:', err);
      }
      const [senderProfile, receiverProfile] = await Promise.all([
        getPublicProfile(inviteData.fromUserId, inviteData.fromUserId),
        getPublicProfile(inviteData.toUserId, inviteData.toUserId),
      ]);

      await Promise.all([
        redis.del(trialRoomKey(roomId)),
        redis.del(fromKey),
        redis.del(toKey),
        inviteData.inviteCode ? redis.del(lobbyInviteCodeKey(inviteData.inviteCode)) : Promise.resolve(),
      ]);

      const inviteParticipants = [
        {
          userId: inviteData.fromUserId,
          role: 'sender',
          gender: senderProfile?.gender,
          display_name: senderProfile?.display_name,
        },
        {
          userId: inviteData.toUserId,
          role: 'receiver',
          gender: receiverProfile?.gender,
          display_name: receiverProfile?.display_name,
        },
      ];

      // Notify the sender that their invite was accepted (clears pending-invite UI).
      io.to(`user:${inviteData.fromUserId}`).emit('lobby:invite_accepted', { roomId });

      // Invite accepted -> both users join the 2-user private apartment room.
      await markLobbyUsersInPrivateRoom(redis, io, inviteData.lobbyId, inviteParticipants, privateRoomId);
      emitPrivateRoomJoin(io, inviteParticipants, privateRoomId);

      // Track connected pair count and broadcast to remaining lobby users.
      try {
        const pairLobbyId = inviteData.lobbyId;
        if (pairLobbyId) {
          await redis.set(privateRoomLobbyKey(privateRoomId), pairLobbyId, 'EX', 86400);
          await redis.sadd(lobbyPrivatePairsKey(pairLobbyId), privateRoomId);
          await redis.expire(lobbyPrivatePairsKey(pairLobbyId), 86400);
          const pairsCount = await redis.scard(lobbyPrivatePairsKey(pairLobbyId));
          io.to(`lobby:${pairLobbyId}`).emit('lobby:pairs_count', { count: pairsCount });
        }
      } catch (_) {}

      const receiverParticipant = inviteParticipants.find((participant) => participant.userId === userId);
      cb?.({
        ok: true,
        accepted: true,
        roomId: privateRoomId,
        roomUrl: privateRoomUrl(privateRoomId),
        coupleId,
        spawnData: {
          character: {
            ...deriveCharacterFromGender(receiverParticipant?.gender),
            name: String(receiverParticipant?.display_name || '').trim(),
          },
          position: getInviteSpawnPosition(receiverParticipant?.role),
        },
      });

      } finally {
        // Release the accept lock — Lua ensures we only delete our own token
        await redis.eval(LUA_RELEASE_LOCK, 1, inviteLockKey, inviteLockToken).catch(() => {});
      }

    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:invite_block', async ({ roomId, senderId } = {}, cb) => {
    try {
      const redis = getRedis();
      const fallbackSenderId = String(senderId || '').trim() || null;
      let inviteData = null;
      let targetSenderId = fallbackSenderId;

      if (roomId) {
        const rawInvite = await redis.get(trialRoomKey(roomId));
        if (rawInvite) {
          inviteData = JSON.parse(rawInvite);
          if (inviteData.toUserId !== userId) return cb?.({ error: 'Not your invite' });
          targetSenderId = inviteData.fromUserId;
        }
      }

      if (!targetSenderId) return cb?.({ error: 'Missing senderId' });
      if (targetSenderId === userId) return cb?.({ error: 'Cannot block yourself' });

      await blockUser(userId, targetSenderId, { roomId: roomId || null });

      const cleanupPendingInvite = async (pendingRoomId, parsedInvite = null) => {
        if (!pendingRoomId) return;

        let pendingInvite = parsedInvite;
        if (!pendingInvite) {
          const rawPending = await redis.get(trialRoomKey(pendingRoomId));
          if (!rawPending) return;
          pendingInvite = JSON.parse(rawPending);
        }

        if (pendingInvite.status !== 'pending') return;
        if (pendingInvite.fromUserId !== targetSenderId) return;
        if (pendingInvite.toUserId !== userId) return;

        const pendingFromKey = lobbyInviteFromKey(pendingInvite.fromUserId);
        const pendingToKey = lobbyInviteToKey(pendingInvite.toUserId);

        await Promise.all([
          redis.del(trialRoomKey(pendingRoomId)),
          redis.del(pendingFromKey),
          redis.del(pendingToKey),
          pendingInvite.inviteCode ? redis.del(lobbyInviteCodeKey(pendingInvite.inviteCode)) : Promise.resolve(),
        ]);
      };

      if (roomId && inviteData) {
        await cleanupPendingInvite(roomId, inviteData);
      }

      const currentToKey = lobbyInviteToKey(userId);
      const pendingRoomForReceiver = await redis.get(currentToKey);
      if (pendingRoomForReceiver) {
        const pendingRaw = await redis.get(trialRoomKey(pendingRoomForReceiver));
        if (!pendingRaw) {
          await redis.del(currentToKey);
        } else {
          await cleanupPendingInvite(pendingRoomForReceiver, JSON.parse(pendingRaw));
        }
      }

      io.to(`user:${targetSenderId}`).emit('invite_blocked', {
        blockedBy: userId,
        senderId: targetSenderId,
      });

      cb?.({ ok: true, blockedUserId: targetSenderId });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // isExplicit = true  → user clicked Leave: full Redis cleanup + notify room
  // isExplicit = false → socket disconnected (refresh/drop): keep Redis so position
  //                      survives reconnect; ghost avatar cleans up via posData TTL
  async function leaveLobby(isExplicit) {
    if (!socket.lobbyUserId) return;
    const lobbyId = socket.lobbyId;
    const lobbyRoomName = socket.lobbyRoomName;

    try {
      const redis = getRedis();

      const lobbySockets = await io.in(lobbyRoomName).fetchSockets();
      const hasAnotherSocketForUser = lobbySockets.some((s) => {
        if (s.id === socket.id) return false;
        return (s?.user?.id || s?.data?.userId) === userId;
      });

      if (!hasAnotherSocketForUser) {
        try {
          await closeOpenSessionsForUser(userId);
        } catch {
          // Session accounting is best-effort; lobby cleanup should still continue.
        }

        // Log leave event for analytics
        if (isExplicit) {
          try {
            await logLobbyEvent(lobbyId, userId, 'leave', { explicit: true });
          } catch {
            // Analytics is best-effort
          }
        }

        // Cancel any pending outgoing invite regardless of explicit/disconnect —
        // an accepted invite from a disconnected sender creates a broken couple.
        const fromKey = lobbyInviteFromKey(userId);
        const pendingRoomId = await redis.get(fromKey).catch(() => null);
        if (pendingRoomId) {
          const inviteRaw = await redis.get(trialRoomKey(pendingRoomId)).catch(() => null);
          if (inviteRaw) {
            try {
              const invite = JSON.parse(inviteRaw);
              if (invite.status === 'pending') {
                const ops = [redis.del(trialRoomKey(pendingRoomId))];
                if (invite.toUserId) ops.push(redis.del(lobbyInviteToKey(invite.toUserId)));
                if (invite.inviteCode) ops.push(redis.del(lobbyInviteCodeKey(invite.inviteCode)));
                if (invite.toUserId) {
                  io.to(`user:${invite.toUserId}`).emit('lobby:invite_expired', {
                    roomId: pendingRoomId,
                    reason: 'sender_left',
                  });
                }
                await Promise.all(ops);
              }
            } catch { /* best-effort */ }
          }
          await redis.del(fromKey).catch(() => {});
        }

        if (isExplicit) {
          await redis.del(lobbyInviteToKey(userId));
          await removeLobbyMembership(redis, io, socket, userId, lobbyId, lobbyRoomName, true);
        }
        // On disconnect: Redis presence (position + active-set) is intentionally
        // preserved so the user can reconnect within the posData TTL and restore
        // their position. Invite keys are always cleaned up (see above).
      }

      if (isExplicit) {
        // Explicit leave: user has been removed from the active set by
        // removeLobbyMembership above, so the snapshot correctly excludes them.
        await broadcastLobbySnapshot(io, redis, lobbyId, lobbyRoomName);
      } else {
        // Disconnect (refresh/drop): Redis presence is intentionally kept for
        // the TTL reconnect window. Emit a targeted user_left so other clients
        // remove the ghost avatar immediately instead of waiting ~300 s for the
        // position key to expire and the next snapshot prune to fire.
        socket.to(lobbyRoomName).emit('lobby:user_left', { userId, reason: 'disconnect' });
      }

      socket.leave(lobbyRoomName);
      socket.roomId = null;
      socket.lobbyUserId = null;
      socket.lobbyId = null;
      socket.lobbyRoomName = null;
      socket.lobbyAvatarUrl = null;
    } catch {
      // best effort
    }
  }

  socket.on('lobby:positions', async (_payload, cb) => {
    try {
      if (!socket.lobbyUserId || !socket.lobbyId) return cb?.({ error: 'Not in lobby' });
      const redis = getRedis();
      await touchLobbyPresence(redis, socket.lobbyId, userId);
      const users = await getLobbyUsers(redis, socket.lobbyId);
      cb?.({ ok: true, users });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:heartbeat', async (_payload, cb) => {
    try {
      if (!socket.lobbyUserId || !socket.lobbyId) return cb?.({ error: 'Not in lobby' });
      const redis = getRedis();
      const self = await touchLobbyPresence(redis, socket.lobbyId, userId);
      cb?.({ ok: true, self });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:leave', () => leaveLobby(true));
  socket.on('disconnect', () => leaveLobby(false));
}
