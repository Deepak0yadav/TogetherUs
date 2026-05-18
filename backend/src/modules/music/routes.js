import { Router } from 'express';
import ytsr from 'ytsr';

const router = Router();
const ANTHEM_PREVIEW_SEARCH_LIMIT = 8;

function normalizeText(value, maxLength = 120) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

router.get('/search', async (req, res) => {
  const { q } = req.query;
  if (!q?.trim()) return res.json([]);

  try {
    const results = await ytsr(q, { limit: 20 });
    const videos = results.items
      .filter((item) => item.type === 'video')
      .slice(0, 15)
      .map((v) => ({
        videoId: v.id,
        title: v.title,
        thumbnail: v.bestThumbnail?.url || v.thumbnails?.[0]?.url || '',
        duration: v.duration || '',
        channel: v.author?.name || '',
      }));
    res.json(videos);
  } catch (e) {
    res.status(500).json({ error: 'Search failed' });
  }
});

router.get('/anthem-search', async (req, res) => {
  const query = normalizeText(req.query?.q, 180);
  if (!query) return res.json([]);

  const requestedLimit = parsePositiveInt(req.query?.limit, ANTHEM_PREVIEW_SEARCH_LIMIT);
  const limit = Math.min(requestedLimit, 12);

  try {
    const searchQuery = `site:music.youtube.com ${query}`.trim();
    const results = await ytsr(searchQuery, { limit: Math.max(limit, 10) });
    const videos = results.items
      .filter((item) => item.type === 'video')
      .slice(0, limit)
      .map((item) => ({
        id: String(item.id || ''),
        title: normalizeText(item.title, 180),
        artist: normalizeText(item.author?.name || '', 120),
        previewUrl: '',
        thumbnail: normalizeText(item.bestThumbnail?.url || item.thumbnails?.[0]?.url || '', 500),
        watchUrl: normalizeText(item.url || '', 500),
        youtubeVideoId: normalizeText(item.id || '', 80),
        durationSec: item?.duration ? item.duration : null,
      }))
      .filter((item) => item.title);

    return res.json(videos);
  } catch (error) {
    return res.status(502).json({ error: 'Anthem search unavailable right now' });
  }
});

export default router;
