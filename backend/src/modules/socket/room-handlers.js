import { getRoomById } from '../room/service.js';
import { getRedis, roomPositionsKey, focusStateKey, chatHistoryVisibleSinceKey, lobbyPrivatePairsKey, privateRoomLobbyKey } from '../../db/redis.js';
import { getSharedPdfState } from './feature-handlers.js';
import { findUserById } from '../auth/service.js';
import { markRoomEmptyIfVacant, markRoomOccupied } from '../room/lifecycle.service.js';

const ROOM_POSITION_TTL_SECONDS = 300;
const MAX_DISPLAY_NAME_LENGTH = 48;

function normalizeRoomKey(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function getEmailPrefix(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail.includes('@')) return '';
  return normalizedEmail.split('@')[0] || '';
}

function normalizeDisplayName(name, email, fallback = 'Anon') {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = normalizeEmail(email);

  if (trimmedName) {
    if (normalizedEmail && trimmedName.toLowerCase() === normalizedEmail) {
      return (getEmailPrefix(normalizedEmail) || fallback).slice(0, MAX_DISPLAY_NAME_LENGTH);
    }
    return trimmedName.slice(0, MAX_DISPLAY_NAME_LENGTH);
  }

  return (getEmailPrefix(normalizedEmail) || fallback).slice(0, MAX_DISPLAY_NAME_LENGTH);
}

