import { Router } from 'express';
import pkg from 'jsonwebtoken';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { query } from '../../db/client.js';
import { getRoomIdForUser } from '../room/service.js';
import { fetchE2EEKeysForRoom, processPersistAndBroadcastMessage, loadRecentChatHistory, getChatHistoryVisibleSince } from '../socket/chat-handlers.js';
import { findUserById } from '../auth/service.js';
import { getIO } from '../../socket.js';

const { verify } = pkg;

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'togetheros-secret';
const GIPHY_GIF_SEARCH_URL = 'https://api.giphy.com/v1/gifs/search';
const GIPHY_STICKER_SEARCH_URL = 'https://api.giphy.com/v1/stickers/search';
const MAX_CHAT_UPLOAD_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CHAT_UPLOAD_BYTES },
});

function handleMulterError(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `File too large. Maximum size is ${MAX_CHAT_UPLOAD_BYTES / 1024 / 1024}MB` });
    }
    return res.status(400).json({ error: err.message || 'Upload error' });
  }
  next(err);
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function requireAuth(req, res, next) {
  if (req.user) return next();

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = verify(token, JWT_SECRET);
    req.user = { id: decoded.userId };
    next();
  } catch (_err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

/** Send chat message via REST. Persists to DB and broadcasts. */
router.post('/message', requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Not authenticated' });

    const roomId = await getRoomIdForUser(userId);
    if (!roomId) {
      console.warn('[chat/message] no room for user', userId);
      return res.status(400).json({ error: 'No room' });
    }

    const user = await findUserById(userId);
    const userName = user?.name || user?.email?.split('@')[0] || 'Anon';

    const payload = req.body || {};
    if (!payload.encrypted && !payload.text && !payload.attachment && !payload.media) {
      return res.status(400).json({ error: 'Empty message' });
    }

    const io = getIO?.() ?? null;
    const result = await processPersistAndBroadcastMessage(io, roomId, userId, userName, payload);

    if (result.error) {
      console.error('[chat/message] persist failed', result.error);
      return res.status(500).json({ error: result.error });
    }
    return res.json({ ok: true, id: result.msg.id, message: result.msg });
  } catch (err) {
    console.error('[chat/message] error', err?.message, err?.stack?.slice(0, 300));
    return res.status(500).json({ error: err?.message || 'Failed to send message' });
  }
});

/** Debug: verify room + message count (for diagnosing persistence). */
router.get('/debug', requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Not authenticated' });
    const roomId = await getRoomIdForUser(userId);
    if (!roomId) return res.json({ userId, roomId: null, totalCount: 0, hint: 'No room (not in couple or no room yet)' });
    const { rows } = await query('SELECT COUNT(*)::int AS n FROM chat_messages WHERE room_id = $1', [roomId]);
    const totalCount = rows[0]?.n ?? 0;
    const history = await loadRecentChatHistory(roomId, 5);
    return res.json({
      userId,
      roomId,
      totalCount,
      recentCount: history.length,
      recent: history.map((m) => ({ id: m.id, ts: m.ts })),
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message });
  }
});

/** Load chat history via REST (persisted messages from DB). */
router.get('/history', requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Not authenticated' });

    // Accept ?roomId=... as query param, fallback to user's default room
    let roomId = req.query.roomId;
    if (roomId) {
      // Security: Only allow access if user is a member of the room
      const userRoomId = await getRoomIdForUser(userId);
      if (String(roomId) !== String(userRoomId)) {
        return res.status(403).json({ error: 'Forbidden: Not a member of this room' });
      }
    } else {
      roomId = await getRoomIdForUser(userId);
    }
    if (!roomId) return res.json([]);

    // Always load the latest 50 messages for the room (ignore sinceTs for now)
    const history = await loadRecentChatHistory(roomId, 50);
    return res.json(history);
  } catch (err) {
    console.error('[chat/history] error', err?.message);
    return res.status(500).json({ error: 'Failed to load history' });
  }
});

