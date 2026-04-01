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
      return '';
    }

    if (authorizedRoomId !== requestedRoomId) {
      return '';
    }

    return authorizedRoomId;
  } catch (error) {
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
      return;
    }

    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    const url = normalizePdfUrl(payload.url);
    if (!roomId || roomId !== socketRoomId || !url) {
      return;
    }

    const nextState = {
      url,
      page: 1,
      updatedAt: Date.now(),
    };
    sharedPdfStateByRoom.set(roomId, nextState);

    _io.to(roomId).emit('pdf-uploaded', { roomId, url });
    _io.to(roomId).emit('pdf-change', { roomId, page: 1 });
  });

  socket.on('pdf-change', (payload = {}) => {
    if (!socket.roomId) {
      return;
    }

    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    const page = normalizePage(payload.page);
    if (!roomId || roomId !== socketRoomId) {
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

    socket.to(roomId).emit('pdf-change', { roomId, page });
  });
}
