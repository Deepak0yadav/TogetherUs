import { query } from '../db/client.js';
import { isEnvAdminIdentity } from '../modules/auth/admin-env.js';

export default async function adminMiddleware(req, res, next) {
  try {
    const userId = req.user?.id;
    if (!userId && !req.user?.isAdmin) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    if (isEnvAdminIdentity(req.user)) {
      return next();
    }

    const result = await query(
      'SELECT 1 FROM admins WHERE user_id = $1',
      [userId]
    );

    if (result.rowCount === 0) {
      return res.status(403).json({ error: 'Admin only' });
    }

    return next();
  } catch (err) {
    console.error('[adminMiddleware] error', err);
    return res.status(500).json({ error: 'Server error' });
  }
}

