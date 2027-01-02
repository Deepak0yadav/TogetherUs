import { Router } from 'express';
import passport from './passport.js';
import { authLimiter, emailLimiter } from '../../middleware/rate-limit.js';
import * as authService from './service.js';
import { createToken } from './jwt.js';
import { isFirebaseAdminConfigured, verifyFirebaseIdToken } from './firebase-admin.js';
import { requireAuth } from './auth-middleware.js';
import { ensureEnvAdminUser, verifyEnvAdminCredentials } from './admin-env.js';
import { recordActivity } from '../discovery/discovery.service.js';
import * as publicProfileService from '../public-room/publicProfile.service.js';
import {
  sendResetPasswordEmail,
  sendVerificationEmail,
} from '../../lib/email/auth-smtp.js';
import {
  createTimedToken,
  getResendRateLimitMs,
  hashToken,
  validateEmailForSignup,
} from './email.js';

const router = Router();
const DEFAULT_FRONTEND_URL = 'https://togetherus.in';
const MAX_DISPLAY_NAME_LENGTH = 48;
const ALLOWED_GENDERS = new Set(['male', 'female']);
const ALLOWED_CHARACTER_IDS = new Set([
  'boy_1',
  'boy_2',
  'boy_3',
  'boy_4',
  'girl_1',
  'girl_2',
  'girl_3',
  'girl_4',
]);

function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

function getEmailPrefix(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail.includes('@')) return '';
  return normalizedEmail.split('@')[0] || '';
}

function normalizeDisplayName(name, email, fallback = 'User') {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = normalizeEmail(email);
  const fallbackPrefix = getEmailPrefix(normalizedEmail);

  if (!trimmedName) {
    return (fallbackPrefix || fallback || 'User').slice(0, MAX_DISPLAY_NAME_LENGTH);
  }

  if (normalizedEmail && trimmedName.toLowerCase() === normalizedEmail) {
    return (fallbackPrefix || fallback || 'User').slice(0, MAX_DISPLAY_NAME_LENGTH);
  }

  return trimmedName.slice(0, MAX_DISPLAY_NAME_LENGTH);
}

function readAuthPayload(body) {
  const safeBody = body && typeof body === 'object' ? body : {};
  const email = normalizeEmail(safeBody.email);
  const password = typeof safeBody.password === 'string' ? safeBody.password : '';
  const name = typeof safeBody.name === 'string' ? safeBody.name.trim() : '';
  const gender = normalizeGender(safeBody.gender);
  return { email, password, name, gender };
}

function normalizeGender(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return ALLOWED_GENDERS.has(normalized) ? normalized : null;
}

function readToken(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isUniqueViolation(err) {
  return err?.code === '23505';
}

function toSafeAuthErrorMessage(error) {
  if (!error) return 'Unexpected authentication error';
  if (isUniqueViolation(error)) return 'This Google account is already linked to another user';
  if (error?.code === 'auth/id-token-expired') return 'Google sign-in expired. Please try again';
  if (error?.code === 'auth/argument-error') return 'Invalid Google sign-in token';
  if (error?.code === 'auth/invalid-id-token') return 'Invalid Google sign-in token';
  if (error?.code === 'auth/invalid-credential') {
    return 'Firebase server credentials are invalid or missing';
  }
  if (error?.code === 'firebase/config-missing') {
    return 'Firebase auth is not configured on server';
  }
  if (error?.message) return error.message;
  return 'Unexpected authentication error';
}

function getFirebaseAuthErrorStatus(error) {
  if (error?.statusCode) return error.statusCode;
  if (isUniqueViolation(error)) return 409;

  const code = String(error?.code || '');
  if (code === 'firebase/config-missing') return 503;
  if (code.startsWith('auth/')) return 401;

  const message = String(error?.message || '').toLowerCase();
  if (message.includes('id token')) return 401;
  if (message.includes('firebase') && message.includes('credential')) return 503;

  return 500;
}

function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    gender: user.gender || null,
    selectedCharacterId: user.selected_character_id || null,
    hasSelectedCharacter: Boolean(user.has_selected_character),
    hasPassword: Boolean(user.password_hash),
    isVerified: Boolean(user.is_verified),
    isAdmin: Boolean(user.isAdmin),
  };
}

async function toPublicUserWithProfile(user) {
  const publicUser = toPublicUser(user);

  try {
    const profile = await publicProfileService.getProfile(user.id);
    if (profile?.is_discoverable) {
      await recordActivity(user.id).catch(() => console.warn('[discovery] Activity update failed'));
    }
    return {
      ...publicUser,
      display_name: profile?.display_name || null,
      avatar_url: profile?.avatar_url || null,
      hasProfile: Boolean(profile?.is_complete),
    };
  } catch (error) {
    console.warn('[auth] public profile lookup failed', {
      userId: user?.id,
      message: error?.message,
    });
    return {
      ...publicUser,
      display_name: null,
      avatar_url: null,
      hasProfile: false,
    };
  }
}

