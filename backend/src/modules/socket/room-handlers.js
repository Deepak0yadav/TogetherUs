import { getRoomById, getCoupleMembers } from '../room/service.js';

async function getRoomPositions(io, roomId) {
  const sockets = await io.in(roomId).fetchSockets();
  return Object.fromEntries(
    sockets
      .map((s) => [s.data.userId, s.data.avatarState])
      .filter(([userId, avatarState]) => Boolean(userId && avatarState))
  );
}

export function registerRoomHandlers(io, socket) {
  socket.on('room:join', async (roomOrPayload, cb) => {
    try {
      const roomId = typeof roomOrPayload === 'object' && roomOrPayload !== null
        ? roomOrPayload.roomId
        : roomOrPayload;
      socket.character = typeof roomOrPayload === 'object' && roomOrPayload !== null
        ? roomOrPayload.character || socket.character || null
        : socket.character || null;
      const room = await getRoomById(roomId);
      if (!room) return cb?.({ error: 'Room not found' });
      const members = await getCoupleMembers(room.couple_id);
      if (!members.includes(socket.user.id)) return cb?.({ error: 'Not a member of this couple' });
      await socket.join(roomId);
      socket.roomId = roomId;
      socket.data.userId = socket.user.id;
      if (!socket.data.avatarState) {
        socket.data.avatarState = {
          userId: socket.user.id,
          name: socket.user.name,
          direction: 'down',
          emote: null,
          character: {
            palette: socket.character?.palette || 'default',
            gender: socket.character?.gender || 'male',
          },
          updatedAt: Date.now(),
        };
      }
      const positions = await getRoomPositions(io, roomId);
      const roomSockets = await io.in(roomId).fetchSockets();
      console.log('[socket][room:join]', {
        socketId: socket.id,
        userId: socket.user.id,
        roomId,
        memberCount: members.length,
        positionUserIds: Object.keys(positions || {}),
        joinedSocketIds: roomSockets.map((s) => s.id),
        joinedUserIds: roomSockets.map((s) => s.user?.id),
      });
      io.to(roomId).emit('room:positions', positions || {});
      cb?.({ ok: true, positions: positions || {} });
    } catch (e) {
      console.error('[socket][room:join][error]', {
        socketId: socket.id,
        userId: socket.user?.id,
        error: e.message,
      });
      cb?.({ error: e.message });
    }
  });

  socket.on('room:sync', async (cb) => {
    try {
      if (!socket.roomId) return cb?.({ ok: false, positions: {} });
      const positions = await getRoomPositions(io, socket.roomId);
      cb?.({ ok: true, positions: positions || {} });
    } catch (e) {
      cb?.({ ok: false, positions: {}, error: e.message });
    }
  });

  socket.on('disconnect', async () => {
    if (socket.roomId) {
      const positions = await getRoomPositions(io, socket.roomId);
      console.log('[socket][disconnect]', {
        socketId: socket.id,
        userId: socket.user.id,
        roomId: socket.roomId,
        remainingUserIds: Object.keys(positions || {}),
      });
      io.to(socket.roomId).emit('room:positions', positions || {});
      socket.to(socket.roomId).emit('avatar:left', { userId: socket.user.id });
    }
  });
}
