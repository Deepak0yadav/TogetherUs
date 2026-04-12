import crypto from 'crypto';
import dns from 'dns/promises';
import { domainToASCII } from 'url';

const DEFAULT_FRONTEND_URL = 'https://togetherus.in';
const RESEND_RATE_LIMIT_MS = 60 * 1000;

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  '10minutemail.net',
  '20minutemail.com',
  'dispostable.com',
  'emailondeck.com',
  'fakeinbox.com',
  'guerrillamail.com',
  'maildrop.cc',
  'mailinator.com',
  'mintemail.com',
  'sharklasers.com',
  'temp-mail.org',
  'tempmail.com',
  'throwawaymail.com',
  'yopmail.com',
]);

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function isLoopbackHost(hostname) {
  const normalizedHost = String(hostname || '').toLowerCase();
  return (
    normalizedHost === 'localhost' ||
    normalizedHost === '127.0.0.1' ||
    normalizedHost === '[::1]'
  );
}

function getPublicAppUrl() {
  const configuredUrl = String(process.env.FRONTEND_URL || '').trim();
  if (configuredUrl) {
    try {
      const parsed = new URL(configuredUrl);
      const isHttps = parsed.protocol === 'https:';
      const isLocalHttp = parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname);

      if (isHttps || isLocalHttp) {
        return configuredUrl.replace(/\/$/, '');
      }
    } catch {}
  }

  return DEFAULT_FRONTEND_URL;
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createTimedToken(minutesToExpire) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + minutesToExpire * 60 * 1000);
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt,
  };
}

export function getEmailVerificationWindowMs() {
  return 15 * 60 * 1000;
}

export function getPasswordResetWindowMs() {
  return 15 * 60 * 1000;
}

export function getResendRateLimitMs() {
  return RESEND_RATE_LIMIT_MS;
}

function isDisposableDomain(domain) {
  return Array.from(DISPOSABLE_EMAIL_DOMAINS).some((blockedDomain) => (
    domain === blockedDomain || domain.endsWith(`.${blockedDomain}`)
  ));
}

export async function validateEmailForSignup(rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!email) {
    return { ok: false, message: 'Email is required' };
  }

  if (email.length > 254) {
    return { ok: false, message: 'Email address is too long' };
  }

  const atIndex = email.lastIndexOf('@');
  if (atIndex <= 0 || atIndex !== email.indexOf('@') || atIndex === email.length - 1) {
    return { ok: false, message: 'Enter a valid email address' };
  }

  const localPart = email.slice(0, atIndex);
  const domainPart = email.slice(atIndex + 1);
  if (
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..')
  ) {
    return { ok: false, message: 'Enter a valid email address' };
  }

  const asciiDomain = domainToASCII(domainPart);
  if (!asciiDomain || asciiDomain.length > 253 || !asciiDomain.includes('.')) {
    return { ok: false, message: 'Enter a valid email address' };
  }

  const labels = asciiDomain.split('.');
  const labelsAreValid = labels.every((label) => (
    label &&
    label.length <= 63 &&
    !label.startsWith('-') &&
    !label.endsWith('-') &&
    /^[a-z0-9-]+$/i.test(label)
  ));
  if (!labelsAreValid) {
    return { ok: false, message: 'Enter a valid email address' };
  }

  const normalizedDomain = asciiDomain.toLowerCase();
  if (isDisposableDomain(normalizedDomain)) {
    return { ok: false, message: 'Disposable email addresses are not allowed' };
  }

  try {
    const records = await dns.resolveMx(normalizedDomain);
    if (!Array.isArray(records) || records.length === 0) {
      return { ok: false, message: 'Email domain cannot receive mail' };
    }
  } catch (error) {
    if (['ENOTFOUND', 'ENODATA', 'ENOTIMP', 'SERVFAIL', 'REFUSED'].includes(error?.code)) {
      return { ok: false, message: 'Email domain cannot receive mail' };
    }
    return { ok: false, message: 'Unable to verify email domain right now' };
  }

  return { ok: true, email };
}

export function buildVerificationUrl(token) {
  return `${getPublicAppUrl()}/verify-email?token=${encodeURIComponent(token)}`;
}

export function buildPasswordResetUrl(token) {
  return `${getPublicAppUrl()}/reset-password?token=${encodeURIComponent(token)}`;
}
