import { getRedis, roomPositionsKey } from '../../db/redis.js';

const POSITION_TTL = 300;

export function registerMovementHandlers(io, socket) {
  // Tracks whether this socket has emitted its first move in the current room.
  // On the first move we re-broadcast room:positions so peers who received a
  // room:positions snapshot before our position was seeded (e.g. because we
  // joined without stored coordinates) can pick us up without waiting for the
  // snapshot-sync interval.
  let firstMoveBroadcast = false;
  let lastLogAt = 0;
  let lastRedisErrorAt = 0;

  socket.on('move', async (payload) => {
    const now = Date.now();
    if (!socket.roomId) {
      if (now - lastLogAt > 1500) {
        lastLogAt = now;
      }
      return;
    }
    const { x, y, direction, emote, gender, selectedCharacterId } = payload;
    if (typeof x !== 'number' || typeof y !== 'number') {
      if (now - lastLogAt > 1500) {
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
      selectedCharacterId: selectedCharacterId ?? null,
      updatedAt: Date.now(),
    });

    try {
      const redis = getRedis();
      const key = roomPositionsKey(socket.roomId);
      await redis.hset(key, socket.id, data);
      await redis.expire(key, POSITION_TTL);

      if (!firstMoveBroadcast) {
        firstMoveBroadcast = true;
        const allPositions = await redis.hgetall(key);
        io.to(socket.roomId).emit('room:positions', allPositions || {});
      }
    } catch (error) {
      if (now - lastRedisErrorAt > 3000) {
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
      selectedCharacterId: selectedCharacterId ?? null,
    });
  });
}
