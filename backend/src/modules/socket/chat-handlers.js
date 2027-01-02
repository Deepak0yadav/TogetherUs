import { v2 as cloudinary } from 'cloudinary';
import { query } from '../../db/client.js';
import { createHash } from 'crypto';
import { getRedis, chatE2EEKeysKey, chatHistoryVisibleSinceKey } from '../../db/redis.js';

const fallbackChatHistory = new Map();
const roomE2EEPublicKeys = new Map(); // fallback when Redis unavailable

export async function fetchE2EEKeysForRoom(roomId, currentUserId) {
  const keys = [];
  const currentId = String(currentUserId);

  const redis = getRedisSafe();
  if (redis) {
    try {
      const key = chatE2EEKeysKey(roomId);
      const raw = await redis.hgetall(key);
      let entries = [];
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        entries = Object.entries(raw);
      } else if (Array.isArray(raw) && raw.length >= 2) {
        for (let i = 0; i < raw.length - 1; i += 2) entries.push([raw[i], raw[i + 1]]);
      }
      for (const [userId, publicKey] of entries) {
        if (userId && publicKey && userId !== currentId) keys.push({ userId, publicKey });
      }
    } catch {
      // fall through to memory
    }
  }
  if (keys.length === 0) {
    const roomKeys = roomE2EEPublicKeys.get(roomId);
    if (roomKeys) {
      for (const [userId, publicKey] of roomKeys.entries()) {
        if (userId !== currentId) keys.push({ userId, publicKey });
      }
    }
  }
  return keys;
}

export async function getChatHistoryVisibleSince(roomId, userId) {
  if (!roomId || !userId) return null;
  try {
    const redis = getRedis();
    const raw = await redis.hget(chatHistoryVisibleSinceKey(roomId), String(userId));
    const ts = Number.parseInt(String(raw || ''), 10);
    return Number.isFinite(ts) && ts > 0 ? ts : null;
  } catch (error) {
    return null;
  }
}

function getRedisSafe() {
  try {
    return getRedis();
  } catch {
    return null;
  }
}
const MAX_FALLBACK_HISTORY = 100;
const MAX_TEXT_LENGTH = 500;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const MAX_ATTACHMENT_NAME_LENGTH = 120;
const MAX_MEDIA_URL_LENGTH = 2048;
const MAX_RECEIPT_IDS = 200;
const MAX_DISPLAY_NAME_LENGTH = 48;
const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_MEDIA_KINDS = new Set(['gif', 'sticker']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function getEmailPrefix(email) {
  const normalized = normalizeEmail(email);
  if (!normalized.includes('@')) return '';
  return normalized.split('@')[0] || '';
}

function normalizeDisplayName(name, email, fallback = 'Anon') {
  const normalizedEmail = normalizeEmail(email);
  const trimmedName = typeof name === 'string' ? name.trim() : '';

  if (trimmedName) {
    if (normalizedEmail && trimmedName.toLowerCase() === normalizedEmail) {
      return (getEmailPrefix(normalizedEmail) || fallback).slice(0, MAX_DISPLAY_NAME_LENGTH);
    }
    return trimmedName.slice(0, MAX_DISPLAY_NAME_LENGTH);
  }

  return (getEmailPrefix(normalizedEmail) || fallback).slice(0, MAX_DISPLAY_NAME_LENGTH);
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function normalizeText(value) {
  return typeof value === 'string' ? value.trim().slice(0, MAX_TEXT_LENGTH) : '';
}

function inferAttachmentKind(mimeType = '') {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'file';
}

function normalizeAttachment(attachment) {
  if (!attachment || typeof attachment !== 'object') return null;

  const name = typeof attachment.name === 'string'
    ? attachment.name.trim().slice(0, MAX_ATTACHMENT_NAME_LENGTH)
    : '';
  const mimeType = typeof attachment.mimeType === 'string' ? attachment.mimeType.trim().toLowerCase() : '';
  const size = Number.isFinite(attachment.size) ? Math.floor(attachment.size) : 0;
  const dataUrl = typeof attachment.dataUrl === 'string' ? attachment.dataUrl.trim() : '';

  const allowedMime =
    ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix)) ||
    ALLOWED_MIME_TYPES.has(mimeType);

  if (!name || !mimeType || !allowedMime || !dataUrl || size <= 0 || size > MAX_ATTACHMENT_BYTES) {
    return null;
  }

  if (!dataUrl.startsWith(`data:${mimeType};base64,`)) {
    return null;
  }

  return {
    name,
    mimeType,
    size,
    dataUrl,
    kind: inferAttachmentKind(mimeType),
  };
}

