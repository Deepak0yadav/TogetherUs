import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../auth/auth-middleware.js';
import * as profileCtrl from './publicProfile.controller.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
});

router.use(requireAuth);

router.get('/', profileCtrl.getMyProfile);
router.patch('/', profileCtrl.upsertMyProfile);
router.post('/:userId/like', profileCtrl.toggleLikeUser);
router.post(
  '/',
  upload.fields([
    { name: 'photos', maxCount: 3 },
    { name: 'voiceIntro', maxCount: 1 },
    { name: 'customAvatar', maxCount: 1 },
  ]),
  profileCtrl.upsertMyProfileFormData,
);
router.patch(
  '/form-data',
  upload.fields([
    { name: 'photos', maxCount: 3 },
    { name: 'voiceIntro', maxCount: 1 },
    { name: 'customAvatar', maxCount: 1 },
  ]),
  profileCtrl.upsertMyProfileFormData,
);

export default router;
