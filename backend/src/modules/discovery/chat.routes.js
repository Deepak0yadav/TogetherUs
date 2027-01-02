import { notifyPush } from './push.js';
import { roomInvitation } from './room-invites.service.js';
import { Router } from 'express';
import { getMessages, getUnreadCount, listChats, markRead, sendMessage } from './chat.service.js';

const router = Router();
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// Sockets only signal a change. Clients fetch content through authenticated HTTP.
export function notifyChats(req, ...users) {
  req.app.get('io')?.to(users.map(id => 'user:' + id)).emit('match-chat:changed');
}

router.get('/', async (req, res, next) => {
  try {
    res.json(await listChats(req.user.id));
  } catch (error) { next(error); }
});

router.get('/unread', async (req, res, next) => {
  try {
    res.json(await getUnreadCount(req.user.id));
  } catch (error) { next(error); }
});

router.param('peer', (req, res, next, peer) => {
  if (!uuid.test(peer) || peer.toLowerCase() === req.user.id) {
    return res.status(400).json({ error: 'Invalid chat.' });
  }
  req.params.peer = peer.toLowerCase();
  next();
});

function unavailable(res) {
  return res.status(404).json({ error: 'This conversation is unavailable.' });
}

router.get('/:peer/messages', async (req, res, next) => {
  const { before } = req.query;
  if (before !== undefined && (typeof before !== 'string' || !uuid.test(before))) {
    return res.status(400).json({ error: 'Invalid message cursor.' });
  }
  try {
    const page = await getMessages(req.user.id, req.params.peer, before);
    if (!page) return unavailable(res);
    res.json(page);
  } catch (error) { next(error); }
});

router.post('/:peer/messages', async (req, res, next) => {
  const body = req.body?.body;
  if (typeof body !== 'string' || !body.trim() || body.length > 2000 || body.includes('\0')) {
    return res.status(400).json({ error: 'Enter a message of up to 2,000 characters.' });
  }
  try {
    const message = await sendMessage(req.user.id, req.params.peer, body.trim());
    if (!message) return unavailable(res);
    notifyChats(req, req.user.id, req.params.peer);
    notifyPush(req, req.params.peer, 'message');
    res.status(201).json(message);
  } catch (error) { next(error); }
});

router.post('/:peer/read', async (req, res, next) => {
  const through = req.body?.through;
  if (typeof through !== 'string' || !uuid.test(through)) {
    return res.status(400).json({ error: 'Choose a message to mark as read.' });
  }
  try {
    const result = await markRead(req.user.id, req.params.peer, through);
    if (!result) return unavailable(res);
    if (result.changed) notifyChats(req, req.user.id);
    res.json(result);
  } catch (error) { next(error); }
});

router.post('/:peer/room-invite', async (req, res, next) => {
  const { action, inviteId } = req.body ?? {};
  if (!['invite', 'accept', 'decline', 'cancel'].includes(action) ||
      (action !== 'invite' && (typeof inviteId !== 'string' || !uuid.test(inviteId)))) {
    return res.status(400).json({ error: 'Invalid room invitation.' });
  }
  try {
    const result = await roomInvitation(req.user.id, req.params.peer, action, inviteId);
    if (!result) return unavailable(res);
    if (result.conflict) return res.status(409).json({ error: result.conflict });
    notifyChats(req, req.user.id, req.params.peer);
    if (action === 'invite') notifyPush(req, req.params.peer, 'invite');
    res.json(result);
  } catch (error) { next(error); }
});

export default router;
