import { getRoomIdForUser } from '../room/service.js';
import { getRedis, pdfStateKey } from '../../db/redis.js';

const sharedPdfStateByRoom = new Map();

const PDF_STATE_TTL_SECONDS = 60 * 60 * 24; // 24h

function buildEmptyPdfState() {
  return {
    open: false,
    url: '',
    page: 1,
    revision: 0,
    updatedAt: Date.now(),
    updatedBy: null,
  };
}

function normalizeBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'true' || v === '1' || v === 'yes') return true;
    if (v === 'false' || v === '0' || v === 'no') return false;
  }
  return false;
}

function normalizeRevision(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.floor(parsed));
}

function normalizeUpdatedAt(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return Date.now();
  return Math.max(0, Math.floor(parsed));
}

function normalizeUserId(value) {
  if (value === null || value === undefined) return null;
  const v = String(value).trim();
  return v ? v : null;
}

function sanitizePdfState(raw) {
  const base = buildEmptyPdfState();
  if (!raw || typeof raw !== 'object') return base;

  const url = normalizePdfUrl(raw.url);
  const open = normalizeBool(raw.open);
  const page = normalizePage(raw.page);
  const revision = normalizeRevision(raw.revision);
  const updatedAt = normalizeUpdatedAt(raw.updatedAt);
  const updatedBy = normalizeUserId(raw.updatedBy);

  return {
    open,
    url,
    page,
    revision,
    updatedAt,
    updatedBy,
  };
}

async function readPdfState(roomId) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return buildEmptyPdfState();

  try {
    const redis = getRedis();
    const raw = await redis.get(pdfStateKey(normalizedRoomId));
    if (raw) {
      const parsed = JSON.parse(raw);
      const state = sanitizePdfState(parsed);
      sharedPdfStateByRoom.set(normalizedRoomId, state);
      return state;
    }
  } catch {
    // Ignore Redis failures; fall back to in-memory.
  }

  const cached = sharedPdfStateByRoom.get(normalizedRoomId);
  if (cached) return sanitizePdfState(cached);
  return buildEmptyPdfState();
}

async function writePdfState(roomId, nextState) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return;

  const sanitized = sanitizePdfState(nextState);
  sharedPdfStateByRoom.set(normalizedRoomId, sanitized);

  try {
    const redis = getRedis();
    await redis.set(
      pdfStateKey(normalizedRoomId),
      JSON.stringify(sanitized),
      'EX',
      PDF_STATE_TTL_SECONDS,
    );
  } catch {
    // Best-effort persistence. In-memory state still works for single instance.
  }
}

export async function getSharedPdfState(roomId) {
  return await readPdfState(roomId);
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
      await getRoomIdForUser(socket.user.id, requestedRoomId),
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

async function updatePdfState(io, socket, roomId, partial) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return;

  const previous = await readPdfState(normalizedRoomId);
  const nextRevision = (previous.revision || 0) + 1;
  const now = Date.now();
  const next = sanitizePdfState({
    ...previous,
    ...partial,
    revision: nextRevision,
    updatedAt: now,
    updatedBy: normalizeUserId(socket?.user?.id || socket?.data?.userId || null),
  });

  await writePdfState(normalizedRoomId, next);

  io.to(normalizedRoomId).emit('pdf:state', {
    roomId: normalizedRoomId,
    state: next,
  });

  // Legacy events (still used by older clients).
  if (next.url) {
    io.to(normalizedRoomId).emit('pdf-uploaded', { roomId: normalizedRoomId, url: next.url });
    io.to(normalizedRoomId).emit('pdf-change', { roomId: normalizedRoomId, page: next.page || 1 });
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

    updatePdfState(_io, socket, roomId, {
      open: true,
      url,
      page: 1,
    }).catch(() => {});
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

    updatePdfState(_io, socket, roomId, {
      open: true,
      page,
    }).catch(() => {});
  });

  socket.on('pdf:open', (payload = {}) => {
    if (!socket.roomId) return;
    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    if (!roomId || roomId !== socketRoomId) return;
    updatePdfState(_io, socket, roomId, { open: true }).catch(() => {});
  });

  socket.on('pdf:close', (payload = {}) => {
    if (!socket.roomId) return;
    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    if (!roomId || roomId !== socketRoomId) return;
    updatePdfState(_io, socket, roomId, { open: false }).catch(() => {});
  });

  socket.on('pdf:page', (payload = {}) => {
    if (!socket.roomId) return;
    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    const page = normalizePage(payload.page);
    if (!roomId || roomId !== socketRoomId) return;
    updatePdfState(_io, socket, roomId, { open: true, page }).catch(() => {});
  });

  socket.on('pdf:set', (payload = {}) => {
    if (!socket.roomId) return;
    const roomId = normalizeRoomId(payload.roomId);
    const socketRoomId = normalizeRoomId(socket.roomId);
    const url = normalizePdfUrl(payload.url);
    const page = normalizePage(payload.page || 1);
    if (!roomId || roomId !== socketRoomId || !url) return;
    updatePdfState(_io, socket, roomId, { open: true, url, page }).catch(() => {});
  });
}
