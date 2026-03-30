import { getRoomById } from '../room/service.js';
import { getRedis, roomPositionsKey, focusStateKey, chatHistoryVisibleSinceKey } from '../../db/redis.js';
import { getSharedPdfState } from './feature-handlers.js';

const ROOM_POSITION_TTL_SECONDS = 300;
function normalizeRoomKey(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function getSocketUserId(socketLike) {
  return socketLike?.user?.id || socketLike?.data?.userId || null;
}

function normalizeJoinPayload(payload) {
  if (typeof payload === 'string') {
    return { roomId: normalizeRoomKey(payload), initialPresence: null };
  }

  if (!payload || typeof payload !== 'object') {
    return { roomId: '', initialPresence: null };
  }

  const roomId = normalizeRoomKey(payload.roomId);
  const initialPresence =
    payload.initialPresence && typeof payload.initialPresence === 'object'
      ? payload.initialPresence
      : null;

  return { roomId, initialPresence };
}

function parseStoredPosition(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function isValidCoordinate(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function getLatestKnownPresence(rawPositions, userId) {
  const entries = Object.values(rawPositions || {})
    .map(parseStoredPosition)
    .filter((entry) => entry?.userId === userId)
    .sort((a, b) => Number(b?.updatedAt || 0) - Number(a?.updatedAt || 0));

  return entries[0] || null;
}

function buildSeedPresence(socket, rawPositions, initialPresence = null) {
  const latestKnownPresence = getLatestKnownPresence(rawPositions, socket.user.id);
  const hasInitialCoordinates =
    isValidCoordinate(initialPresence?.x) && isValidCoordinate(initialPresence?.y);

  if (!hasInitialCoordinates && !latestKnownPresence) {
    return null;
  }

  return {
    socketId: socket.id,
    userId: socket.user.id,
    name: socket.user.name,
    x: hasInitialCoordinates
      ? Number(initialPresence.x.toFixed(2))
      : latestKnownPresence.x,
    y: hasInitialCoordinates
      ? Number(initialPresence.y.toFixed(2))
      : latestKnownPresence.y,
    direction:
      typeof initialPresence?.direction === 'string' && initialPresence.direction.trim()
        ? initialPresence.direction.trim()
        : latestKnownPresence?.direction || 'down',
    emote:
      typeof initialPresence?.emote === 'string'
        ? initialPresence.emote
        : latestKnownPresence?.emote ?? null,
    gender:
      typeof initialPresence?.gender === 'string' && initialPresence.gender.trim()
        ? initialPresence.gender.trim()
        : latestKnownPresence?.gender || 'male',
    updatedAt: Date.now(),
  };
}

function getActiveUserIds(sockets = []) {
  return new Set(
    sockets
      .map((s) => getSocketUserId(s))
      .filter(Boolean)
  );
}

function isRedisQuotaError(error) {
  const msg = String(error?.message || '');
  return /max requests limit exceeded/i.test(msg);
}

export function registerRoomHandlers(io, socket) {
  // Build a list of { userId, name } for every socket currently in a room.
  async function getRoomPresence(roomId) {
    const roomSockets = await io.in(roomId).fetchSockets();
    const seen = new Set();
    const users = [];
    for (const s of roomSockets) {
      const uid = getSocketUserId(s);
      if (uid && !seen.has(uid)) {
        seen.add(uid);
        users.push({
          userId: uid,
          name: s.user?.name || s.data?.name || s.user?.email?.split('@')[0] || s.data?.email?.split('@')[0] || 'Anon',
        });
      }
    }
    return users;
  }

  async function broadcastPresence(roomId) {
    const users = await getRoomPresence(roomId);
    io.to(roomId).emit('room:presence', { users });
  }

  async function leaveCurrentRoom() {
    const roomId = socket.roomId;
    if (!roomId) return;

    let positions = {};
    try {
      const redis = getRedis();
      await redis.hdel(roomPositionsKey(roomId), socket.id);
      positions = (await redis.hgetall(roomPositionsKey(roomId))) || {};
    } catch (error) {
      console.warn('[room:leave] redis cleanup failed', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId,
        message: error?.message,
      });
    }

    socket.leave(roomId);
    socket.to(roomId).emit('avatar:left', {
      socketId: socket.id,
      userId: socket.user.id,
    });

    io.to(roomId).emit('room:positions', positions);
    await broadcastPresence(roomId);
    socket.roomId = null;
  }

  socket.on('room:join', async (payload, cb) => {
    let roomId = '';
    try {
      const normalized = normalizeJoinPayload(payload);
      roomId = normalized.roomId;
      const { initialPresence } = normalized;
      console.log('[room:join] attempt', { socketId: socket.id, userId: socket.user?.id, roomId });
      const room = await getRoomById(roomId);
      if (!room) {
        console.warn('[room:join] room not found', { socketId: socket.id, roomId });
        return cb?.({ error: 'Room not found' });
      }

      const redis = getRedis();
      const key = roomPositionsKey(roomId);

      const existingRoomSockets = await io.in(roomId).fetchSockets();
      const activeUserIds = getActiveUserIds(existingRoomSockets);
      // Couple room safety guard: max two active users.
      if (activeUserIds.size >= 2 && !activeUserIds.has(socket.user.id)) {
        console.warn('[room:join] denied because room already has two active users', {
          socketId: socket.id,
          userId: socket.user?.id,
          roomId,
          activeUsers: [...activeUserIds],
        });
        return cb?.({ error: 'Room is full' });
      }

      // One active socket per user per room (latest connection wins).
      const sameUserSockets = existingRoomSockets.filter(
        (s) => getSocketUserId(s) === socket.user.id && s.id !== socket.id
      );
      if (sameUserSockets.length > 0) {
        const replacedSocketIds = sameUserSockets.map((s) => s.id);
        await redis.hdel(key, ...replacedSocketIds);

        sameUserSockets.forEach((staleSocket) => {
          staleSocket.leave(roomId);
          staleSocket.disconnect(true);
        });

        console.log('[room:join] replaced previous socket(s) for user', {
          roomId,
          userId: socket.user?.id,
          replacedSocketIds,
        });
      }

      await socket.join(roomId);
      socket.roomId = roomId;

      if (socket.user?.id) {
        await redis.hset(
          chatHistoryVisibleSinceKey(roomId),
          String(socket.user.id),
          String(Date.now())
        );
      }

      // Sweep stale positions (socket IDs that are no longer connected in this room).
      const raw = (await redis.hgetall(key)) || {};
      const roomSockets = await io.in(roomId).fetchSockets();
      const activeIds = new Set(roomSockets.map((s) => s.id));

      const staleKeys = Object.keys(raw).filter((sid) => !activeIds.has(sid));
      if (staleKeys.length > 0) {
        await redis.hdel(key, ...staleKeys);
        console.log('[room:join] swept stale positions', { staleKeys, roomId });
      }

      const currentEntry = await redis.hget(key, socket.id);
      const shouldSeedCurrentSocket =
        !currentEntry ||
        (isValidCoordinate(initialPresence?.x) && isValidCoordinate(initialPresence?.y));

      if (shouldSeedCurrentSocket) {
        const latestRawPositions = (await redis.hgetall(key)) || {};
        const seededPresence = buildSeedPresence(socket, latestRawPositions, initialPresence);
        if (seededPresence) {
          await redis.hset(key, socket.id, JSON.stringify(seededPresence));
          await redis.expire(key, ROOM_POSITION_TTL_SECONDS);
        }
      }

      const positions = (await redis.hgetall(key)) || {};

      console.log('[room:join] success', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId,
        positionEntries: Object.keys(positions).length,
        swept: staleKeys.length,
      });

      // Broadcast the clean snapshot to everyone in the room.
      io.to(roomId).emit('room:positions', positions);

      const normalizedRoomId = normalizeRoomKey(roomId);
      const activePdf = getSharedPdfState(normalizedRoomId);
      console.log('[pdf-debug][join] room join pdf state lookup', {
        socketId: socket.id,
        roomId,
        normalizedRoomId,
        hasActivePdf: Boolean(activePdf?.url),
        page: activePdf?.page,
      });

      if (activePdf?.url) {
        console.log('[pdf-debug][join] sending existing shared pdf to joining socket', {
          socketId: socket.id,
          normalizedRoomId,
          url: activePdf.url,
          page: activePdf.page || 1,
        });
        socket.emit('pdf-uploaded', { roomId: normalizedRoomId, url: activePdf.url });
        socket.emit('pdf-change', { roomId: normalizedRoomId, page: activePdf.page || 1 });
      }

      // Send current focus state if active.
      const focusRaw = await redis.get(focusStateKey(roomId));
      if (focusRaw) {
        const focusState = JSON.parse(focusRaw);
        console.log('[focus-debug][join] sending existing focus state to joining socket', {
          socketId: socket.id,
          roomId,
          remaining: focusState.remaining,
        });
        socket.emit('focus:start', { remaining: focusState.remaining, total: focusState.total });
      }

      // Broadcast who's online in this room to all members
      await broadcastPresence(roomId);

      cb?.({ ok: true, positions });
    } catch (e) {
      if (isRedisQuotaError(e)) {
        try {
          if (roomId && socket.roomId !== roomId) {
            await socket.join(roomId);
            socket.roomId = roomId;
          }
          await broadcastPresence(roomId);
        } catch {
          // best-effort fallback
        }

        console.warn('[room:join] degraded (redis quota exceeded)', {
          socketId: socket.id,
          userId: socket.user?.id,
          roomId,
        });
        return cb?.({ ok: true, positions: {}, degraded: 'redis_quota_exceeded' });
      }

      console.error('[room:join] error', { socketId: socket.id, roomId, message: e.message });
      cb?.({ error: e.message });
    }
  });

  socket.on('room:leave', async () => {
    try {
      await leaveCurrentRoom();
      console.log('[room:leave] success', {
        socketId: socket.id,
        userId: socket.user?.id,
      });
    } catch (error) {
      console.error('[room:leave] error', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId: socket.roomId,
        message: error.message,
      });
    }
  });

  socket.on('disconnect', async () => {
    if (!socket.roomId) return;
    const roomId = socket.roomId;
    try {
      await leaveCurrentRoom();
      console.log('[room:disconnect] removed position', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId,
      });
    } catch (error) {
      console.error('[room:disconnect] cleanup failed', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId,
        message: error?.message,
      });
    }
  });

  socket.on('room:positions', async (_payload, cb) => {
    try {
      if (!socket.roomId) {
        console.warn('[room:positions] requested without room', { socketId: socket.id, userId: socket.user?.id });
        return cb?.({ error: 'Not in a room' });
      }

      const redis = getRedis();
      const positions = await redis.hgetall(roomPositionsKey(socket.roomId));
      console.log('[room:positions] snapshot', {
        socketId: socket.id,
        roomId: socket.roomId,
        positionEntries: Object.keys(positions || {}).length,
      });
      cb?.({ ok: true, positions: positions || {} });
    } catch (e) {
      if (isRedisQuotaError(e)) {
        console.warn('[room:positions] degraded (redis quota exceeded)', {
          socketId: socket.id,
          roomId: socket.roomId,
        });
        return cb?.({ ok: true, positions: {}, degraded: 'redis_quota_exceeded' });
      }

      console.error('[room:positions] error', { socketId: socket.id, roomId: socket.roomId, message: e.message });
      cb?.({ error: e.message });
    }
  });
}
