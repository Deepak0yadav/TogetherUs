import { getRedis, roomPositionsKey } from '../../db/redis.js';

const POSITION_TTL = 300;

export function registerMovementHandlers(io, socket) {
  let lastLogAt = 0;
  let lastRedisErrorAt = 0;

  socket.on('move', async (payload) => {
    const now = Date.now();
    if (!socket.roomId) {
      if (now - lastLogAt > 1500) {
        console.warn('[move] ignored because socket has no roomId', { socketId: socket.id, userId: socket.user?.id });
        lastLogAt = now;
      }
      return;
    }
    const { x, y, direction, emote, gender } = payload;
    if (typeof x !== 'number' || typeof y !== 'number') {
      if (now - lastLogAt > 1500) {
        console.warn('[move] invalid payload', { socketId: socket.id, userId: socket.user?.id, payload });
        lastLogAt = now;
      }
      return;
    }
    const data = JSON.stringify({
      socketId: socket.id,
      userId: socket.user.id,
      name: socket.user.name,
      x,
      y,
      direction: direction ?? 'down',
      emote: emote ?? null,
      gender: gender ?? 'male',
      updatedAt: Date.now(),
    });

    try {
      const redis = getRedis();
      const key = roomPositionsKey(socket.roomId);
      await redis.hset(key, socket.id, data);
      await redis.expire(key, POSITION_TTL);
    } catch (error) {
      if (now - lastRedisErrorAt > 3000) {
        console.error('[move] redis write failed; broadcasting without persistence', {
          socketId: socket.id,
          userId: socket.user?.id,
          roomId: socket.roomId,
          error: error?.message,
        });
        lastRedisErrorAt = now;
      }
    }

    socket.to(socket.roomId).emit('avatar:move', {
      socketId: socket.id,
      userId: socket.user.id,
      name: socket.user.name,
      x,
      y,
      direction: direction ?? 'down',
      emote: emote ?? null,
      gender: gender ?? 'male',
    });

    if (now - lastLogAt > 1000) {
      console.log('[move] broadcast', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId: socket.roomId,
        x,
        y,
        direction: direction ?? 'down',
      });
      lastLogAt = now;
    }
  });
}
