import {
  getRedis,
  lobbyActiveKey,
  lobbyPositionKey,
  trialRoomKey,
  lobbyInviteFromKey,
  lobbyInviteToKey,
  lobbyInviteCooldownKey,
  lobbyInviteCodeKey,
} from '../../db/redis.js';
import { query } from '../../db/client.js';
import { getBlockList } from './block.service.js';
import { getLobbyEligibility } from '../public-room/publicProfile.service.js';
import crypto from 'crypto';

const LOBBY_ROOM = 'lobby:main';
const POSITION_TTL = 45;
const INVITE_TTL = 45;
const INVITE_COOLDOWN_TTL = 120;
const MOVE_RATE_LIMIT = 20;      // max moves per 1-second window per socket

function getUserId(socket) {
  return socket?.user?.id || null;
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
            EXISTS(SELECT 1 FROM profile_likes WHERE liker_id = $2 AND liked_id = p.user_id) AS is_liked
     FROM public_profiles p
     WHERE p.user_id = $1 AND p.is_complete = TRUE`,
    [userId, requesterId || userId]
  );
  if (rows[0] && !requesterId) rows[0].is_liked = false;
  return rows[0] || null;
}

async function getLobbyUsers(redis) {
  const userIds = await redis.smembers(lobbyActiveKey());
  if (!userIds.length) return [];

  const pipeline = redis.pipeline();
  userIds.forEach((uid) => pipeline.get(lobbyPositionKey(uid)));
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
      users.push({ userId: userIds[i], ...data });
    } catch {
      staleUserIds.push(userIds[i]);
    }
  });
  if (staleUserIds.length) {
    await redis.srem(lobbyActiveKey(), ...staleUserIds);
  }
  return users;
}

// If the requested (x, y) is within one tile of an existing user, nudge it to a free slot.
// This is a safety net for the rare case two clients pick the same random tile simultaneously.
// The backend has no map knowledge, so it only avoids known Redis positions.
async function findSafePosition(redis, userId, x, y) {
  const TILE = 32;
  const existing = await getLobbyUsers(redis);
  const others = existing.filter((u) => u.userId !== userId);

  const collides = (px, py) =>
    others.some((u) => Math.abs(u.x - px) < TILE && Math.abs(u.y - py) < TILE);

  if (!collides(x, y)) return { x, y };

  // Try up to 8 single-tile nudges in cardinal + diagonal directions
  const offsets = [
    [TILE, 0], [-TILE, 0], [0, TILE], [0, -TILE],
    [TILE, TILE], [-TILE, TILE], [TILE, -TILE], [-TILE, -TILE],
  ];
  for (const [dx, dy] of offsets) {
    if (!collides(x + dx, y + dy)) return { x: x + dx, y: y + dy };
  }
  return { x, y }; // accept collision as-is if no free adjacent tile found
}

export function registerLobbyHandlers(io, socket) {
  const userId = getUserId(socket);
  if (!userId) return;

  // Per-session profile cache — avoids repeated DB hits for the same profile
  const profileCache = new Map();

  // Move rate-limit state — sliding 1-second window
  // Move rate-limit: allow jitter above the client's 100ms cadence.
  let moveCount = 0;
  let moveWindowStart = 0;

  socket.on('lobby:join', async ({ avatarId, x, y } = {}, cb) => {
    try {
      const eligibility = await getLobbyEligibility(userId);
      if (!eligibility.eligible) {
        return cb?.({ error: 'Complete your public profile and community rules before entering the lobby.' });
      }

      const profile = await getPublicProfile(userId, userId);
      if (!profile) return cb?.({ error: 'Complete your public profile first.' });

      const redis = getRedis();
      // Nudge if another user already occupies the same tile (rare with frontend randomisation)
      const safe = await findSafePosition(redis, userId, Number(x) || 400, Number(y) || 300);
      const posData = {
        userId,
        avatarId: String(avatarId || 'char_1'),
        x: safe.x,
        y: safe.y,
        displayName: profile.display_name || 'Wanderer',
        vibeTag: Array.isArray(profile.interests) ? (profile.interests[0] || '') : '',
        direction: 'down',
        updatedAt: Date.now(),
      };

      await redis.sadd(lobbyActiveKey(), userId);
      await redis.setex(lobbyPositionKey(userId), POSITION_TTL, JSON.stringify(posData));
      socket.lobbyUserId = userId;
      await socket.join(LOBBY_ROOM);

      const [allUsers, myBlockList] = await Promise.all([
        getLobbyUsers(redis),
        getBlockList(userId),
      ]);

      // Filter blocked users from the snapshot sent to the joining user
      const blockSet = new Set(myBlockList);
      const filteredUsers = allUsers.filter((u) => !blockSet.has(u.userId));
      socket.emit('lobby:snapshot', { users: filteredUsers });

      socket.to(LOBBY_ROOM).emit('lobby:user_joined', posData);

      // Return authoritative position so the client can correct any spawn nudge
      cb?.({ ok: true, self: posData, users: allUsers });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:move', async ({ x, y, direction } = {}) => {
    if (!socket.lobbyUserId) return;

    // Reject non-finite coordinates (NaN, Infinity, missing)
    const nx = Number(x);
    const ny = Number(y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;

    // Drop moves that exceed MOVE_RATE_LIMIT per second
    const now = Date.now();
    if (now - moveWindowStart > 1000) {
      moveWindowStart = now;
      moveCount = 0;
    }
    if (++moveCount > MOVE_RATE_LIMIT) return;

    try {
      const redis = getRedis();
      const raw = await redis.get(lobbyPositionKey(userId));
      if (!raw) return;

      const current = JSON.parse(raw);
      const updated = {
        ...current,
        x: nx,
        y: ny,
        direction: direction || current.direction,
        updatedAt: now,
      };

      await redis.setex(lobbyPositionKey(userId), POSITION_TTL, JSON.stringify(updated));

      // Broadcast full state so peers can upsert avatars they may have missed
      socket.to(LOBBY_ROOM).emit('lobby:user_moved', {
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

  socket.on('lobby:get_profile', async ({ targetUserId } = {}, cb) => {
    try {
      if (!targetUserId) return cb?.({ error: 'Missing targetUserId' });

      if (profileCache.has(targetUserId)) {
        return cb?.({ ok: true, profile: profileCache.get(targetUserId) });
      }

      const profile = await getPublicProfile(targetUserId, userId);
      if (!profile) return cb?.({ error: 'Profile not found' });

      profileCache.set(targetUserId, profile);
      cb?.({ ok: true, profile });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:invite', async ({ toUserId } = {}, cb) => {
    try {
      if (!toUserId) return cb?.({ error: 'Missing toUserId' });
      if (toUserId === userId) return cb?.({ error: 'Cannot invite yourself' });

      const redis = getRedis();
      const fromKey = lobbyInviteFromKey(userId);
      const toKey = lobbyInviteToKey(toUserId);
      const cooldownKey = lobbyInviteCooldownKey(userId, toUserId);

      // One active outgoing invite per sender
      if (await redis.get(fromKey)) {
        return cb?.({ error: 'You already have an active invite out' });
      }

      // Cooldown between this pair after a decline or expiry
      if (await redis.get(cooldownKey)) {
        return cb?.({ error: 'Please wait before inviting this person again' });
      }

      // Target can only have one pending incoming invite at a time
      if (await redis.get(toKey)) {
        return cb?.({ error: 'That person already has a pending invite' });
      }

      const [myProfile, theirProfile, myBlockList, theirBlockList] = await Promise.all([
        getPublicProfile(userId, userId),
        getPublicProfile(toUserId, userId),
        getBlockList(userId),
        getBlockList(toUserId),
      ]);

      if (!myProfile) return cb?.({ error: 'Complete your profile first' });
      if (!theirProfile) return cb?.({ error: 'That user has no public profile' });

      // Refuse if either side has blocked the other
      if (myBlockList.includes(toUserId) || theirBlockList.includes(userId)) {
        return cb?.({ error: 'Cannot invite this user' });
      }

      const inLobby = await redis.sismember(lobbyActiveKey(), toUserId);
      if (!inLobby) return cb?.({ error: 'That person has left the lobby' });

      const roomId = crypto.randomUUID();
      const inviteCode = crypto.randomBytes(6).toString('hex'); // 12-char hex, used for shareable link
      const inviteData = {
        roomId,
        inviteCode,
        fromUserId: userId,
        toUserId,
        fromProfile: {
          display_name: myProfile.display_name,
          avatar_url: myProfile.avatar_url,
          bio: myProfile.bio,
          interests: myProfile.interests,
          age: myProfile.age,
          city_region: myProfile.city_region,
        },
        status: 'pending',
        createdAt: Date.now(),
      };

      await Promise.all([
        redis.setex(trialRoomKey(roomId), INVITE_TTL, JSON.stringify(inviteData)),
        redis.setex(fromKey, INVITE_TTL, roomId),
        redis.setex(toKey, INVITE_TTL, roomId),
        redis.setex(lobbyInviteCodeKey(inviteCode), INVITE_TTL, roomId),
      ]);

      const lobbyRoomSockets = await io.in(LOBBY_ROOM).fetchSockets();
      lobbyRoomSockets
        .filter((s) => (s?.user?.id || s?.data?.userId) === toUserId)
        .forEach((s) => s.emit('lobby:invite_received', { roomId, fromProfile: inviteData.fromProfile }));

      // Authoritative expiry — fires if invite is never responded to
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

          socket.emit('lobby:invite_expired', { roomId });

          const allSockets = await io.in(LOBBY_ROOM).fetchSockets();
          allSockets
            .filter((s) => (s?.user?.id || s?.data?.userId) === toUserId)
            .forEach((s) => s.emit('lobby:invite_expired', { roomId }));
        } catch {
          // best effort
        }
      }, INVITE_TTL * 1000);

      cb?.({ ok: true, roomId, inviteCode });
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
        const cooldownKey = lobbyInviteCooldownKey(inviteData.fromUserId, userId);
        await Promise.all([
          redis.del(trialRoomKey(roomId)),
          redis.del(fromKey),
          redis.del(toKey),
          redis.setex(cooldownKey, INVITE_COOLDOWN_TTL, '1'),
          inviteData.inviteCode ? redis.del(lobbyInviteCodeKey(inviteData.inviteCode)) : Promise.resolve(),
        ]);

        const allSockets = await io.in(LOBBY_ROOM).fetchSockets();
        allSockets
          .filter((s) => (s?.user?.id || s?.data?.userId) === inviteData.fromUserId)
          .forEach((s) => s.emit('lobby:invite_declined', { roomId }));

        return cb?.({ ok: true, accepted: false });
      }

      // Accept — promote to active trial room, 32-minute TTL
      const TRIAL_TTL = 32 * 60;
      const activeData = {
        ...inviteData,
        status: 'active',
        startedAt: Date.now(),
        user1StayLonger: false,
        user2StayLonger: false,
      };

      await Promise.all([
        redis.setex(trialRoomKey(roomId), TRIAL_TTL, JSON.stringify(activeData)),
        redis.del(fromKey),
        redis.del(toKey),
        inviteData.inviteCode ? redis.del(lobbyInviteCodeKey(inviteData.inviteCode)) : Promise.resolve(),
      ]);

      const allSockets = await io.in(LOBBY_ROOM).fetchSockets();
      allSockets
        .filter((s) => (s?.user?.id || s?.data?.userId) === inviteData.fromUserId)
        .forEach((s) => s.emit('lobby:invite_accepted', { roomId }));

      cb?.({ ok: true, accepted: true, roomId });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  async function leaveLobby() {
    if (!socket.lobbyUserId) return;
    try {
      const redis = getRedis();
      const lobbySockets = await io.in(LOBBY_ROOM).fetchSockets();
      const hasAnotherSocketForUser = lobbySockets.some((s) => {
        if (s.id === socket.id) return false;
        return (s?.user?.id || s?.data?.userId) === userId;
      });

      if (!hasAnotherSocketForUser) {
        // Cancel any pending outgoing invite
        const fromKey = lobbyInviteFromKey(userId);
        const pendingRoomId = await redis.get(fromKey);
        if (pendingRoomId) {
          const inviteRaw = await redis.get(trialRoomKey(pendingRoomId));
          if (inviteRaw) {
            const invite = JSON.parse(inviteRaw);
            if (invite.status === 'pending') {
              const ops = [redis.del(trialRoomKey(pendingRoomId))];
              if (invite.toUserId) ops.push(redis.del(lobbyInviteToKey(invite.toUserId)));
              if (invite.inviteCode) ops.push(redis.del(lobbyInviteCodeKey(invite.inviteCode)));
              await Promise.all(ops);
            }
          }
          await redis.del(fromKey);
        }

        // Remove stale incoming invite pointer
        await redis.del(lobbyInviteToKey(userId));
        await redis.srem(lobbyActiveKey(), userId);
        await redis.del(lobbyPositionKey(userId));
        socket.to(LOBBY_ROOM).emit('lobby:user_left', { userId });
      }

      profileCache.clear();
      socket.leave(LOBBY_ROOM);
      socket.lobbyUserId = null;
    } catch {
      // best effort
    }
  }

  // On-demand snapshot — mirrors room:positions; used by clients for periodic recovery
  socket.on('lobby:positions', async (_payload, cb) => {
    try {
      if (!socket.lobbyUserId) return cb?.({ error: 'Not in lobby' });
      const redis = getRedis();
      const users = await getLobbyUsers(redis);
      cb?.({ ok: true, users });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:leave', leaveLobby);
  socket.on('disconnect', leaveLobby);
}
