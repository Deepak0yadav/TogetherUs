import { getRoomById, getCoupleMembers } from '../room/service.js';
import { getRedis, roomPositionsKey, focusStateKey } from '../../db/redis.js';
import { getSharedPdfState } from './feature-handlers.js';

function normalizeRoomKey(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export function registerRoomHandlers(io, socket) {
  // Build a list of { userId, name } for every socket currently in a room.
  async function getRoomPresence(roomId) {
    const roomSockets = await io.in(roomId).fetchSockets();
    const seen = new Set();
    const users = [];
    for (const s of roomSockets) {
      const uid = s.user?.id;
      if (uid && !seen.has(uid)) {
        seen.add(uid);
        users.push({ userId: uid, name: s.user.name || s.user.email?.split('@')[0] || 'Anon' });
      }
    }
    return users;
  }

  async function broadcastPresence(roomId) {
    const users = await getRoomPresence(roomId);
    io.to(roomId).emit('room:presence', { users });
  }

  socket.on('room:join', async (roomId, cb) => {
    try {
      console.log('[room:join] attempt', { socketId: socket.id, userId: socket.user?.id, roomId });
      const room = await getRoomById(roomId);
      if (!room) {
        console.warn('[room:join] room not found', { socketId: socket.id, roomId });
        return cb?.({ error: 'Room not found' });
      }
      const members = await getCoupleMembers(room.couple_id);
      if (!members.includes(socket.user.id)) {
        console.warn('[room:join] membership denied', {
          socketId: socket.id, userId: socket.user?.id, roomId,
        });
        return cb?.({ error: 'Not a member of this couple' });
      }

      await socket.join(roomId);
      socket.roomId = roomId;

      // ── Sweep stale positions ────────────────────────────────────────────
      // Any Redis entry whose socketId is no longer connected gets deleted.
      const redis = getRedis();
      const key = roomPositionsKey(roomId);
      const raw = await redis.hgetall(key) || {};

      const roomSockets = await io.in(roomId).fetchSockets();
      const activeIds = new Set(roomSockets.map((s) => s.id));

      const staleKeys = Object.keys(raw).filter((sid) => !activeIds.has(sid));
      if (staleKeys.length > 0) {
        await redis.hdel(key, ...staleKeys);
        console.log('[room:join] swept stale positions', { staleKeys, roomId });
      }

      const positions = await redis.hgetall(key) || {};

      console.log('[room:join] success', {
        socketId: socket.id, userId: socket.user?.id, roomId,
        positionEntries: Object.keys(positions).length,
        swept: staleKeys.length,
      });

      // Broadcast the clean snapshot to everyone in the room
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

      // Send current focus state if active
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
      console.error('[room:join] error', { socketId: socket.id, roomId, message: e.message });
      cb?.({ error: e.message });
    }
  });

  socket.on('disconnect', async () => {
    if (!socket.roomId) return;
    const redis = getRedis();
    await redis.hdel(roomPositionsKey(socket.roomId), socket.id);
    console.log('[room:disconnect] removed position', {
      socketId: socket.id, userId: socket.user?.id, roomId: socket.roomId,
    });
    // Tell remaining users to remove this avatar immediately
    socket.to(socket.roomId).emit('avatar:left', { socketId: socket.id, userId: socket.user.id });
    // Broadcast updated clean positions to the rest of the room
    const key = roomPositionsKey(socket.roomId);
    const positions = await getRedis().hgetall(key) || {};
    io.to(socket.roomId).emit('room:positions', positions);
    // Broadcast updated online presence after disconnect
    await broadcastPresence(socket.roomId);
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
      console.error('[room:positions] error', { socketId: socket.id, roomId: socket.roomId, message: e.message });
      cb?.({ error: e.message });
    }
  });
}
