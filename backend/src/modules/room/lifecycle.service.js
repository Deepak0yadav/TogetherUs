import { v2 as cloudinary } from 'cloudinary';
import { query } from '../../db/client.js';
import {
  getRedis,
  roomPositionsKey,
  activeZoneKey,
  watchStateKey,
  watchTabKey,
  focusStateKey,
  musicStateKey,
  pdfStateKey,
  chatE2EEKeysKey,
  chatHistoryVisibleSinceKey,
  privateRoomLobbyKey,
  lobbyPrivatePairsKey,
} from '../../db/redis.js';
import { clearWhiteboardRoomState } from '../socket/whiteboard-handlers.js';
import { PRIVATE_ROOM_EMPTY_GRACE_MS, PRIVATE_ROOM_EMPTY_GRACE_SECONDS } from './constants.js';

const deleteTimers = new Map();
const ROOM_EXPIRY_SWEEP_INTERVAL_MS = 30_000;

let workerStarted = false;
let sweepIntervalHandle = null;
let ioRef = null;
let cloudinaryConfigured = false;

function normalizeRoomId(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function ensureCloudinaryConfigured() {
  if (cloudinaryConfigured) return;
  if (!isCloudinaryConfigured()) return;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  cloudinaryConfigured = true;
}

function clearDeleteTimer(roomId) {
  const key = normalizeRoomId(roomId);
  if (!key) return;
  const entry = deleteTimers.get(key);
  if (!entry) return;
  clearTimeout(entry.timeout);
  deleteTimers.delete(key);
}

function scheduleDeleteTimer(roomId, runAtMs) {
  const key = normalizeRoomId(roomId);
  if (!key) return;

  clearDeleteTimer(key);

  const delayMs = Math.max(0, Math.floor(runAtMs - Date.now()));
  const timeout = setTimeout(() => {
    deleteTimers.delete(key);
    expireRoomIfEligible(key, 'timer').catch(() => {});
  }, delayMs);

  if (typeof timeout.unref === 'function') {
    timeout.unref();
  }

  deleteTimers.set(key, {
    timeout,
    runAtMs,
  });
}

function computeRoomExpiryMs(emptySince) {
  const ts = emptySince ? Date.parse(emptySince) : Number.NaN;
  if (!Number.isFinite(ts)) return null;
  return ts + PRIVATE_ROOM_EMPTY_GRACE_MS;
}

async function roomHasActiveSockets(roomId) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId || !ioRef) return false;
  try {
    const sockets = await ioRef.in(normalizedRoomId).fetchSockets();
    return sockets.length > 0;
  } catch {
    return false;
  }
}

function mapAttachmentKindToCloudinaryResourceType(kind) {
  const normalized = typeof kind === 'string' ? kind.trim().toLowerCase() : '';
  if (normalized === 'image') return 'image';
  if (normalized === 'video' || normalized === 'audio') return 'video';
  return 'raw';
}

function extractCloudinaryPublicId(urlValue) {
  if (typeof urlValue !== 'string' || !urlValue.trim()) return null;

  try {
    const url = new URL(urlValue);
    const uploadToken = '/upload/';
    const uploadIndex = url.pathname.indexOf(uploadToken);
    if (uploadIndex < 0) return null;

    const tail = url.pathname.slice(uploadIndex + uploadToken.length);
    const rawParts = tail.split('/').filter(Boolean);
    if (rawParts.length === 0) return null;

    const versionIndex = rawParts.findIndex((part) => /^v\d+$/.test(part));
    const publicIdParts = versionIndex >= 0 ? rawParts.slice(versionIndex + 1) : rawParts;
    if (publicIdParts.length === 0) return null;

    const joined = publicIdParts.join('/');
    return joined.replace(/\.[^./]+$/, '');
  } catch {
    return null;
  }
}

