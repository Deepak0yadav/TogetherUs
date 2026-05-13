import { getRedis, lobbyActiveKey, lobbyPositionKey, trialRoomKey } from '../../db/redis.js';
import { query } from '../../db/client.js';
import crypto from 'crypto';

const LOBBY_ROOM = 'lobby:main';
const POSITION_TTL = 45; // seconds — refreshed on each move
const INVITE_TTL = 45;   // seconds — pending invite expires

function getUserId(socket) {
  return socket?.user?.id || null;
}

async function getPublicProfile(userId) {
  const { rows } = await query(
    `SELECT id, user_id, display_name, bio, gender, interested_in, city_region,
            languages, interests, interest_genres, avatar_url, additional_photo_urls,
            personality, conversation_styles, relationship_intent, preferred_event_times,
            sleep_schedule, work_study_status, is_complete,
            EXTRACT(YEAR FROM AGE(NOW(), date_of_birth))::int AS age
     FROM public_profiles
     WHERE user_id = $1 AND is_complete = TRUE`,
    [userId]
  );
  return rows[0] || null;
}

async function getLobbyUsers(redis) {
  const userIds = await redis.smembers(lobbyActiveKey());
  if (!userIds.length) return [];

  const pipeline = redis.pipeline();
  userIds.forEach((uid) => pipeline.get(lobbyPositionKey(uid)));
  const results = await pipeline.exec();

  const users = [];
  results.forEach(([err, raw], i) => {
    if (err || !raw) return;
    try {
      const data = JSON.parse(raw);
      users.push({ userId: userIds[i], ...data });
    } catch {
      // malformed entry
    }
  });
  return users;
}

export function registerLobbyHandlers(io, socket) {
  const userId = getUserId(socket);
  if (!userId) return;

  socket.on('lobby:join', async ({ avatarId, x, y } = {}, cb) => {
    try {
      const profile = await getPublicProfile(userId);
      if (!profile) return cb?.({ error: 'Complete your public profile first.' });

      const redis = getRedis();
      const posData = {
        userId,
        avatarId: String(avatarId || 'char_1'),
        x: Number(x) || 400,
        y: Number(y) || 300,
        displayName: profile.display_name || 'Wanderer',
        vibeTag: Array.isArray(profile.interests) ? (profile.interests[0] || '') : '',
        direction: 'down',
        updatedAt: Date.now(),
      };

      await redis.sadd(lobbyActiveKey(), userId);
      await redis.setex(lobbyPositionKey(userId), POSITION_TTL, JSON.stringify(posData));
      socket.lobbyUserId = userId;
      await socket.join(LOBBY_ROOM);

      const allUsers = await getLobbyUsers(redis);

      // Send current snapshot to the joining user
      socket.emit('lobby:snapshot', { users: allUsers });

      // Announce this user's arrival to others
      socket.to(LOBBY_ROOM).emit('lobby:user_joined', posData);

      cb?.({ ok: true });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('lobby:move', async ({ x, y, direction } = {}) => {
    if (!socket.lobbyUserId) return;
    try {
      const redis = getRedis();
      const raw = await redis.get(lobbyPositionKey(userId));
      if (!raw) return;

      const current = JSON.parse(raw);
      const updated = {
        ...current,
        x: Number(x) ?? current.x,
        y: Number(y) ?? current.y,
        direction: direction || current.direction,
        updatedAt: Date.now(),
      };

      await redis.setex(lobbyPositionKey(userId), POSITION_TTL, JSON.stringify(updated));
      socket.to(LOBBY_ROOM).emit('lobby:user_moved', {
        userId,
        x: updated.x,
        y: updated.y,
        direction: updated.direction,
      });
    } catch {
      // best effort
    }
  });

  socket.on('lobby:get_profile', async ({ targetUserId } = {}, cb) => {
    try {
      if (!targetUserId) return cb?.({ error: 'Missing targetUserId' });
      const profile = await getPublicProfile(targetUserId);
      if (!profile) return cb?.({ error: 'Profile not found' });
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

      // Prevent duplicate outgoing invites
      const existingKey = `lobby:invite:from:${userId}`;
      const existing = await redis.get(existingKey);
      if (existing) return cb?.({ error: 'You already have an active invite out' });

      const [myProfile, theirProfile] = await Promise.all([
        getPublicProfile(userId),
        getPublicProfile(toUserId),
      ]);

      if (!myProfile) return cb?.({ error: 'Complete your profile first' });
      if (!theirProfile) return cb?.({ error: 'That user has no public profile' });

      // Check if target is still in lobby
      const inLobby = await redis.sismember(lobbyActiveKey(), toUserId);
      if (!inLobby) return cb?.({ error: 'That person has left the lobby' });

      const roomId = crypto.randomUUID();
      const inviteData = {
        roomId,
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

      await redis.setex(trialRoomKey(roomId), INVITE_TTL, JSON.stringify(inviteData));
      await redis.setex(existingKey, INVITE_TTL, roomId);

      // Emit to all sockets of the target user in the lobby
      const lobbyRoomSockets = await io.in(LOBBY_ROOM).fetchSockets();
      const targetSockets = lobbyRoomSockets.filter(
        (s) => (s?.user?.id || s?.data?.userId) === toUserId
      );
      targetSockets.forEach((s) => {
        s.emit('lobby:invite_received', {
          roomId,
          fromProfile: inviteData.fromProfile,
        });
      });

      cb?.({ ok: true, roomId });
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

      if (!accept) {
        // Silent decline — just delete the keys, sender gets no event
        await redis.del(trialRoomKey(roomId));
        await redis.del(`lobby:invite:from:${inviteData.fromUserId}`);
        return cb?.({ ok: true, accepted: false });
      }

      // Accept — mark room as active, TTL = 32 minutes
      const TRIAL_TTL = 32 * 60;
      const activeData = {
        ...inviteData,
        status: 'active',
        startedAt: Date.now(),
        user1StayLonger: false,
        user2StayLonger: false,
      };

      await redis.setex(trialRoomKey(roomId), TRIAL_TTL, JSON.stringify(activeData));
      await redis.del(`lobby:invite:from:${inviteData.fromUserId}`);

      // Notify the sender that their invite was accepted
      const lobbyRoomSockets = await io.in(LOBBY_ROOM).fetchSockets();
      const senderSockets = lobbyRoomSockets.filter(
        (s) => (s?.user?.id || s?.data?.userId) === inviteData.fromUserId
      );
      senderSockets.forEach((s) => {
        s.emit('lobby:invite_accepted', { roomId });
      });

      cb?.({ ok: true, accepted: true, roomId });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  async function leaveLobby() {
    if (!socket.lobbyUserId) return;
    try {
      const redis = getRedis();
      await redis.srem(lobbyActiveKey(), userId);
      await redis.del(lobbyPositionKey(userId));
      socket.to(LOBBY_ROOM).emit('lobby:user_left', { userId });
      socket.leave(LOBBY_ROOM);
      socket.lobbyUserId = null;
    } catch {
      // best effort
    }
  }

  socket.on('lobby:leave', leaveLobby);
  socket.on('disconnect', leaveLobby);
}