function normalizeMedia(media) {
  if (!media || typeof media !== 'object') return null;

  const kind = typeof media.kind === 'string' ? media.kind.trim().toLowerCase() : '';
  const url = typeof media.url === 'string' ? media.url.trim().slice(0, MAX_MEDIA_URL_LENGTH) : '';

  if (!ALLOWED_MEDIA_KINDS.has(kind)) return null;
  if (!url || !/^https:\/\//.test(url)) return null;

  return { kind, url };
}

function normalizeEncryptedPayload(encrypted) {
  if (!encrypted || typeof encrypted !== 'object') return null;
  const version = Number.isFinite(encrypted.version) ? encrypted.version : 1;
  const algorithm = typeof encrypted.algorithm === 'string' ? encrypted.algorithm.trim() : 'AES-GCM';
  const iv = typeof encrypted.iv === 'string' ? encrypted.iv.trim() : '';
  const data = typeof encrypted.data === 'string' ? encrypted.data.trim() : '';
  const peerUserId = typeof encrypted.peerUserId === 'string' ? encrypted.peerUserId.trim() : '';
  const senderPublicKey = typeof encrypted.senderPublicKey === 'string'
    ? encrypted.senderPublicKey.trim()
    : '';

  if (!iv || !data || !peerUserId) return null;

  return {
    version,
    algorithm,
    iv,
    data,
    peerUserId,
    senderPublicKey: senderPublicKey || null,
  };
}

function normalizeReceiptMessageIds(value) {
  const raw = Array.isArray(value) ? value : (value ? [value] : []);
  const ids = [];
  const seen = new Set();

  for (const item of raw) {
    const id = typeof item === 'string' ? item.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= MAX_RECEIPT_IDS) break;
  }

  return ids;
}

function normalizeReadBy(value) {
  const entries = Array.isArray(value) ? value : [];
  const seenUsers = new Set();
  const normalized = [];

  for (const entry of entries) {
    const userId = typeof entry?.userId === 'string' ? entry.userId.trim() : '';
    if (!userId || seenUsers.has(userId)) continue;
    seenUsers.add(userId);

    const parsedReadAt = entry?.readAt ? new Date(entry.readAt) : null;
    normalized.push({
      userId,
      readAt:
        parsedReadAt && Number.isFinite(parsedReadAt.getTime())
          ? parsedReadAt.toISOString()
          : new Date().toISOString(),
    });
  }

  return normalized;
}

function toSocketMessage(row) {
  const attachment = row.attachment_kind
    ? {
      kind: row.attachment_kind,
      name: row.attachment_name,
      mimeType: row.attachment_mime_type,
      size: row.attachment_size,
      dataUrl: row.attachment_url || row.attachment_data_url,
      storage: row.attachment_storage || 'inline',
    }
    : null;

  const media = row.media_kind && row.media_url
    ? { kind: row.media_kind, url: row.media_url }
    : null;

  let encrypted = null;
  if (row.is_encrypted && row.encrypted_payload) {
    encrypted = row.encrypted_payload;
  }

  const readBy = normalizeReadBy(row.read_by);

  return {
    id: row.id,
    userId: row.user_id,
    userName: normalizeDisplayName(row.display_name || row.user_name, row.user_email, 'Anon'),
    text: row.is_encrypted ? '' : (row.text || ''),
    attachment,
    media,
    encrypted,
    messageHash: row.is_encrypted ? (row.text || null) : null,
    isEncrypted: Boolean(row.is_encrypted),
    readBy,
    ts: new Date(row.created_at).getTime(),
  };
}

