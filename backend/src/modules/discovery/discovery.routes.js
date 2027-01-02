import pushRoutes, { notifyPush } from './push.js';
import chatRoutes, { notifyChats } from './chat.routes.js';
import { Router } from 'express';
import { requireAuth } from '../auth/auth-middleware.js';
import { getOwnCard, getLikes, getRecommendations, getSettings, updateSettings, actOnProfile } from './discovery.service.js';

const router = Router();
router.use(requireAuth, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.use('/push', pushRoutes);
router.use('/chats', chatRoutes);

router.get('/preview', async (req, res, next) => {
  try {
    const profile = await getOwnCard(req.user.id);
    if (!profile) return res.status(404).json({ error: 'Create a profile to preview your card.' });
    res.json({ profile });
  } catch (error) {
    next(error);
  }
});

router.get('/settings', async (req, res, next) => {
  try {
    res.json(await getSettings(req.user.id));
  } catch (error) {
    next(error);
  }
});

const validAge = value => value === null || (Number.isInteger(value) && value >= 18 && value <= 120);

router.patch('/settings', async (req, res, next) => {
  const body = req.body ?? {};
  const { isDiscoverable, ageMin, ageMax } = body;
  const fields = Object.keys(body);
  if (!fields.length || fields.some(key => !['isDiscoverable', 'ageMin', 'ageMax'].includes(key))
      || (isDiscoverable !== undefined && typeof isDiscoverable !== 'boolean')) {
    return res.status(400).json({ error: 'Invalid discovery settings.' });
  }
  if ((ageMin !== undefined || ageMax !== undefined) &&
      (!validAge(ageMin) || !validAge(ageMax) || (ageMin !== null && ageMax !== null && ageMin > ageMax))) {
    return res.status(400).json({ error: 'Send both age bounds in order, between 18 and 120, or null for no preference.' });
  }
  try {
    const settings = await updateSettings(req.user.id, body);
    if (!settings) {
      return res.status(403).json({ error: 'Complete an eligible adult profile to enable discovery.' });
    }
    res.json(settings);
  } catch (error) {
    next(error);
  }
});

const cursorPattern = /^(100|[1-9]?\d)\.([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i;

router.get('/', async (req, res, next) => {
  const { limit = '10', cursor, gender, intent, view = 'discover' } = req.query;
  if (!['discover', 'saved'].includes(view)
      || (gender !== undefined && !['male','female','other'].includes(gender))
      || (intent !== undefined && !['New friends first','Open to see where it goes','Casual dating','Serious relationship'].includes(intent))) {
    return res.status(400).json({ error: 'Unknown discovery filter.' });
  }
  const match = typeof cursor === 'string' && cursorPattern.exec(cursor);
  if (typeof limit !== 'string' || !/^(?:[1-9]|1\d|20)$/.test(limit) || (cursor !== undefined && !match)) {
    return res.status(400).json({ error: 'Use a limit of 1 to 20 and a valid cursor.' });
  }
  try {
    const page = await getRecommendations(req.user.id, Number(limit),
      match ? { score: Number(match[1]), id: match[2] } : null, { gender, intent, saved: view === 'saved' });
    if (!page) return res.status(403).json({ error: 'Enable discovery with an eligible adult profile first.' });
    res.json(page);
  } catch (error) {
    next(error);
  }
});

const inboxCursor = /^(\d{1,18})\.([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i;

router.get('/likes', async (req, res, next) => {
  const { view = 'received', limit = '12', cursor } = req.query;
  const match = typeof cursor === 'string' && inboxCursor.exec(cursor);
  if (!['received', 'sent', 'matches'].includes(view)
      || typeof limit !== 'string' || !/^(?:[1-9]|1\d|20)$/.test(limit)
      || (cursor !== undefined && !match)) {
    return res.status(400).json({ error: 'Invalid likes view or page.' });
  }
  try {
    const page = await getLikes(req.user.id, view, Number(limit),
      match ? { stamp: match[1], id: match[2] } : null);
    if (!page) return res.status(403).json({ error: 'Enable discovery to see likes and matches.' });
    res.json(page);
  } catch (error) {
    next(error);
  }
});

router.post('/:targetId/actions', async (req, res, next) => {
  const targetId = req.params.targetId.toLowerCase();
  const { action, reason } = req.body ?? {};
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(targetId) || targetId === req.user.id
      || !['like', 'skip', 'save', 'unsave', 'unmatch', 'block', 'report'].includes(action)
      || (action === 'report' && (typeof reason !== 'string' || !reason.trim() || reason.length > 500))) {
    return res.status(400).json({ error: 'Invalid profile action.' });
  }
  try {
    const result = await actOnProfile(req.user.id, targetId, action, action === 'report' ? reason.trim() : null);
    if (result.unavailable) return res.status(409).json({ error: 'This profile is no longer available.' });
    if (result.limitReached) return res.status(429).json({ error: 'Five likes used today. Your likes reset at midnight UTC.' });
    if (result.endedRoom) {
      const io = req.app.get('io');
      io?.to(result.endedRoom).emit('room:expired', { roomId: result.endedRoom });
      io?.in(result.endedRoom).disconnectSockets(true);
    }
    if (result.matched || result.ended) notifyChats(req, req.user.id, targetId);
    if (action === 'like') notifyPush(req, targetId, result.matched ? 'match' : 'like');
    res.json({ action, matched: result.matched });
  } catch (error) {
    next(error);
  }
});

export default router;
