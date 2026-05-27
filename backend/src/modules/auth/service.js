import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../../db/client.js';

let usersSchemaReadyPromise = null;

async function ensureUsersAuthSchema() {
  if (!usersSchemaReadyPromise) {
    usersSchemaReadyPromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT,
          gender TEXT,
          password_hash TEXT,
          google_id TEXT UNIQUE,
          is_verified BOOLEAN NOT NULL DEFAULT FALSE,
          verification_token_hash TEXT,
          verification_expires_at TIMESTAMPTZ,
          verification_sent_at TIMESTAMPTZ,
          reset_token_hash TEXT,
          reset_expires_at TIMESTAMPTZ,
          reset_sent_at TIMESTAMPTZ,
          token_version INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token_hash TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_expires_at TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_sent_at TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_hash TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_expires_at TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_sent_at TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
        ALTER TABLE users ADD COLUMN IF NOT EXISTS selected_character_id TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS has_selected_character BOOLEAN NOT NULL DEFAULT FALSE;

        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1
            FROM pg_constraint
            WHERE conname = 'users_email_key'
          ) THEN
            ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email);
          END IF;
        END $$;

        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1
            FROM pg_constraint
            WHERE conname = 'users_google_id_key'
          ) THEN
            ALTER TABLE users ADD CONSTRAINT users_google_id_key UNIQUE (google_id);
          END IF;
        END $$;
      `);
    })().catch((error) => {
      usersSchemaReadyPromise = null;
      throw error;
    });
  }

  return usersSchemaReadyPromise;
}

function isRepairableUsersSchemaError(error) {
  return (
    error?.code === '42703' ||
    error?.code === '42P01' ||
    /column .* does not exist/i.test(error?.message || '') ||
    /relation "users" does not exist/i.test(error?.message || '')
  );
}

async function withUsersSchemaRepair(operation) {
  try {
    return await operation();
  } catch (error) {
    if (!isRepairableUsersSchemaError(error)) {
      throw error;
    }
    await ensureUsersAuthSchema();
    return operation();
  }
}

export async function createUser({ email, name, gender, password_hash, google_id }) {
  const id = uuidv4();
  await withUsersSchemaRepair(() => query(
    `INSERT INTO users (id, email, name, gender, password_hash, google_id, is_verified)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, email, name, gender ?? null, password_hash || null, google_id || null, Boolean(google_id)]
  ));
  return findUserById(id);
}

export async function findUserByEmail(email) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `SELECT id, email, name, gender, password_hash, google_id, is_verified,
            verification_token_hash, verification_expires_at, verification_sent_at,
            reset_token_hash, reset_expires_at, reset_sent_at,
            token_version, selected_character_id, has_selected_character
     FROM users
     WHERE email = $1`,
    [email]
  ));
  return rows[0];
}

export async function findUserByGoogleId(google_id) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `SELECT id, email, name, gender, password_hash, google_id, is_verified,
            verification_token_hash, verification_expires_at, verification_sent_at,
            reset_token_hash, reset_expires_at, reset_sent_at,
            token_version, selected_character_id, has_selected_character
     FROM users
     WHERE google_id = $1`,
    [google_id]
  ));
  return rows[0];
}

export async function findUserById(id) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `SELECT id, email, name, gender, password_hash, google_id, is_verified,
            verification_token_hash, verification_expires_at, verification_sent_at,
            reset_token_hash, reset_expires_at, reset_sent_at,
            token_version, selected_character_id, has_selected_character
     FROM users
     WHERE id = $1`,
    [id]
  ));
  return rows[0];
}

export async function findUserByVerificationTokenHash(tokenHash) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `SELECT id, email, name, gender, password_hash, google_id, is_verified,
            verification_token_hash, verification_expires_at, verification_sent_at,
            reset_token_hash, reset_expires_at, reset_sent_at,
            token_version, selected_character_id, has_selected_character
     FROM users
     WHERE verification_token_hash = $1`,
    [tokenHash]
  ));
  return rows[0];
}

export async function findUserByResetTokenHash(tokenHash) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `SELECT id, email, name, gender, password_hash, google_id, is_verified,
            verification_token_hash, verification_expires_at, verification_sent_at,
            reset_token_hash, reset_expires_at, reset_sent_at,
            token_version, selected_character_id, has_selected_character
     FROM users
     WHERE reset_token_hash = $1`,
    [tokenHash]
  ));
  return rows[0];
}

