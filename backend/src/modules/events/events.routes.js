import { Router } from 'express';
import { requireAuth } from '../auth/auth-middleware.js';
import { joinEventController } from './events.controller.js';

const router = Router();

router.post('/:eventId/join', requireAuth, joinEventController);

export default router;