async function uploadImageAttachmentToCloudinary(attachment, roomId, userId) {
  if (!attachment) return attachment;
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return { ...attachment, storage: 'inline' };
  }

  try {
    const resourceType = attachment.kind === 'image'
      ? 'image'
      : attachment.kind === 'video' || attachment.kind === 'audio'
        ? 'video'
        : 'raw';

    const uploadResult = await cloudinary.uploader.upload(attachment.dataUrl, {
      folder: `togetherus/chat/${roomId}`,
      resource_type: resourceType,
      public_id: `msg-${Date.now()}-${String(userId || 'anon')}`,
      overwrite: true,
    });

    try {
      await query(
        `
          INSERT INTO chat_media_uploads (room_id, user_id, public_id, resource_type)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (room_id, public_id, resource_type) DO NOTHING
        `,
        [roomId, userId || null, uploadResult.public_id, resourceType]
      );
    } catch {
      // Best-effort: message persistence still proceeds even if media tracking fails.
    }

    return {
      ...attachment,
      dataUrl: uploadResult.secure_url,
      storage: 'cloudinary',
      cloudinaryPublicId: uploadResult.public_id,
    };
  } catch (error) {
    return { ...attachment, storage: 'inline' };
  }
}

/** Shared: process payload, persist to DB, broadcast. Used by socket and REST. */

export async function processPersistAndBroadcastMessage(io, roomId, userId, userName, payload) {
  const text = normalizeText(payload.text);
  const attachment = normalizeAttachment(payload.attachment);
  const media = normalizeMedia(payload.media);
  const encrypted = normalizeEncryptedPayload(payload.encrypted);
  if (!text && !attachment && !media && !encrypted) {
    return { error: 'Empty payload' };
  }

  const encryptedHash = encrypted
    ? `sha256:${createHash('sha256').update(`${encrypted.iv}:${encrypted.data}`).digest('hex')}`
    : null;

  const finalAttachment = await uploadImageAttachmentToCloudinary(attachment, roomId, userId);

  const msg = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    userName: normalizeDisplayName(userName, null, 'Anon'),
    text: encrypted ? '' : text,
    attachment: encrypted ? null : finalAttachment,
    media: encrypted ? null : media,
    messageHash: encrypted ? encryptedHash : null,
    encrypted,
    ts: Date.now(),
  };

  if (!fallbackChatHistory.has(roomId)) {
    fallbackChatHistory.set(roomId, []);
  }
  const roomFallback = fallbackChatHistory.get(roomId);
  roomFallback.push(msg);
  if (roomFallback.length > MAX_FALLBACK_HISTORY) roomFallback.shift();

  try {
    await persistChatMessage(roomId, msg);
  } catch (error) {
    return { error: 'Failed to save message', msg };
  }

  if (io) io.to(roomId).emit('chat:message', msg);
  return { msg };
}

async function persistChatMessage(roomId, msg) {
  await query(
    `
      INSERT INTO chat_messages (
        id,
        room_id,
        user_id,
        user_name,
        text,
        media_kind,
        media_url,
        attachment_kind,
        attachment_name,
        attachment_mime_type,
        attachment_size,
        attachment_url,
        attachment_data_url,
        attachment_storage,
        is_encrypted,
        encrypted_payload,
        read_by
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17
      )
    `,
    [
      msg.id,
      roomId,
      msg.userId,
      msg.userName,
      msg.encrypted ? (msg.messageHash || null) : (msg.text || null),
      msg.media?.kind || null,
      msg.media?.url || null,
      msg.attachment?.kind || null,
      msg.attachment?.name || null,
      msg.attachment?.mimeType || null,
      msg.attachment?.size || null,
      msg.attachment?.storage === 'cloudinary' ? msg.attachment?.dataUrl || null : null,
      msg.attachment?.storage === 'inline' ? msg.attachment?.dataUrl || null : null,
      msg.attachment?.storage || null,
      Boolean(msg.encrypted),
      msg.encrypted ? JSON.stringify(msg.encrypted) : null,
      JSON.stringify([]),
    ]
  );
}

