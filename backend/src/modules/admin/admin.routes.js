import { Router } from 'express';
import { query } from '../../db/client.js';

const router = Router();

router.get('/dashboard', async (_req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT COUNT(*)::int AS verified_users FROM users WHERE is_verified = TRUE'
    );
    res.json({ message: 'Admin access granted', verifiedUsers: rows[0].verified_users });
  } catch (err) {
    next(err);
  }
});

export default router;
