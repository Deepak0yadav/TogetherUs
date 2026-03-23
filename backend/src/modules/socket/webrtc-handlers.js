export function registerWebRTCHandlers(io, socket) {
  // Prefer socket.roomId (set after room:join), fall back to client-provided
  // roomId. This covers the race where WebRTC events arrive before room:join
  // completes on the backend (same pattern as arcade-handlers).
  const resolveRoom = (clientRoomId) =>
    socket.roomId || (typeof clientRoomId === 'string' ? clientRoomId : null);

  socket.on('webrtc:offer', ({ offer, roomId: clientRoomId }) => {
    const roomId = resolveRoom(clientRoomId);
    if (!roomId) {
      console.warn('[webrtc][relay] offer dropped: no roomId', {
        from: socket.user?.id,
        socketId: socket.id,
      });
      return;
    }
    socket.to(roomId).emit('webrtc:offer', {
      offer,
      from: socket.user.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('webrtc:answer', ({ answer, roomId: clientRoomId }) => {
    const roomId = resolveRoom(clientRoomId);
    if (!roomId) {
      console.warn('[webrtc][relay] answer dropped: no roomId', {
        from: socket.user?.id,
        socketId: socket.id,
      });
      return;
    }
    socket.to(roomId).emit('webrtc:answer', {
      answer,
      from: socket.user.id,
    });
  });

  socket.on('webrtc:ice-candidate', ({ candidate, roomId: clientRoomId }) => {
    const roomId = resolveRoom(clientRoomId);
    if (!roomId) return;
    socket.to(roomId).emit('webrtc:ice-candidate', {
      candidate,
      from: socket.user.id,
    });
  });

  socket.on('webrtc:hangup', (payload) => {
    const roomId = resolveRoom(payload?.roomId);
    if (!roomId) return;
    socket.to(roomId).emit('webrtc:hangup', { from: socket.user.id });
  });

  // ── Media state broadcast (mic/cam toggle → partner UI update) ──
  socket.on('media:state', (data) => {
    const roomId = resolveRoom(data?.roomId);
    if (!roomId) return;
    socket.to(roomId).emit('media:state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:media-state', (data) => {
    const roomId = resolveRoom(data?.roomId);
    if (!roomId) return;
    socket.to(roomId).emit('pip:media-state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  // ── PiP video call handlers (separate namespace from garden call) ──
  socket.on('pip:offer', ({ offer, roomId: clientRoomId }) => {
    const roomId = resolveRoom(clientRoomId);
    if (!roomId) return;
    socket.to(roomId).emit('pip:offer', {
      offer,
      from: socket.user.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('pip:answer', ({ answer, roomId: clientRoomId }) => {
    const roomId = resolveRoom(clientRoomId);
    if (!roomId) return;
    socket.to(roomId).emit('pip:answer', {
      answer,
      from: socket.user.id,
    });
  });

  socket.on('pip:ice', ({ candidate, roomId: clientRoomId }) => {
    const roomId = resolveRoom(clientRoomId);
    if (!roomId) return;
    socket.to(roomId).emit('pip:ice', {
      candidate,
      from: socket.user.id,
    });
  });

  socket.on('pip:hangup', (payload) => {
    const roomId = resolveRoom(payload?.roomId);
    if (!roomId) return;
    socket.to(roomId).emit('pip:hangup', { from: socket.user.id });
  });
}
