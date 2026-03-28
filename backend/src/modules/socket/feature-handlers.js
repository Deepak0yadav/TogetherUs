import { getRoomIdForUser } from '../room/service.js';

const sharedPdfStateByRoom = new Map();

export function getSharedPdfState(roomId) {
  return sharedPdfStateByRoom.get(roomId) || null;
}

function normalizeRoomId(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function normalizePdfUrl(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizePage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.floor(parsed));
}

async function resolveAuthorizedRoom(socket, clientRoomId) {
  const joinedRoomId = normalizeRoomId(socket.roomId);
  if (joinedRoomId) return joinedRoomId;

  const requestedRoomId = normalizeRoomId(clientRoomId);
  if (!requestedRoomId || !socket.user?.id) return '';

  try {
    const authorizedRoomId = normalizeRoomId(
      await getRoomIdForUser(socket.user.id),
    );

    if (!authorizedRoomId) {
      console.warn('[feature-sync] dropped event: user has no authorized room', {
        socketId: socket.id,
        userId: socket.user?.id,
        requestedRoomId,
      });
      return '';
    }

    if (authorizedRoomId !== requestedRoomId) {
      console.warn('[feature-sync] dropped event: unauthorized roomId', {
        socketId: socket.id,
        userId: socket.user?.id,
        requestedRoomId,
        authorizedRoomId,
      });
      return '';
    }

    return authorizedRoomId;
  } catch (error) {
    console.error('[feature-sync] failed to resolve authorized room', {
      socketId: socket.id,
      userId: socket.user?.id,
      requestedRoomId,
      message: error?.message || error,
    });
    return '';
  }
}

// Relay feature open/close events between room partners
export function registerFeatureHandlers(_io, socket) {
  socket.on('feature:open', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(socket, payload?.roomId);
    if (!roomId) return;
    socket.to(roomId).emit('feature:open', payload);
  });

  socket.on('feature:close', async (payload = {}) => {
    const roomId = await resolveAuthorizedRoom(socket, payload?.roomId);
    if (!roomId) return;
    socket.to(roomId).emit('feature:close', payload);
  });

  socket.on('pdf-uploaded', (payload = {}) => {
    if (!socket.roomId) {
      console.warn('[pdf-debug][socket] pdf-uploaded ignored: socket has no room', { socketId: socket.id });
      return;
    }

    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    const url = normalizePdfUrl(payload.url);
    if (!roomId || roomId !== socketRoomId || !url) {
      console.warn('[pdf-debug][socket] pdf-uploaded rejected', {
        socketId: socket.id,
        payloadRoomId: payload.roomId,
        normalizedPayloadRoomId: roomId,
        socketRoomId,
        hasUrl: Boolean(url),
      });
      return;
    }

    const nextState = {
      url,
      page: 1,
      updatedAt: Date.now(),
    };
    sharedPdfStateByRoom.set(roomId, nextState);

    const roomSize = _io.sockets.adapter.rooms.get(roomId)?.size || 0;
    console.log('[pdf-debug][socket] pdf-uploaded accepted', {
      socketId: socket.id,
      roomId,
      roomSize,
      url,
    });

    _io.to(roomId).emit('pdf-uploaded', { roomId, url });
    _io.to(roomId).emit('pdf-change', { roomId, page: 1 });
  });

  socket.on('pdf-change', (payload = {}) => {
    if (!socket.roomId) {
      console.warn('[pdf-debug][socket] pdf-change ignored: socket has no room', { socketId: socket.id });
      return;
    }

    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    const page = normalizePage(payload.page);
    if (!roomId || roomId !== socketRoomId) {
      console.warn('[pdf-debug][socket] pdf-change rejected', {
        socketId: socket.id,
        payloadRoomId: payload.roomId,
        normalizedPayloadRoomId: roomId,
        socketRoomId,
        page: payload.page,
      });
      return;
    }

    const existing = sharedPdfStateByRoom.get(roomId);
    if (existing?.url) {
      sharedPdfStateByRoom.set(roomId, {
        ...existing,
        page,
        updatedAt: Date.now(),
      });
    }

    console.log('[pdf-debug][socket] pdf-change broadcast', {
      socketId: socket.id,
      roomId,
      page,
      hadExistingState: Boolean(existing?.url),
    });

    socket.to(roomId).emit('pdf-change', { roomId, page });
  });
}
