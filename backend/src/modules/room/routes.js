import { Router } from 'express';
import * as roomService from './service.js';
import { requireAuth } from '../auth/auth-middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/my', async (req, res) => {
  try {
    const roomId = await roomService.getRoomIdForUser(req.user.id);
    if (!roomId) return res.json({ room: null });
    const room = await roomService.getRoomById(roomId);
    res.json({ room });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/:roomId', async (req, res) => {
  try {
    const room = await roomService.getRoomById(req.params.roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const myRoomId = await roomService.getRoomIdForUser(req.user.id, room.id);
    if (myRoomId !== room.id) return res.status(403).json({ error: 'Not your room' });
    res.json(room);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.patch('/:roomId/layout', async (req, res) => {
  try {
    const room = await roomService.getRoomById(req.params.roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const myRoomId = await roomService.getRoomIdForUser(req.user.id, room.id);
    if (myRoomId !== room.id) return res.status(403).json({ error: 'Not your room' });
    const updated = await roomService.updateRoomLayout(room.id, req.body);
    res.json(updated);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
