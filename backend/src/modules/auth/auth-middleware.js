import pkg from 'jsonwebtoken';
import { findUserById } from './service.js';
import { ensureEnvAdminUser, isEnvAdminIdentity } from './admin-env.js';

const { verify } = pkg;

const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'togetheros-secret';

export async function authenticateTokenValue(token) {
  const decoded = verify(token, JWT_SECRET);

  if (decoded?.isAdmin) {
    const adminUser = await ensureEnvAdminUser();
    if (!isEnvAdminIdentity({ ...adminUser, email: decoded?.email, isAdmin: true })) {
      throw new Error('Admin credentials changed');
    }
    return adminUser;
  }

  const user = await findUserById(decoded.userId);

  if (!user) {
    throw new Error('User not found');
  }

  const decodedVersion = Number.isInteger(decoded?.tokenVersion) ? decoded.tokenVersion : 0;
  const userVersion = Number.isInteger(user?.token_version) ? user.token_version : 0;

  if (decodedVersion !== userVersion) {
    throw new Error('Token expired');
  }

  return user;
}

export async function requireAuth(req, res, next) {
  try {
    if (req.user?.id) {
      const user = await findUserById(req.user.id);
      if (!user) {
        return res.status(401).json({ error: 'Not authenticated' });
      }
      req.user = user;
      return next();
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const token = authHeader.split(' ')[1];
    const user = await authenticateTokenValue(token);
    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}
