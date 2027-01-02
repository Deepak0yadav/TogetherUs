import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../auth/auth-middleware.js';
import * as profileCtrl from './publicProfile.controller.js';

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
    { name: 'customAvatar', maxCount: 1 },
  ]),
  profileCtrl.upsertMyProfileFormData
);
router.get('/eligibility',        profileCtrl.checkEligibility);
router.post('/verify-selfie',     profileCtrl.verifySelfie);

export default router;
