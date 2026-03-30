import { Router } from 'express';
import passport from './passport.js';
import * as authService from './service.js';
import { createToken } from './jwt.js';
import { isFirebaseAdminConfigured, verifyFirebaseIdToken } from './firebase-admin.js';
import { requireAuth } from './auth-middleware.js';

const router = Router();
const DEFAULT_FRONTEND_URL = 'https://togetherus.in';

function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

function readAuthPayload(body) {
  const safeBody = body && typeof body === 'object' ? body : {};
  const email = normalizeEmail(safeBody.email);
  const password = typeof safeBody.password === 'string' ? safeBody.password : '';
  const name = typeof safeBody.name === 'string' ? safeBody.name.trim() : '';
  return { email, password, name };
}

function isUniqueViolation(err) {
  return err?.code === '23505';
}

function toSafeAuthErrorMessage(error) {
  if (!error) return 'Unexpected authentication error';
  if (isUniqueViolation(error)) return 'This Google account is already linked to another user';
  if (error?.code === 'auth/id-token-expired') return 'Google sign-in expired. Please try again';
  if (error?.code === 'auth/argument-error') return 'Invalid Google sign-in token';
  if (error?.message) return error.message;
  return 'Unexpected authentication error';
}

router.get('/me', requireAuth, (req, res) => {
  res.json({
    id: req.user.id,
    email: req.user.email,
    name: req.user.name,
    hasPassword: Boolean(req.user.password_hash),
    token: createToken(req.user),
  });
});

router.post('/logout', (req, res) => {
  req.logout(() => { });
  res.json({ ok: true });
});

router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));
router.get(
  '/google/callback',
  passport.authenticate('google', { failureRedirect: '/login' }),
  (req, res) => {
    res.redirect(process.env.FRONTEND_URL || DEFAULT_FRONTEND_URL);
  }
);

router.post('/register', async (req, res) => {
  try {
    const { email, password, name } = readAuthPayload(req.body);
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
    const existing = await authService.findUserByEmail(email);
    console.log('[auth] email already exists:', Boolean(existing));
    if (existing) return res.status(409).json({ error: 'Email already registered' });
    const password_hash = await authService.hashPassword(password);
    const user = await authService.createUser({ email, name: name || email, password_hash });
    console.log('[auth] user created:', user.id, user.email);
    res.status(201).json({
      id: user.id,
      email: user.email,
      name: user.name,
      hasPassword: true,
      token: createToken(user),
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    console.error('[auth] register error:', e);
    res.status(500).json({ error: e.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = readAuthPayload(req.body);
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
    const user = await authService.findUserByEmail(email);
    console.log('[auth] user found by email:', user ? `id=${user.id}` : 'NOT FOUND');
    if (!user || !user.password_hash) return res.status(401).json({ error: 'Invalid credentials' });
    const ok = await authService.verifyPassword(password, user.password_hash);
    console.log('[auth] password match:', ok);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
    console.log('[auth] login success:', user.email);
    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      hasPassword: true,
      token: createToken(user),
    });
  } catch (e) {
    console.error('[auth] login error:', e.message, e.stack);
    res.status(500).json({ error: e.message });
  }
});

router.post('/firebase/google', async (req, res) => {
  try {
    console.log('[auth] firebase/google called');
    const configured = isFirebaseAdminConfigured();
    if (!configured) {
      console.error('[auth] firebase/google BLOCKED — Firebase Admin not configured on server');
      return res.status(503).json({ error: 'Firebase auth is not configured on server' });
    }

    const { idToken } = req.body;
    if (!idToken) return res.status(400).json({ error: 'idToken is required' });
    console.log('[auth] firebase/google — idToken received, length:', idToken.length);

    const decoded = await verifyFirebaseIdToken(idToken);
    const firebaseUid = decoded.uid;
    const email = decoded.email;
    const name = decoded.name || email;

    if (!email) {
      return res.status(400).json({ error: 'Google account has no email' });
    }

    let user = await authService.findUserByGoogleId(firebaseUid);
    if (!user) {
      const existingByEmail = await authService.findUserByEmail(email);
      if (existingByEmail) {
        user = existingByEmail.google_id
          ? { id: existingByEmail.id, email: existingByEmail.email, name: existingByEmail.name }
          : await authService.linkGoogleId(existingByEmail.id, firebaseUid);
      } else {
        user = await authService.createUser({
          email,
          name: name || email,
          google_id: firebaseUid,
        });
      }
    }

    console.log('[auth] firebase/google success — userId:', user.id, 'email:', user.email);
    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      hasPassword: Boolean(user.password_hash),
      token: createToken(user),
    });
  } catch (e) {
    console.error('[auth] firebase login error:', e);
    const status =
      isUniqueViolation(e) ? 409
        : String(e?.code || '').startsWith('auth/') ? 401
          : 500;
    res.status(status).json({ error: toSafeAuthErrorMessage(e) });
  }
});

router.post('/change-password', requireAuth, async (req, res) => {
  try {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }

    const user = await authService.findUserById(req.user.id);
    if (!user?.password_hash) {
      return res.status(400).json({ error: 'Password change is unavailable for this account' });
    }

    const valid = await authService.verifyPassword(currentPassword, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const password_hash = await authService.hashPassword(newPassword);
    const updatedUser = await authService.updateUserPassword(user.id, password_hash);
    res.json({
      ok: true,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        name: updatedUser.name,
        hasPassword: true,
      },
      token: createToken(updatedUser),
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to change password' });
  }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !newPassword) {
      return res.status(400).json({ error: 'Email and new password are required' });
    }

    const user = await authService.findUserByEmail(email);
    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }

    if (user.google_id && !user.password_hash) {
      return res.status(400).json({ error: 'This account uses Google sign-in. Please continue with Google.' });
    }

    const password_hash = await authService.hashPassword(newPassword);
    await authService.updateUserPassword(user.id, password_hash);
    await authService.incrementTokenVersion(user.id);

    return res.json({ ok: true, message: 'Password reset successful. Please log in with your new password.' });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to reset password' });
  }
});

router.post('/logout-all-devices', requireAuth, async (req, res) => {
  try {
    await authService.incrementTokenVersion(req.user.id);
    req.logout(() => {});
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to log out all devices' });
  }
});

export default router;
