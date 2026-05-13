import { Router } from 'express';
import { requireAuth } from '../auth/auth-middleware.js';
import { getTrialRoom } from './trial-room.service.js';

const router = Router();
router.use(requireAuth);

router.get('/trial-room/:roomId', async (req, res) => {
  try {
    const room = await getTrialRoom(req.params.roomId);
    if (!room) return res.status(404).json({ error: 'Trial room not found or expired' });

    const userId = req.user.id;
    const isParticipant = room.fromUserId === userId || room.toUserId === userId;
    if (!isParticipant) return res.status(403).json({ error: 'Not a participant' });

    res.json({ room });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
