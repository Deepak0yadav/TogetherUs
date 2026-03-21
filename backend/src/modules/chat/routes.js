import { Router } from 'express';
import pkg from 'jsonwebtoken';

const { verify } = pkg;

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'togetheros-secret';
const GIPHY_GIF_SEARCH_URL = 'https://api.giphy.com/v1/gifs/search';
const GIPHY_STICKER_SEARCH_URL = 'https://api.giphy.com/v1/stickers/search';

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

export default router;
