export function registerWebRTCHandlers(io, socket) {
  const roomSize = () => {
    if (!socket.roomId) return 0;
    return io?.sockets?.adapter?.rooms?.get(socket.roomId)?.size || 0;
  };

  socket.on('webrtc:offer', ({ offer }) => {
    if (!socket.roomId) {
      console.warn('[mic-debug][relay] offer dropped: no roomId', {
        from: socket.user?.id,
        socketId: socket.id,
        connected: socket.connected,
      });
      return;
    }
    console.log('[mic-debug][relay] offer', {
      from: socket.user?.id,
      roomId: socket.roomId,
      socketId: socket.id,
      hasSdp: Boolean(offer?.sdp),
      roomSize: roomSize(),
    });
    socket.to(socket.roomId).emit('webrtc:offer', {
      offer,
      from: socket.user.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('webrtc:answer', ({ answer }) => {
    if (!socket.roomId) {
      console.warn('[mic-debug][relay] answer dropped: no roomId', {
        from: socket.user?.id,
        socketId: socket.id,
        connected: socket.connected,
      });
      return;
    }
    console.log('[mic-debug][relay] answer', {
      from: socket.user?.id,
      roomId: socket.roomId,
      socketId: socket.id,
      hasSdp: Boolean(answer?.sdp),
      roomSize: roomSize(),
    });
    socket.to(socket.roomId).emit('webrtc:answer', {
      answer,
      from: socket.user.id,
    });
  });

  socket.on('webrtc:ice-candidate', ({ candidate }) => {
    if (!socket.roomId) {
      console.warn('[mic-debug][relay] ice-candidate dropped: no roomId', {
        from: socket.user?.id,
        socketId: socket.id,
        connected: socket.connected,
      });
      return;
    }
    console.log('[mic-debug][relay] ice-candidate', {
      from: socket.user?.id,
      roomId: socket.roomId,
      socketId: socket.id,
      hasCandidate: Boolean(candidate?.candidate),
      roomSize: roomSize(),
    });
    socket.to(socket.roomId).emit('webrtc:ice-candidate', {
      candidate,
      from: socket.user.id,
    });
  });

  socket.on('webrtc:hangup', () => {
    if (!socket.roomId) {
      console.warn('[mic-debug][relay] hangup dropped: no roomId', {
        from: socket.user?.id,
        socketId: socket.id,
        connected: socket.connected,
      });
      return;
    }
    console.log('[mic-debug][relay] hangup', {
      from: socket.user?.id,
      roomId: socket.roomId,
      socketId: socket.id,
      roomSize: roomSize(),
    });
    socket.to(socket.roomId).emit('webrtc:hangup', { from: socket.user.id });
  });

  // ── Media state broadcast (mic/cam toggle → partner UI update) ──
  socket.on('media:state', (data) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('media:state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:media-state', (data) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('pip:media-state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  // ── PiP video call handlers (separate namespace from garden call) ──
  socket.on('pip:offer', ({ offer }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('pip:offer', {
      offer,
      from: socket.user.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('pip:answer', ({ answer }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('pip:answer', {
      answer,
      from: socket.user.id,
    });
  });

  socket.on('pip:ice', ({ candidate }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('pip:ice', {
      candidate,
      from: socket.user.id,
    });
  });

  socket.on('pip:hangup', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('pip:hangup', { from: socket.user.id });
  });
}
