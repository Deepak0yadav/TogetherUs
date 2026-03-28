import { getRoomIdForUser } from '../room/service.js';

function normalizeRoomId(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function registerWebRTCHandlers(io, socket) {
  const resolveAuthorizedRoom = async (clientRoomId) => {
    const joinedRoomId = normalizeRoomId(socket.roomId);
    if (joinedRoomId) return joinedRoomId;

    const requestedRoomId = normalizeRoomId(clientRoomId);
    if (!requestedRoomId || !socket.user?.id) return null;

    try {
      const authorizedRoomId = normalizeRoomId(
        await getRoomIdForUser(socket.user.id),
      );

      if (!authorizedRoomId) {
        console.warn('[webrtc][relay] dropped event: user has no authorized room', {
          socketId: socket.id,
          userId: socket.user?.id,
          requestedRoomId,
        });
        return null;
      }

      if (authorizedRoomId !== requestedRoomId) {
        console.warn('[webrtc][relay] dropped event: unauthorized roomId', {
          socketId: socket.id,
          userId: socket.user?.id,
          requestedRoomId,
          authorizedRoomId,
        });
        return null;
      }

      return authorizedRoomId;
    } catch (error) {
      console.error('[webrtc][relay] failed to resolve authorized room', {
        socketId: socket.id,
        userId: socket.user?.id,
        requestedRoomId,
        message: error?.message || error,
      });
      return null;
    }
  };

  socket.on('webrtc:offer', async (payload = {}) => {
    const { offer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !offer) return;

    socket.to(roomId).emit('webrtc:offer', {
      offer,
      from: socket.user?.id || socket.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('webrtc:answer', async (payload = {}) => {
    const { answer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !answer) return;

    socket.to(roomId).emit('webrtc:answer', {
      answer,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('webrtc:ice-candidate', async (payload = {}) => {
    const { candidate, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !candidate) return;

    socket.to(roomId).emit('webrtc:ice-candidate', {
      candidate,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('webrtc:hangup', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(payload?.roomId);
    if (!roomId) return;

    socket.to(roomId).emit('webrtc:hangup', {
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('media:state', async (data = {}) => {
    const roomId = await resolveAuthorizedRoom(data?.roomId);
    if (!roomId) return;

    socket.to(roomId).emit('media:state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:media-state', async (data = {}) => {
    const roomId = await resolveAuthorizedRoom(data?.roomId);
    if (!roomId) return;

    socket.to(roomId).emit('pip:media-state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:offer', async (payload = {}) => {
    const { offer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !offer) return;

    socket.to(roomId).emit('pip:offer', {
      offer,
      from: socket.user?.id || socket.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('pip:answer', async (payload = {}) => {
    const { answer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !answer) return;

    socket.to(roomId).emit('pip:answer', {
      answer,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:ice', async (payload = {}) => {
    const { candidate, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !candidate) return;

    socket.to(roomId).emit('pip:ice', {
      candidate,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:hangup', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(payload?.roomId);
    if (!roomId) return;

    socket.to(roomId).emit('pip:hangup', {
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:camera-request', async (payload = {}) => {
    const { requestId, requesterName, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !requestId) return;

    socket.to(roomId).emit('pip:camera-request', {
      requestId,
      requesterName,
      from: socket.user?.id || socket.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('pip:camera-request-response', async (payload = {}) => {
    const {
      requestId,
      accepted,
      responderName,
      roomId: clientRoomId,
    } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !requestId) return;

    socket.to(roomId).emit('pip:camera-request-response', {
      requestId,
      accepted: Boolean(accepted),
      responderName,
      from: socket.user?.id || socket.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('garden:media-state', async (data = {}) => {
    const roomId = await resolveAuthorizedRoom(data?.roomId);
    if (!roomId) return;

    socket.to(roomId).emit('garden:media-state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('garden:offer', async (payload = {}) => {
    const { offer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !offer) return;

    socket.to(roomId).emit('garden:offer', {
      offer,
      from: socket.user?.id || socket.id,
      fromSocketId: socket.id,
    });
  });

  socket.on('garden:answer', async (payload = {}) => {
    const { answer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !answer) return;

    socket.to(roomId).emit('garden:answer', {
      answer,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('garden:ice', async (payload = {}) => {
    const { candidate, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    if (!roomId || !candidate) return;

    socket.to(roomId).emit('garden:ice', {
      candidate,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('garden:hangup', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(payload?.roomId);
    if (!roomId) return;

    socket.to(roomId).emit('garden:hangup', {
      from: socket.user?.id || socket.id,
    });
  });
}