function emitMessagesRead(io, roomId, userId, messageIds, readAt = Date.now()) {
  if (!io || !roomId || !userId || !Array.isArray(messageIds) || messageIds.length === 0) return;

  const payload = {
    roomId,
    userId: String(userId),
    messageIds,
    readAt,
  };

  io.to(roomId).emit('chat:messages-read', payload);
  io.to(roomId).emit('messages_read', payload);
  io.to(roomId).emit('chat:receipt', {
    type: 'seen',
    roomId,
    userId: String(userId),
    messageIds,
    ts: readAt,
  });
}

export async function markMessagesReadInRoom(roomId, userId, messageIds = []) {
  const normalizedRoomId = typeof roomId === 'string' ? roomId.trim() : '';
  const normalizedUserId = userId != null ? String(userId).trim() : '';
  const ids = normalizeReceiptMessageIds(messageIds);

  if (!normalizedRoomId || !normalizedUserId) {
    return { messageIds: [], readAt: null };
  }

  const params = [normalizedRoomId, normalizedUserId];
  const idFilterSql =
    ids.length > 0
      ? `AND cm.id = ANY($3::text[])`
      : '';

  if (ids.length > 0) {
    params.push(ids);
  }

  const { rows } = await query(
    `
      UPDATE chat_messages AS cm
      SET read_by = (
        SELECT COALESCE(jsonb_agg(entry), '[]'::jsonb) || jsonb_build_array(
          jsonb_build_object('userId', $2::text, 'readAt', to_jsonb(NOW()))
        )
        FROM jsonb_array_elements(COALESCE(cm.read_by, '[]'::jsonb)) AS entry
        WHERE entry->>'userId' <> $2::text
      )
      WHERE cm.room_id = $1
        AND cm.user_id IS DISTINCT FROM $2::uuid
        ${idFilterSql}
        AND NOT EXISTS (
          SELECT 1
          FROM jsonb_array_elements(COALESCE(cm.read_by, '[]'::jsonb)) AS existing_entry
          WHERE existing_entry->>'userId' = $2::text
        )
      RETURNING cm.id, cm.read_by
    `,
    params
  );

  if (!rows.length) {
    return { messageIds: [], readAt: null };
  }

  const updatedIds = rows
    .map((row) => (typeof row.id === 'string' ? row.id : null))
    .filter(Boolean);
  const lastReadEntry = normalizeReadBy(rows[rows.length - 1]?.read_by).find(
    (entry) => entry.userId === normalizedUserId
  );

  return {
    messageIds: updatedIds,
    readAt: lastReadEntry?.readAt ? new Date(lastReadEntry.readAt).getTime() : Date.now(),
  };
}

export async function loadRecentChatHistory(roomId, limit = 50, options = {}) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const sinceTs = Number.parseInt(String(options?.sinceTs || ''), 10);
  const hasSinceTs = Number.isFinite(sinceTs) && sinceTs > 0;
  const { rows } = await query(
    `
      WITH members AS (
        SELECT cm.user_id FROM rooms r JOIN couple_members cm ON cm.couple_id = r.couple_id
        WHERE r.id = $1
        UNION ALL
        SELECT unnest(ARRAY[m.user_low, m.user_high]) FROM rooms r
        JOIN couples c ON c.id = r.couple_id JOIN matches m ON m.id = c.match_id
        WHERE r.id = $1 AND m.ended_at IS NULL
      )
      SELECT
        cm.id,
        cm.room_id,
        cm.user_id,
        cm.user_name,
        CASE WHEN pair.match_id IS NULL THEN u.name ELSE cm.user_name END AS display_name,
        CASE WHEN pair.match_id IS NULL THEN u.email END AS user_email,
        cm.text,
        cm.media_kind,
        cm.media_url,
        cm.attachment_kind,
        cm.attachment_name,
        cm.attachment_mime_type,
        cm.attachment_size,
        cm.attachment_url,
        cm.attachment_data_url,
        cm.attachment_storage,
        cm.is_encrypted,
        cm.encrypted_payload,
        cm.read_by,
        cm.created_at
      FROM chat_messages cm
      JOIN rooms r ON r.id = cm.room_id
      JOIN couples pair ON pair.id = r.couple_id
      LEFT JOIN users u ON u.id = cm.user_id
      WHERE cm.room_id = $1
        AND ($3::bigint IS NULL OR cm.created_at >= to_timestamp($3::bigint / 1000.0))
        AND cm.user_id IN (
            SELECT user_id FROM members
        )
        AND (
            cm.is_encrypted = false 
            OR (
                cm.encrypted_payload IS NOT NULL 
                AND (cm.encrypted_payload::json->>'peerUserId') IN (
                    SELECT user_id::text FROM members
                )
            )
        )
      ORDER BY cm.created_at DESC
      LIMIT $2
    `,
    [roomId, safeLimit, hasSinceTs ? sinceTs : null]
  );

  return rows.reverse().map(toSocketMessage);
}

