import { Router } from 'express';
import {
  createEventController,
  deleteEventController,
  dashboardAnalyticsController,
} from './admin.controller.js';

const router = Router();

router.get('/dashboard', (req, res) => {
  res.json({ message: 'Admin access granted' });
});
router.get('/analytics', dashboardAnalyticsController);
router.post('/events', createEventController);
router.delete('/events/:eventId', deleteEventController);

export default router;
