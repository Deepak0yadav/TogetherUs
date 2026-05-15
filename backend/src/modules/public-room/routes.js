import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../auth/auth-middleware.js';
import * as profileCtrl from './publicProfile.controller.js';
import * as eventsCtrl from './events.controller.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
});

// All public-room routes require a valid JWT / session
router.use(requireAuth);

// ---------- Public profile ----------
router.get('/profile',            profileCtrl.getMyProfile);
router.patch('/profile',          profileCtrl.upsertMyProfile);
router.patch(
  '/profile/form-data',
  upload.fields([
    { name: 'photos', maxCount: 3 },
    { name: 'voiceIntro', maxCount: 1 },
    { name: 'customAvatar', maxCount: 1 },
  ]),
  profileCtrl.upsertMyProfileFormData
);
router.get('/eligibility',        profileCtrl.checkEligibility);
router.post('/verify-selfie',     profileCtrl.verifySelfie);

// ---------- Events ----------
router.get('/events',                                 eventsCtrl.listEvents);
router.post('/events',                                eventsCtrl.createEvent);
router.get('/events/:eventId',                        eventsCtrl.getEventById);
router.patch('/events/:eventId/status',               eventsCtrl.transitionStatus);
router.get('/events/:eventId/snapshot',               eventsCtrl.getSnapshot);

// ---------- Participation ----------
router.post('/events/:eventId/waitlist',              eventsCtrl.joinWaitlist);
router.post('/events/:eventId/join',                  eventsCtrl.joinLive);
router.post('/events/:eventId/leave',                 eventsCtrl.leaveEvent);
router.get('/events/:eventId/me',                     eventsCtrl.getMyParticipation);

export default router;