export function registerChatHandlers(io, socket) {
  // Room chat is available only after the authenticated room join.
  const resolveRoom = clientRoomId =>
    !clientRoomId || clientRoomId === socket.roomId ? socket.roomId : null;

  const relayReceipt = (type, payload = {}) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const roomId = resolveRoom(safePayload.roomId);
    if (!roomId || !socket.user?.id) return;

    const messageIds = normalizeReceiptMessageIds(
      Array.isArray(safePayload.messageIds) ? safePayload.messageIds : safePayload.messageId
    );
    if (messageIds.length === 0) return;

    io.to(roomId).emit('chat:receipt', {
      type,
      roomId,
      userId: String(socket.user.id),
      messageIds,
      ts: Date.now(),
    });
  };

  socket.on('chat:e2ee:key', (payload) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const { publicKey, roomId: clientRoomId } = safePayload;
    const roomId = resolveRoom(clientRoomId);
    if (!roomId || !socket.user?.id) return;
    const normalized = typeof publicKey === 'string' ? publicKey.trim() : '';
    if (!normalized || normalized.length > 4096) return;

    if (!roomE2EEPublicKeys.has(roomId)) {
      roomE2EEPublicKeys.set(roomId, new Map());
    }
    const roomKeys = roomE2EEPublicKeys.get(roomId);
    roomKeys.set(String(socket.user.id), normalized);

    socket.to(roomId).emit('chat:e2ee:key', {
      roomId,
      userId: String(socket.user.id),
      publicKey: normalized,
    });
  });

  socket.on('chat:e2ee:keys', (payload, cb) => {
    if (typeof cb !== 'function') return;
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const { roomId: clientRoomId } = safePayload;
    const roomId = resolveRoom(clientRoomId);
    if (!roomId || !socket.user?.id) {
      cb({ keys: [] });
      return;
    }

    const roomKeys = roomE2EEPublicKeys.get(roomId);
    if (!roomKeys) {
      cb({ keys: [] });
      return;
    }

    const currentUserId = String(socket.user.id);
    const keys = Array.from(roomKeys.entries())
      .filter(([userId]) => userId !== currentUserId)
      .map(([userId, publicKey]) => ({ userId, publicKey }));
    cb({ keys });
  });

  socket.on('chat:message', async (payload = {}, cb) => {
    const roomId = resolveRoom(payload?.roomId);
    if (!roomId) return;

    const text = normalizeText(payload.text);
    const attachment = normalizeAttachment(payload.attachment);
    const media = normalizeMedia(payload.media);
    const encrypted = normalizeEncryptedPayload(payload.encrypted);
    if (!text && !attachment && !media && !encrypted) return;

    const encryptedHash = encrypted
      ? `sha256:${createHash('sha256').update(`${encrypted.iv}:${encrypted.data}`).digest('hex')}`
      : null;

    const finalAttachment = await uploadImageAttachmentToCloudinary(attachment, roomId, socket.user.id);

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: socket.user.id,
      userName: normalizeDisplayName(socket.user?.name, socket.user?.email, 'Anon'),
      text: encrypted ? '' : text,
      attachment: encrypted ? null : finalAttachment,
      media: encrypted ? null : media,
      messageHash: encrypted ? encryptedHash : null,
      encrypted,
      ts: Date.now(),
    };

    if (!fallbackChatHistory.has(roomId)) {
      fallbackChatHistory.set(roomId, []);
    }
    const roomFallback = fallbackChatHistory.get(roomId);
    roomFallback.push(msg);
    if (roomFallback.length > MAX_FALLBACK_HISTORY) roomFallback.shift();

    try {
      await persistChatMessage(roomId, msg);
    } catch (error) {
      socket.emit('chat:error', { message: 'Failed to save message.' });
    }

    io.to(roomId).emit('chat:message', msg);
    cb?.({ ok: true, id: msg.id });
  });

  socket.on('chat:history', async (payload, cb) => {
    if (typeof cb !== 'function') return;
    cb([]);
  });

  socket.on('chat:typing', (payload = {}) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const roomId = resolveRoom(safePayload.roomId);
    if (!roomId || !socket.user?.id) return;

    socket.to(roomId).emit('chat:typing', {
      roomId,
      userId: String(socket.user.id),
      userName: normalizeDisplayName(socket.user?.name, socket.user?.email, 'Partner'),
      isTyping: Boolean(safePayload.isTyping),
      ts: Date.now(),
    });
  });

  socket.on('chat:delivered', (payload = {}) => {
    relayReceipt('delivered', payload);
  });

  socket.on('chat:seen', (payload = {}) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const roomId = resolveRoom(safePayload.roomId);
    if (!roomId || !socket.user?.id) return;

    const messageIds = normalizeReceiptMessageIds(
      Array.isArray(safePayload.messageIds) ? safePayload.messageIds : safePayload.messageId
    );
    if (!messageIds.length) return;

    markMessagesReadInRoom(roomId, socket.user.id, messageIds)
      .then(({ messageIds: updatedIds, readAt }) => {
        if (!updatedIds.length) return;
        emitMessagesRead(io, roomId, socket.user.id, updatedIds, readAt || Date.now());
      })
      .catch(() => {});
  });

  socket.on('chat:mark-read', (payload = {}, cb) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const roomId = resolveRoom(safePayload.roomId);
    if (!roomId || !socket.user?.id) {
      cb?.({ ok: false, messageIds: [] });
      return;
    }

    const messageIds = normalizeReceiptMessageIds(safePayload.messageIds || safePayload.messageId);

    markMessagesReadInRoom(roomId, socket.user.id, messageIds)
      .then(({ messageIds: updatedIds, readAt }) => {
        if (updatedIds.length) {
          emitMessagesRead(io, roomId, socket.user.id, updatedIds, readAt || Date.now());
        }
        cb?.({ ok: true, messageIds: updatedIds, readAt: readAt || null });
      })
      .catch(() => {
        cb?.({ ok: false, messageIds: [] });
      });
  });

  socket.on('chat:reaction', (payload) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const { emoji, roomId: clientRoomId } = safePayload;
    const roomId = resolveRoom(clientRoomId);
    if (!roomId || !emoji) return;
    io.to(roomId).emit('chat:reaction', {
      userId: socket.user.id,
      emoji: emoji.slice(0, 4),
    });
  });

  // Screen share signaling relay
  socket.on('screen:offer', (payload) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const { offer } = safePayload;
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:offer', { offer, from: socket.user.id });
  });
  socket.on('screen:answer', (payload) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const { answer } = safePayload;
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:answer', { answer, from: socket.user.id });
  });
  socket.on('screen:ice', (payload) => {
    const safePayload = payload && typeof payload === 'object' ? payload : {};
    const { candidate } = safePayload;
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:ice', { candidate, from: socket.user.id });
  });
  socket.on('screen:stop', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:stop', { from: socket.user.id });
  });

  socket.on('disconnect', async () => {
    const roomId = socket.roomId;
    const userId = socket.user?.id != null ? String(socket.user.id) : null;
    if (!roomId || !userId) return;
    const redis = getRedisSafe();
    if (redis) {
      try {
        await redis.hdel(chatE2EEKeysKey(roomId), userId);
      } catch {
        // ignore
      }
    }
    const roomKeys = roomE2EEPublicKeys.get(roomId);
    if (roomKeys) {
      roomKeys.delete(userId);
      if (roomKeys.size === 0) roomE2EEPublicKeys.delete(roomId);
    }
  });
}