/** E2EE: Fetch peer public keys via REST (WhatsApp-style dedicated key API). Survives socket flakiness. */
router.get('/e2ee-keys', requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Not authenticated' });

    const roomId = await getRoomIdForUser(userId);
    if (!roomId) return res.json({ keys: [] });

    const keys = await fetchE2EEKeysForRoom(roomId, userId);
    return res.json({ keys });
  } catch (err) {
    console.error('[chat/e2ee-keys] error', err?.message);
    return res.status(500).json({ error: 'Failed to fetch keys' });
  }
});

router.get('/giphy/search', requireAuth, async (req, res) => {
  try {
    const key = process.env.GIPHY_API_KEY;

    if (!key) {
      return res.status(500).json({ error: 'GIPHY_API_KEY is not configured' });
    }

    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const q = rawQ || 'love';
    const type = req.query.type === 'sticker' ? 'sticker' : 'gif';

    const limitRaw = Number.parseInt(String(req.query.limit || '30'), 10);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(limitRaw, 50)) : 30;
    const offsetRaw = Number.parseInt(String(req.query.offset || '0'), 10);
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.min(offsetRaw, 4999)) : 0;

    const params = new URLSearchParams({
      api_key: key,
      q,
      limit: String(limit),
      offset: String(offset),
      rating: 'pg-13',
      lang: 'en',
    });

    const target = type === 'sticker' ? GIPHY_STICKER_SEARCH_URL : GIPHY_GIF_SEARCH_URL;
    const response = await fetch(`${target}?${params.toString()}`);
    if (!response.ok) {
      const body = await response.text();
      return res.status(response.status).json({ error: `Giphy error: ${body.slice(0, 220)}` });
    }

    const json = await response.json();
    const items = Array.isArray(json.data)
      ? json.data
        .map((item) => {
          const tiny = item?.images?.fixed_width_small?.url;
          const normal = item?.images?.fixed_width?.url;
          const url = tiny || normal || '';
          if (!url) return null;
          return {
            id: item.id,
            label: item.title || (type === 'sticker' ? 'Sticker' : 'GIF'),
            url,
          };
        })
        .filter(Boolean)
      : [];

    const pagination = json?.pagination || {};
    const nextOffset = Number.isFinite(pagination.offset) && Number.isFinite(pagination.count)
      ? pagination.offset + pagination.count
      : offset + items.length;

    return res.json({ items, nextOffset, type, q });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to fetch Giphy results' });
  }
});

router.post('/upload-media', requireAuth, upload.single('file'), handleMulterError, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return res.status(500).json({ error: 'Cloudinary is not configured. Add CLOUDINARY_* env vars.' });
    }

    const mimeType = String(req.file.mimetype || '').toLowerCase();
    const kind = mimeType.startsWith('image/')
      ? 'image'
      : mimeType.startsWith('video/')
        ? 'video'
        : mimeType.startsWith('audio/')
          ? 'audio'
          : 'file';

    const resourceType = kind === 'image'
      ? 'image'
      : kind === 'video' || kind === 'audio'
        ? 'video'
        : 'raw';

    const dataUrl = `data:${mimeType || 'application/octet-stream'};base64,${req.file.buffer.toString('base64')}`;

    const uploadResult = await cloudinary.uploader.upload(dataUrl, {
      folder: 'togetherus/chat/uploads',
      resource_type: resourceType,
      public_id: `chat-${Date.now()}-${String(req.user?.id || 'anon')}`,
      overwrite: true,
    });

    return res.json({
      ok: true,
      kind,
      mimeType: mimeType || 'application/octet-stream',
      name: req.file.originalname,
      size: req.file.size,
      storage: 'cloudinary',
      url: uploadResult.secure_url,
      publicId: uploadResult.public_id,
      resourceType,
    });
  } catch (error) {
    console.error('[chat/upload-media] error:', error.message, { code: error.code, http_code: error.http_code });
    const msg = error.message || 'Failed to upload media';
    const hint = error.http_code === 401 ? ' Check Cloudinary API key and secret.' : '';
    return res.status(500).json({ error: msg + hint });
  }
});

export default router;