export async function linkGoogleId(userId, googleId) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET google_id = $2,
         is_verified = TRUE,
         verification_token_hash = NULL,
         verification_expires_at = NULL,
         verification_sent_at = NULL
     WHERE id = $1
     RETURNING id, email, name, gender, password_hash, google_id, is_verified, token_version`,
    [userId, googleId]
  ));
  return rows[0];
}

export async function updateUserPassword(userId, password_hash) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET password_hash = $2,
         reset_token_hash = NULL,
         reset_expires_at = NULL
     WHERE id = $1
     RETURNING id, email, name, gender, password_hash, google_id, is_verified, token_version`,
    [userId, password_hash]
  ));
  return rows[0];
}

export async function updateUserProfile(userId, { name, gender, selectedCharacterId }) {
  const hasCharacterId = selectedCharacterId !== undefined && selectedCharacterId !== null;
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET name = $2,
         gender = $3,
         selected_character_id = COALESCE($4, selected_character_id),
         has_selected_character = CASE WHEN $4 IS NOT NULL THEN TRUE ELSE has_selected_character END
     WHERE id = $1
     RETURNING id, email, name, gender, password_hash, google_id, is_verified, token_version,
               selected_character_id, has_selected_character`,
    [userId, name, gender ?? null, hasCharacterId ? selectedCharacterId : null]
  ));
  return rows[0];
}

export async function incrementTokenVersion(userId) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET token_version = COALESCE(token_version, 0) + 1
     WHERE id = $1
     RETURNING id, email, name, gender, password_hash, google_id, is_verified, token_version`,
    [userId]
  ));
  return rows[0];
}

export async function saveVerificationToken(userId, tokenHash, expiresAt) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET verification_token_hash = $2,
         verification_expires_at = $3,
         verification_sent_at = NOW()
     WHERE id = $1
     RETURNING id, email, name, gender, password_hash, google_id, is_verified,
               verification_token_hash, verification_expires_at, verification_sent_at,
               reset_token_hash, reset_expires_at, reset_sent_at, token_version`,
    [userId, tokenHash, expiresAt]
  ));
  return rows[0];
}

export async function markUserEmailVerified(userId) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET is_verified = TRUE,
         verification_token_hash = NULL,
         verification_expires_at = NULL,
         verification_sent_at = NULL
     WHERE id = $1
     RETURNING id, email, name, gender, password_hash, google_id, is_verified, token_version`,
    [userId]
  ));
  return rows[0];
}

export async function clearVerificationToken(userId) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET verification_token_hash = NULL,
         verification_expires_at = NULL
     WHERE id = $1
     RETURNING id, email, name, gender, is_verified`,
    [userId]
  ));
  return rows[0];
}

export async function saveResetToken(userId, tokenHash, expiresAt) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET reset_token_hash = $2,
         reset_expires_at = $3,
         reset_sent_at = NOW()
     WHERE id = $1
     RETURNING id, email, name, gender, password_hash, google_id, is_verified,
               verification_token_hash, verification_expires_at, verification_sent_at,
               reset_token_hash, reset_expires_at, reset_sent_at, token_version`,
    [userId, tokenHash, expiresAt]
  ));
  return rows[0];
}

export async function clearResetToken(userId) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET reset_token_hash = NULL,
         reset_expires_at = NULL
     WHERE id = $1
     RETURNING id, email, name, gender, is_verified`,
    [userId]
  ));
  return rows[0];
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

export async function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
}

export async function upsertUserById({ id, email, name, gender = null, password_hash = null, google_id = null, is_verified = true }) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `INSERT INTO users (id, email, name, gender, password_hash, google_id, is_verified)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       name = EXCLUDED.name,
       gender = EXCLUDED.gender,
       password_hash = EXCLUDED.password_hash,
       google_id = EXCLUDED.google_id,
       is_verified = EXCLUDED.is_verified
     RETURNING id, email, name, gender, password_hash, google_id, is_verified, token_version`,
    [id, email, name, gender, password_hash, google_id, is_verified]
  ));
  return rows[0];
}
