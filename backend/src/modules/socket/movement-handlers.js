export function registerMovementHandlers(io, socket) {
  socket.on('move', async (payload) => {
    if (!socket.roomId) return;
    const { x, y, direction, emote, character } = payload;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    const resolvedCharacter = {
      palette: character?.palette || socket.character?.palette || 'default',
      gender: character?.gender || socket.character?.gender || 'male',
    };
    socket.character = resolvedCharacter;
    socket.data.userId = socket.user.id;
    socket.data.avatarState = {
      userId: socket.user.id,
      name: socket.user.name,
      x,
      y,
      direction: direction ?? 'down',
      emote: emote ?? null,
      character: resolvedCharacter,
      updatedAt: Date.now(),
    };
    console.log('[socket][move]', {
      socketId: socket.id,
      userId: socket.user.id,
      roomId: socket.roomId,
      x,
      y,
    });
    socket.to(socket.roomId).emit('avatar:move', {
      userId: socket.user.id,
      name: socket.user.name,
      x,
      y,
      direction: direction ?? 'down',
      emote: emote ?? null,
      character: resolvedCharacter,
    });
  });
}