function getDisplayNameFromSocket(socketLike, fallback = 'Anon') {
  const name = socketLike?.user?.name || socketLike?.data?.name;
  const email = socketLike?.user?.email || socketLike?.data?.email;
  return normalizeDisplayName(name, email, fallback);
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
    name: getDisplayNameFromSocket(socket, 'User'),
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
    selectedCharacterId:
      initialPresence?.selectedCharacterId ?? latestKnownPresence?.selectedCharacterId ?? null,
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

function logRoomLifecycle(_socket, _eventName, _extra = {}) {
  // Lifecycle events suppressed in production to avoid log noise.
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
        let dbUser = null;
        try {
          dbUser = await findUserById(uid);
        } catch {
          dbUser = null;
        }
        users.push({
          userId: uid,
          name: normalizeDisplayName(
            dbUser?.name || s.user?.name || s.data?.name,
            dbUser?.email || s.user?.email || s.data?.email,
            'Anon'
          ),
          isMobile: Boolean(s.user?.isMobile),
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
    logRoomLifecycle(socket, 'leave:start', { leavingRoomId: roomId });

    let positions = {};
    try {
      const redis = getRedis();
      await redis.hdel(roomPositionsKey(roomId), socket.id);
      positions = (await redis.hgetall(roomPositionsKey(roomId))) || {};
    } catch (error) {}

    socket.leave(roomId);
    socket.to(roomId).emit('avatar:left', {
      socketId: socket.id,
      userId: socket.user.id,
    });

    io.to(roomId).emit('room:positions', positions);
    await broadcastPresence(roomId);
    await markRoomEmptyIfVacant(roomId);

    // Decrement lobby private-pairs count when a user leaves a lobby-originated room.
    try {
      const redis = getRedis();
      const pairLobbyId = await redis.get(privateRoomLobbyKey(roomId));
      if (pairLobbyId) {
        const removed = await redis.srem(lobbyPrivatePairsKey(pairLobbyId), roomId);
        if (removed > 0) {
          const pairsCount = await redis.scard(lobbyPrivatePairsKey(pairLobbyId));
          io.to(`lobby:${pairLobbyId}`).emit('lobby:pairs_count', { count: pairsCount });
        }
      }
    } catch (_) {}

    socket.roomId = null;
    logRoomLifecycle(socket, 'leave:done', { leftRoomId: roomId });
  }

  socket.on('room:join', async (payload, cb) => {
    let roomId = '';
    try {
      const normalized = normalizeJoinPayload(payload);
      roomId = normalized.roomId;
      const { initialPresence } = normalized;
      logRoomLifecycle(socket, 'join:requested', {
        requestedRoomId: roomId,
        hasInitialPresence: Boolean(initialPresence),
      });
      const room = await getRoomById(roomId);
      if (!room) {
        logRoomLifecycle(socket, 'join:rejected', {
          requestedRoomId: roomId,
          reason: 'room_not_found',
        });
        return cb?.({ error: 'Room not found' });
      }

      await markRoomOccupied(roomId);

      const redis = getRedis();
      const key = roomPositionsKey(roomId);

      const existingRoomSockets = await io.in(roomId).fetchSockets();
      const activeUserIds = getActiveUserIds(existingRoomSockets);
      // Couple room safety guard: max two active users.
      if (activeUserIds.size >= 2 && !activeUserIds.has(socket.user.id)) {
        logRoomLifecycle(socket, 'join:rejected', {
          requestedRoomId: roomId,
          reason: 'room_full',
          activeUserIds: Array.from(activeUserIds),
        });
        return cb?.({ error: 'Room is full' });
      }

      // One active socket per user per room (latest connection wins).
      const sameUserSockets = existingRoomSockets.filter(
        (s) => getSocketUserId(s) === socket.user.id && s.id !== socket.id
      );
      if (sameUserSockets.length > 0) {
        logRoomLifecycle(socket, 'join:replace-stale-sockets', {
          requestedRoomId: roomId,
          replacedSocketIds: sameUserSockets.map((s) => s.id),
        });
        const replacedSocketIds = sameUserSockets.map((s) => s.id);
        await redis.hdel(key, ...replacedSocketIds);

        sameUserSockets.forEach((staleSocket) => {
          staleSocket.leave(roomId);
          staleSocket.disconnect(true);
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

      // Broadcast the clean snapshot to everyone in the room.
      io.to(roomId).emit('room:positions', positions);

      const normalizedRoomId = normalizeRoomKey(roomId);
      const activePdf = await getSharedPdfState(normalizedRoomId);

      if (activePdf) {
        socket.emit('pdf:state', {
          roomId: normalizedRoomId,
          state: activePdf,
        });

        // Legacy hydration for older clients.
        if (activePdf?.url) {
          socket.emit('pdf-uploaded', { roomId: normalizedRoomId, url: activePdf.url });
          socket.emit('pdf-change', { roomId: normalizedRoomId, page: activePdf.page || 1 });
        }
      }

      // Send current focus state if active.
      const focusRaw = await redis.get(focusStateKey(roomId));
      if (focusRaw) {
        const focusState = JSON.parse(focusRaw);
        socket.emit('focus:start', { remaining: focusState.remaining, total: focusState.total });
      }

      // Broadcast who's online in this room to all members
      await broadcastPresence(roomId);

      logRoomLifecycle(socket, 'join:success', {
        joinedRoomId: roomId,
      });
      cb?.({ ok: true, positions });
    } catch (e) {
      logRoomLifecycle(socket, 'join:error', {
        requestedRoomId: roomId,
        error: e.message,
      });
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

        return cb?.({ ok: true, positions: {}, degraded: 'redis_quota_exceeded' });
      }

      cb?.({ error: e.message });
    }
  });

  socket.on('room:leave', async () => {
    try {
      await leaveCurrentRoom();
    } catch (error) {}
  });

  // Emitted when the user explicitly clicks "Leave" (intentional, not a refresh/disconnect).
  // Immediately notifies the partner so they can show a "wandered off" overlay without
  // waiting for the 30-second grace period used for disconnects.
  socket.on('leave_private_room', async ({ roomId } = {}) => {
    try {
      const targetRoomId = roomId || socket.roomId;
      if (!targetRoomId) return;

      const roomSockets = await io.in(targetRoomId).fetchSockets();
      for (const s of roomSockets) {
        const partnerId = getSocketUserId(s);
        if (!partnerId || s.id === socket.id) continue;
        io.to(`user:${partnerId}`).emit('partner_left_room', {
          userId: socket.user?.id,
          roomId: targetRoomId,
        });
      }

      await leaveCurrentRoom();
    } catch (_) {}
  });

  socket.on('disconnect', async () => {
    if (!socket.roomId) return;
    const roomId = socket.roomId;
    logRoomLifecycle(socket, 'disconnect', { disconnectRoomId: roomId });
    try {
      await leaveCurrentRoom();
    } catch (error) {}
  });

  socket.on('room:positions', async (_payload, cb) => {
    try {
      if (!socket.roomId) {
        return cb?.({ error: 'Not in a room' });
      }

      const redis = getRedis();
      const positions = await redis.hgetall(roomPositionsKey(socket.roomId));
      cb?.({ ok: true, positions: positions || {} });
    } catch (e) {
      if (isRedisQuotaError(e)) {
        return cb?.({ ok: true, positions: {}, degraded: 'redis_quota_exceeded' });
      }

      cb?.({ error: e.message });
    }
  });

  // Emitted by the client after a successful PATCH /auth/profile so that other
  // room members immediately see the updated display name without reconnecting.
  socket.on('profile:sync', async () => {
    try {
      // Re-read from DB so we never trust client-supplied values.
      const freshUser = await findUserById(socket.user?.id);
      if (!freshUser?.name) return;

      console.log(`[profile:sync] received userId=${socket.user?.id} newName="${freshUser.name}" roomId=${socket.roomId || 'none'}`);

      // Patch the live socket user so subsequent avatar:move and chat events
      // carry the correct values without waiting for reconnect.
      socket.user.name = freshUser.name;
      socket.data.name = freshUser.name;
      if (freshUser.selected_character_id) {
        socket.user.selectedCharacterId = freshUser.selected_character_id;
      }

      if (!socket.roomId) return;

      // Update the Redis position entry so room:positions snapshots also
      // reflect the new name/character before the next move event overwrites it.
      try {
        const redis = getRedis();
        const key = roomPositionsKey(socket.roomId);
        const raw = await redis.hget(key, socket.id);
        if (raw) {
          const parsed = parseStoredPosition(raw);
          if (parsed) {
            const patch = { ...parsed, name: freshUser.name };
            if (freshUser.selected_character_id) {
              patch.selectedCharacterId = freshUser.selected_character_id;
            }
            await redis.hset(key, socket.id, JSON.stringify(patch));
            console.log(`[profile:sync] Redis position updated for socketId=${socket.id} name="${freshUser.name}"`);
          }
        }
      } catch (_) { /* best-effort */ }

      // Re-broadcast positions and presence so all room members immediately see
      // the updated name/character without waiting for the next move event.
      try {
        const redis = getRedis();
        const positions = await redis.hgetall(roomPositionsKey(socket.roomId));
        console.log(`[profile:sync] broadcasting room:positions to room ${socket.roomId} (${Object.keys(positions || {}).length} entries)`);
        io.to(socket.roomId).emit('room:positions', positions || {});
      } catch (_) { /* best-effort */ }
      console.log(`[profile:sync] broadcasting room:presence to room ${socket.roomId}`);
      await broadcastPresence(socket.roomId);
    } catch (_) { /* best-effort: don't crash the socket on profile sync failure */ }
  });
}
