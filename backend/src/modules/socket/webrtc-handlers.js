import { getRoomIdForUser } from '../room/service.js';

function normalizeRoomId(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function describeCandidate(candidateLike) {
  const raw = String(candidateLike?.candidate || candidateLike || '').trim();
  const parts = raw.split(' ');
  return {
    protocol: parts[2] || null,
    address: parts[4] || null,
    port: parts[5] || null,
    type: parts[7] || null,
  };
}

function logSignal(socket, eventName, roomId, extra = {}) {
  console.info(`[webrtc] ${eventName}`, {
    roomId,
    socketId: socket.id,
    userId: socket.user?.id || null,
    joinedRoomId: socket.roomId || null,
    ...extra,
  });
}

export function registerWebRTCHandlers(io, socket) {
  const resolveAuthorizedRoom = async (clientRoomId) => {
    const joinedRoomId = normalizeRoomId(socket.roomId);
    if (joinedRoomId) return joinedRoomId;

    const requestedRoomId = normalizeRoomId(clientRoomId);
    if (!requestedRoomId || !socket.user?.id) return null;

    try {
      const authorizedRoomId = normalizeRoomId(
        await getRoomIdForUser(socket.user.id, requestedRoomId),
      );

      if (!authorizedRoomId) {
        return null;
      }

      if (authorizedRoomId !== requestedRoomId) {
        return null;
      }

      return authorizedRoomId;
    } catch (error) {
      return null;
    }
  };

  socket.on('webrtc:offer', async (payload = {}) => {
    const { offer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    logSignal(socket, 'webrtc:offer', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && offer),
      type: offer?.type || null,
    });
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
    logSignal(socket, 'webrtc:answer', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && answer),
      type: answer?.type || null,
    });
    if (!roomId || !answer) return;

    socket.to(roomId).emit('webrtc:answer', {
      answer,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('webrtc:ice-candidate', async (payload = {}) => {
    const { candidate, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    logSignal(socket, 'webrtc:ice-candidate', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && candidate),
      candidate: describeCandidate(candidate),
    });
    if (!roomId || !candidate) return;

    socket.to(roomId).emit('webrtc:ice-candidate', {
      candidate,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('webrtc:hangup', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(payload?.roomId);
    logSignal(socket, 'webrtc:hangup', roomId, {
      requestedRoomId: payload?.roomId || null,
      authorized: Boolean(roomId),
    });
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
    logSignal(socket, 'pip:media-state', roomId, {
      requestedRoomId: data?.roomId || null,
      authorized: Boolean(roomId),
      micOn: typeof data?.micOn === 'boolean' ? data.micOn : null,
      camOn: typeof data?.camOn === 'boolean' ? data.camOn : null,
    });
    if (!roomId) return;

    socket.to(roomId).emit('pip:media-state', {
      ...data,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:offer', async (payload = {}) => {
    const { offer, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    logSignal(socket, 'pip:offer', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && offer),
      type: offer?.type || null,
    });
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
    logSignal(socket, 'pip:answer', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && answer),
      type: answer?.type || null,
    });
    if (!roomId || !answer) return;

    socket.to(roomId).emit('pip:answer', {
      answer,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:ice', async (payload = {}) => {
    const { candidate, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    logSignal(socket, 'pip:ice', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && candidate),
      candidate: describeCandidate(candidate),
    });
    if (!roomId || !candidate) return;

    socket.to(roomId).emit('pip:ice', {
      candidate,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:hangup', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(payload?.roomId);
    logSignal(socket, 'pip:hangup', roomId, {
      requestedRoomId: payload?.roomId || null,
      authorized: Boolean(roomId),
    });
    if (!roomId) return;

    socket.to(roomId).emit('pip:hangup', {
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('pip:camera-request', async (payload = {}) => {
    const { requestId, requesterName, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    logSignal(socket, 'pip:camera-request', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && requestId),
      requestId: requestId || null,
      requesterName: requesterName || null,
    });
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
    logSignal(socket, 'pip:camera-request-response', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && requestId),
      requestId: requestId || null,
      accepted: typeof accepted === 'boolean' ? accepted : Boolean(accepted),
      responderName: responderName || null,
    });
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
    logSignal(socket, 'garden:offer', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && offer),
      type: offer?.type || null,
    });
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
    logSignal(socket, 'garden:answer', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && answer),
      type: answer?.type || null,
    });
    if (!roomId || !answer) return;

    socket.to(roomId).emit('garden:answer', {
      answer,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('garden:ice', async (payload = {}) => {
    const { candidate, roomId: clientRoomId } = payload;
    const roomId = await resolveAuthorizedRoom(clientRoomId);
    logSignal(socket, 'garden:ice', roomId, {
      requestedRoomId: clientRoomId || null,
      authorized: Boolean(roomId && candidate),
      candidate: describeCandidate(candidate),
    });
    if (!roomId || !candidate) return;

    socket.to(roomId).emit('garden:ice', {
      candidate,
      from: socket.user?.id || socket.id,
    });
  });

  socket.on('garden:hangup', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(payload?.roomId);
    logSignal(socket, 'garden:hangup', roomId, {
      requestedRoomId: payload?.roomId || null,
      authorized: Boolean(roomId),
    });
    if (!roomId) return;

    socket.to(roomId).emit('garden:hangup', {
      from: socket.user?.id || socket.id,
    });
  });
}