function isExpired(expiresAt) {
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() <= Date.now();
}

function isRateLimited(sentAt, windowMs = getResendRateLimitMs()) {
  if (!sentAt) return false;
  return Date.now() - new Date(sentAt).getTime() < windowMs;
}

router.get('/me', requireAuth, async (req, res) => {
  res.json({
    ...(await toPublicUserWithProfile(req.user)),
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

router.post('/register', authLimiter, async (req, res) => {
  try {
    const { email, password, name, gender } = readAuthPayload(req.body);
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const emailValidation = await validateEmailForSignup(email);
    if (!emailValidation.ok) {
      return res.status(400).json({ error: emailValidation.message });
    }

    const existing = await authService.findUserByEmail(email);
    if (existing) {
      if (!existing.is_verified) {
        const verificationEmailRecentlySent = isRateLimited(existing.verification_sent_at);

        if (!verificationEmailRecentlySent) {
          const verificationToken = createTimedToken(15);
          await authService.saveVerificationToken(
            existing.id,
            verificationToken.tokenHash,
            verificationToken.expiresAt
          );
          await sendVerificationEmail(
            existing.email,
            verificationToken.token,
            existing.name
          );
        }

        return res.status(409).json({
          error: verificationEmailRecentlySent
            ? 'This email is already registered but not verified. Please check your inbox before requesting another verification email.'
            : 'This email is already registered but not verified. We sent you a fresh verification email.',
          requiresVerification: true,
          email: existing.email,
        });
      }

      return res.status(409).json({ error: 'Email already registered' });
    }

    const password_hash = await authService.hashPassword(password);
    const user = await authService.createUser({
      email,
      name: normalizeDisplayName(name, email, 'Adventurer'),
      gender,
      password_hash,
    });

    const verificationToken = createTimedToken(15);
    await authService.saveVerificationToken(user.id, verificationToken.tokenHash, verificationToken.expiresAt);
    await sendVerificationEmail(user.email, verificationToken.token, user.name);

    res.status(201).json({
      ok: true,
      message: 'Registration successful. Check your email to verify your account.',
      user: toPublicUser(user),
      requiresVerification: true,
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    res.status(e?.statusCode || 500).json({ error: e.message });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = readAuthPayload(req.body);
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const isEnvAdmin = await verifyEnvAdminCredentials(email, password);
    if (isEnvAdmin) {
      const adminUser = await ensureEnvAdminUser();
      return res.json({
        ...(await toPublicUserWithProfile(adminUser)),
        token: createToken(adminUser),
      });
    }

    const user = await authService.findUserByEmail(email);
    if (!user || !user.password_hash) return res.status(401).json({ error: 'Invalid credentials' });
    const ok = await authService.verifyPassword(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
    if (!user.is_verified) {
      return res.status(403).json({
        error: 'Please verify your email before logging in',
        requiresVerification: true,
      });
    }
    res.json({
      ...(await toPublicUserWithProfile(user)),
      token: createToken(user),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/firebase/google', authLimiter, async (req, res) => {
  try {
    const configured = isFirebaseAdminConfigured();
    if (!configured) {
      return res.status(503).json({ error: 'Firebase auth is not configured on server' });
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) return res.status(400).json({ error: 'idToken is required' });

    const decoded = await verifyFirebaseIdToken(idToken);
    const firebaseUid = decoded.uid;
    const email = decoded.email;
    const name = decoded.name || '';

    if (!email) {
      return res.status(400).json({ error: 'Google account has no email' });
    }

    let user = await authService.findUserByGoogleId(firebaseUid);
    if (!user) {
      const existingByEmail = await authService.findUserByEmail(email);
      if (existingByEmail) {
        user = existingByEmail.google_id
          ? existingByEmail
          : await authService.linkGoogleId(existingByEmail.id, firebaseUid);
      } else {
        user = await authService.createUser({
          email,
          name: normalizeDisplayName(name, email, 'Adventurer'),
          gender: null,
          google_id: firebaseUid,
        });
      }
    }
    res.json({
      ...(await toPublicUserWithProfile(user)),
      token: createToken(user),
    });
  } catch (e) {
    const status = getFirebaseAuthErrorStatus(e);
    const message = toSafeAuthErrorMessage(e);

    if (status >= 500) {
      console.error('[auth/firebase/google] login failed', {
        code: e?.code,
        status,
        message: e?.message,
      });
    }

    res.status(status).json({ error: message });
  }
});

router.patch('/profile', requireAuth, async (req, res) => {
  try {
    const hasName = typeof req.body?.name === 'string';
    const hasGender = Object.prototype.hasOwnProperty.call(req.body || {}, 'gender');
    const hasCharacterId = Object.prototype.hasOwnProperty.call(req.body || {}, 'selectedCharacterId');
    if (!hasName && !hasGender && !hasCharacterId) {
      return res.status(400).json({ error: 'No profile changes provided' });
    }

    const nextNameInput = hasName ? req.body.name : req.user?.name;
    const nextName = normalizeDisplayName(
      nextNameInput,
      req.user?.email,
      req.user?.name || getEmailPrefix(req.user?.email) || 'Adventurer'
    );
    const nextGender = hasGender ? normalizeGender(req.body?.gender) : (req.user?.gender || null);

    // Validate the incoming character ID if provided
    const rawCharacterId = hasCharacterId ? req.body.selectedCharacterId : undefined;
    const nextCharacterId = rawCharacterId && ALLOWED_CHARACTER_IDS.has(rawCharacterId)
      ? rawCharacterId
      : undefined;

    if (!nextName) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const updatedUser = await authService.updateUserProfile(req.user.id, {
      name: nextName,
      gender: nextGender,
      selectedCharacterId: nextCharacterId,
    });
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      ...toPublicUser(updatedUser),
      token: createToken(updatedUser),
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to update profile' });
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
      user: toPublicUser(updatedUser),
      token: createToken(updatedUser),
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to change password' });
  }
});

router.get('/verify-email', async (req, res) => {
  try {
    const token = readToken(req.query?.token);
    if (!token) {
      return res.status(400).json({ error: 'Verification token is required' });
    }

    const user = await authService.findUserByVerificationTokenHash(hashToken(token));
    if (!user) {
      return res.status(400).json({ error: 'Invalid verification token' });
    }

    if (isExpired(user.verification_expires_at)) {
      await authService.clearVerificationToken(user.id);
      return res.status(400).json({ error: 'Verification token has expired' });
    }

    const verifiedUser = await authService.markUserEmailVerified(user.id);
    return res.json({
      ok: true,
      message: 'Email verified successfully. You can log in now.',
      user: toPublicUser(verifiedUser),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to verify email' });
  }
});

router.post('/forgot-password', emailLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const user = await authService.findUserByEmail(email);
    if (!user) {
      return res.json({ ok: true, message: 'If that account exists, check your email for the next steps.' });
    }

    if (user.google_id && !user.password_hash) {
      return res.json({ ok: true, message: 'If that account exists, check your email for the next steps.' });
    }

    if (!user.is_verified) {
      if (isRateLimited(user.verification_sent_at)) {
        return res.json({
          ok: true,
          message: 'If that account exists, check your email for the next steps.',
        });
      }

      const verificationToken = createTimedToken(15);
      await authService.saveVerificationToken(user.id, verificationToken.tokenHash, verificationToken.expiresAt);
      await sendVerificationEmail(user.email, verificationToken.token, user.name);

      return res.json({
        ok: true,
        message: 'If that account exists, check your email for the next steps.',
      });
    }

    if (isRateLimited(user.reset_sent_at)) {
      return res.json({
        ok: true,
        message: 'If that account exists, check your email for the next steps.',
      });
    }

    const resetToken = createTimedToken(15);
    await authService.saveResetToken(user.id, resetToken.tokenHash, resetToken.expiresAt);
    await sendResetPasswordEmail(user.email, resetToken.token, user.name);

    return res.json({ ok: true, message: 'If that account exists, check your email for the next steps.' });
  } catch (error) {
    return res.status(error?.statusCode || 500).json({ error: error.message || 'Failed to send reset email' });
  }
});

router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const token = readToken(req.body?.token);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!token || !newPassword) {
      return res.status(400).json({ error: 'Token and new password are required' });
    }

    const user = await authService.findUserByResetTokenHash(hashToken(token));
    if (!user) {
      return res.status(400).json({ error: 'Invalid reset token' });
    }

    if (isExpired(user.reset_expires_at)) {
      await authService.clearResetToken(user.id);
      return res.status(400).json({ error: 'Reset token has expired' });
    }

    const password_hash = await authService.hashPassword(newPassword);
    await authService.updateUserPassword(user.id, password_hash);
    await authService.incrementTokenVersion(user.id);

    return res.json({ ok: true, message: 'Password reset successful. Please log in with your new password.' });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to reset password' });
  }
});

router.post('/resend-verification', emailLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const user = await authService.findUserByEmail(email);
    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }

    if (user.is_verified) {
      return res.status(400).json({ error: 'Email is already verified' });
    }

    if (isRateLimited(user.verification_sent_at)) {
      return res.status(429).json({ error: 'Please wait before requesting another verification email' });
    }

    const verificationToken = createTimedToken(15);
    await authService.saveVerificationToken(user.id, verificationToken.tokenHash, verificationToken.expiresAt);
    await sendVerificationEmail(user.email, verificationToken.token, user.name);

    return res.json({ ok: true, message: 'Verification email sent. Please check your inbox.' });
  } catch (error) {
    return res.status(error?.statusCode || 500).json({ error: error.message || 'Failed to resend verification email' });
  }
});

router.post('/logout-all-devices', requireAuth, async (req, res) => {
  try {
    await authService.incrementTokenVersion(req.user.id);
    req.logout(() => { });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to log out all devices' });
  }
});

export default router;
