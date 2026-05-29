import { Router } from 'express';
import * as roomService from './service.js';
import { requireAuth } from '../auth/auth-middleware.js';
import { query } from '../../db/client.js';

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
    const myRoomId = await roomService.getRoomIdForUser(req.user.id);
    if (myRoomId !== room.id) return res.status(403).json({ error: 'Not your room' });
    res.json(room);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Return the origin lobby info stored when this room was created from a lobby invite.
// Used by Apartment.jsx to navigate users back to their original lobby.
router.get('/:roomId/origin-lobby', async (req, res) => {
  try {
    const { roomId } = req.params;
    const myRoomId = await roomService.getRoomIdForUser(req.user.id);
    if (myRoomId !== roomId) return res.status(403).json({ error: 'Not your room' });

    const { rows } = await query(
      `SELECT origin_lobby_id, origin_lobby_name FROM rooms WHERE id = $1`,
      [roomId],
    );
    if (!rows.length) return res.status(404).json({ error: 'Room not found' });

    const { origin_lobby_id, origin_lobby_name } = rows[0];
    return res.json({
      lobbyId:   origin_lobby_id   || null,
      lobbyName: origin_lobby_name || null,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.patch('/:roomId/layout', async (req, res) => {
  try {
    const room = await roomService.getRoomById(req.params.roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const myRoomId = await roomService.getRoomIdForUser(req.user.id);
    if (myRoomId !== room.id) return res.status(403).json({ error: 'Not your room' });
    const updated = await roomService.updateRoomLayout(room.id, req.body);
    res.json(updated);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