async function cleanupRoomChatMedia(roomId) {
  if (!isCloudinaryConfigured()) return;

  ensureCloudinaryConfigured();

  const [messageAttachmentResult, trackedUploadResult] = await Promise.all([
    query(
      `
        SELECT attachment_url, attachment_kind
        FROM chat_messages
        WHERE room_id = $1
          AND attachment_storage = 'cloudinary'
          AND attachment_url IS NOT NULL
      `,
      [roomId]
    ),
    query(
      `
        SELECT public_id, resource_type
        FROM chat_media_uploads
        WHERE room_id = $1
      `,
      [roomId]
    ),
  ]);

  const uniqueDeletes = new Map();

  for (const row of trackedUploadResult.rows) {
    const publicId = typeof row.public_id === 'string' ? row.public_id.trim() : '';
    const resourceType = typeof row.resource_type === 'string'
      ? row.resource_type.trim().toLowerCase()
      : 'image';
    if (!publicId) continue;
    uniqueDeletes.set(`${resourceType}:${publicId}`, { publicId, resourceType });
  }

  for (const row of messageAttachmentResult.rows) {
    const publicId = extractCloudinaryPublicId(row.attachment_url);
    if (!publicId) continue;
    const resourceType = mapAttachmentKindToCloudinaryResourceType(row.attachment_kind);
    uniqueDeletes.set(`${resourceType}:${publicId}`, { publicId, resourceType });
  }

  if (uniqueDeletes.size === 0) return;

  await Promise.allSettled(
    [...uniqueDeletes.values()].map((item) =>
      cloudinary.uploader.destroy(item.publicId, {
        resource_type: item.resourceType,
        invalidate: true,
      })
    )
  );
}

async function cleanupRoomRedisState(roomId) {
  const redis = getRedis();
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return;

  // Remove the room from the originating lobby's private-pairs set so the
  // lobby pair-count stays accurate when rooms are expired by the sweep/timer
  // (i.e. the normal `leaveCurrentRoom` path was never called, e.g. after a
  // server restart or abrupt dual-disconnect).
  try {
    const pairLobbyId = await redis.get(privateRoomLobbyKey(normalizedRoomId));
    if (pairLobbyId) {
      const removed = await redis.srem(lobbyPrivatePairsKey(pairLobbyId), normalizedRoomId);
      if (removed > 0 && ioRef) {
        const pairsCount = await redis.scard(lobbyPrivatePairsKey(pairLobbyId));
        ioRef.to(`lobby:${pairLobbyId}`).emit('lobby:pairs_count', { count: pairsCount });
      }
    }
  } catch (_) { /* lobby cleanup is best-effort */ }

  await redis.del(
    privateRoomLobbyKey(normalizedRoomId),
    roomPositionsKey(normalizedRoomId),
    activeZoneKey(normalizedRoomId),
    watchStateKey(normalizedRoomId),
    watchTabKey(normalizedRoomId),
    focusStateKey(normalizedRoomId),
    musicStateKey(normalizedRoomId),
    pdfStateKey(normalizedRoomId),
    chatE2EEKeysKey(normalizedRoomId),
    chatHistoryVisibleSinceKey(normalizedRoomId),
    `room:${normalizedRoomId}:watch:auto-next-lock`,
    `room:${normalizedRoomId}:music:auto-next-lock`
  );
}

async function cleanupRoomArtifacts(roomId) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return;

  await Promise.allSettled([
    cleanupRoomChatMedia(normalizedRoomId),
    cleanupRoomRedisState(normalizedRoomId),
  ]);
  clearWhiteboardRoomState(normalizedRoomId);
}

async function deleteRoomById(roomId, reason = 'expired') {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return { deleted: false, reason: 'invalid_room' };

  await cleanupRoomArtifacts(normalizedRoomId);
  const { rows } = await query('DELETE FROM rooms WHERE id = $1 RETURNING id', [normalizedRoomId]);
  const deleted = rows.length > 0;
  if (deleted) {
    clearDeleteTimer(normalizedRoomId);
    ioRef?.to(normalizedRoomId).emit('room:expired', { roomId: normalizedRoomId, reason });
  }

  return { deleted, reason: deleted ? reason : 'missing_room' };
}

export async function deleteRoomImmediately(roomId, reason = 'manual') {
  return deleteRoomById(roomId, reason);
}

