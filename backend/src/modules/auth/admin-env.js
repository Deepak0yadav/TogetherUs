import bcrypt from 'bcryptjs';
import { upsertUserById } from './service.js';

const ENV_ADMIN_USER_ID = '00000000-0000-0000-0000-000000000001';

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function readEnvValue(key) {
  return typeof process.env[key] === 'string' ? process.env[key].trim() : '';
}

export function getEnvAdminConfig() {
  return {
    email: normalizeEmail(readEnvValue('ADMIN_EMAIL')),
    password: readEnvValue('ADMIN_PASSWORD'),
    passwordHash: readEnvValue('ADMIN_PASSWORD_HASH'),
    name: readEnvValue('ADMIN_NAME') || 'Admin',
  };
}

export function isEnvAdminConfigured() {
  const config = getEnvAdminConfig();
  return Boolean(config.email && (config.password || config.passwordHash));
}

export async function verifyEnvAdminCredentials(email, password) {
  const config = getEnvAdminConfig();
  const normalizedEmail = normalizeEmail(email);
  const plainPassword = typeof password === 'string' ? password : '';

  if (!config.email || !plainPassword) return false;
  if (normalizedEmail !== config.email) return false;

  if (config.passwordHash) {
    return bcrypt.compare(plainPassword, config.passwordHash);
  }

  return plainPassword === config.password;
}

export function buildEnvAdminUser() {
  const config = getEnvAdminConfig();
  return {
    id: ENV_ADMIN_USER_ID,
    email: config.email,
    name: config.name,
    gender: null,
    password_hash: null,
    google_id: null,
    is_verified: true,
    token_version: 0,
    isAdmin: true,
  };
}

export async function ensureEnvAdminUser() {
  const config = getEnvAdminConfig();
  if (!config.email) {
    throw new Error('Admin email is not configured');
  }

  const user = await upsertUserById({
    id: ENV_ADMIN_USER_ID,
    email: config.email,
    name: config.name,
    gender: null,
    password_hash: null,
    google_id: null,
    is_verified: true,
  });

  return {
    ...user,
    isAdmin: true,
  };
}

export function isEnvAdminUserId(userId) {
  return userId === ENV_ADMIN_USER_ID;
}

export function isEnvAdminIdentity(user) {
  const config = getEnvAdminConfig();
  const email = normalizeEmail(user?.email);
  return Boolean(
    (user?.isAdmin || isEnvAdminUserId(user?.id)) &&
    config.email &&
    email === config.email
  );
}
