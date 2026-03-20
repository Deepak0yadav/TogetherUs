import { Router } from 'express';
import ytsr from 'ytsr';

const router = Router();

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
    console.error('[music search]', e.message);
    res.status(500).json({ error: 'Search failed' });
  }
});

export default router;
