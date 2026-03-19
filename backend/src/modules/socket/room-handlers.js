import { getRoomById, getCoupleMembers } from '../room/service.js';
import { getRedis, roomPositionsKey } from '../../db/redis.js';

export function registerRoomHandlers(io, socket) {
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
          socketId: socket.id,
          userId: socket.user?.id,
          roomId,
          coupleId: room.couple_id,
          members,
        });
        return cb?.({ error: 'Not a member of this couple' });
      }
      await socket.join(roomId);
      socket.roomId = roomId;
      const redis = getRedis();
      const positions = await redis.hgetall(roomPositionsKey(roomId));
      console.log('[room:join] success', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId,
        positionEntries: Object.keys(positions || {}).length,
      });
      cb?.({ ok: true, positions: positions || {} });
    } catch (e) {
      console.error('[room:join] error', { socketId: socket.id, roomId, message: e.message });
      cb?.({ error: e.message });
    }
  });

  socket.on('disconnect', async () => {
    if (socket.roomId) {
      const redis = getRedis();
      await redis.hdel(roomPositionsKey(socket.roomId), socket.id);
      console.log('[room:disconnect] cleaned position', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId: socket.roomId,
      });
      socket.to(socket.roomId).emit('avatar:left', { socketId: socket.id, userId: socket.user.id });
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
      console.error('[room:positions] error', { socketId: socket.id, roomId: socket.roomId, message: e.message });
      cb?.({ error: e.message });
    }
  });
}