export async function markRoomOccupied(roomId) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return;
  clearDeleteTimer(normalizedRoomId);

  await query('UPDATE rooms SET empty_since = NULL, updated_at = NOW() WHERE id = $1', [normalizedRoomId]);
}

export async function markRoomEmptyIfVacant(roomId) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return;

  if (await roomHasActiveSockets(normalizedRoomId)) {
    await markRoomOccupied(normalizedRoomId);
    return;
  }

  const { rows } = await query(
    `
      UPDATE rooms
      SET empty_since = COALESCE(empty_since, NOW()), updated_at = NOW()
      WHERE id = $1
      RETURNING empty_since
    `,
    [normalizedRoomId]
  );

  const emptySince = rows[0]?.empty_since;
  const expiryMs = computeRoomExpiryMs(emptySince);
  if (!expiryMs) return;
  scheduleDeleteTimer(normalizedRoomId, expiryMs);
}

export async function expireRoomIfEligible(roomId, reason = 'expired') {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return { deleted: false, reason: 'invalid_room' };

  const { rows } = await query(
    'SELECT id, empty_since FROM rooms WHERE id = $1',
    [normalizedRoomId]
  );
  const room = rows[0];
  if (!room) {
    clearDeleteTimer(normalizedRoomId);
    return { deleted: false, reason: 'missing_room' };
  }

  if (!room.empty_since) {
    clearDeleteTimer(normalizedRoomId);
    return { deleted: false, reason: 'room_not_empty' };
  }

  if (await roomHasActiveSockets(normalizedRoomId)) {
    await markRoomOccupied(normalizedRoomId);
    return { deleted: false, reason: 'room_rejoined' };
  }

  const expiryMs = computeRoomExpiryMs(room.empty_since);
  if (!expiryMs) {
    clearDeleteTimer(normalizedRoomId);
    return { deleted: false, reason: 'invalid_empty_since' };
  }

  if (Date.now() < expiryMs) {
    scheduleDeleteTimer(normalizedRoomId, expiryMs);
    return { deleted: false, reason: 'grace_period_active' };
  }

  return deleteRoomById(normalizedRoomId, reason);
}

async function schedulePendingRooms() {
  const { rows } = await query(
    'SELECT id, empty_since FROM rooms WHERE empty_since IS NOT NULL'
  );

  for (const room of rows) {
    const expiryMs = computeRoomExpiryMs(room.empty_since);
    if (!expiryMs) continue;
    scheduleDeleteTimer(room.id, expiryMs);
  }
}

async function initializeEmptySinceForVacantRooms() {
  const { rows } = await query(
    'SELECT id FROM rooms WHERE empty_since IS NULL'
  );

  for (const row of rows) {
    const roomId = normalizeRoomId(row.id);
    if (!roomId) continue;
    if (await roomHasActiveSockets(roomId)) continue;

    await query(
      `
        UPDATE rooms
        SET empty_since = NOW(), updated_at = NOW()
        WHERE id = $1
          AND empty_since IS NULL
      `,
      [roomId]
    );
  }
}

async function sweepExpiredRooms() {
  const { rows } = await query(
    `
      SELECT id
      FROM rooms
      WHERE empty_since IS NOT NULL
        AND empty_since <= NOW() - make_interval(secs => $1::double precision)
    `,
    [PRIVATE_ROOM_EMPTY_GRACE_SECONDS]
  );

  for (const row of rows) {
    await expireRoomIfEligible(row.id, 'sweep');
  }
}

export async function startRoomLifecycleWorker(io) {
  ioRef = io || ioRef;
  if (workerStarted) return;

  workerStarted = true;
  await initializeEmptySinceForVacantRooms();
  await schedulePendingRooms();
  await sweepExpiredRooms();

  sweepIntervalHandle = setInterval(() => {
    sweepExpiredRooms().catch(() => {});
  }, ROOM_EXPIRY_SWEEP_INTERVAL_MS);

  if (typeof sweepIntervalHandle.unref === 'function') {
    sweepIntervalHandle.unref();
  }
}
