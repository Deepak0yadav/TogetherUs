import { Router } from 'express';
import { joinSession, leaveSession } from './session.controller.js';
import { requireAuth } from '../auth/auth-middleware.js';

const router = Router();

// Track when a user joins a room
router.post('/join', requireAuth, joinSession);

// Track when a user leaves a room
// Using navigator.sendBeacon sends POST without custom headers, so we authenticate in controller via body.token
router.post('/leave', leaveSession);

export default router;
