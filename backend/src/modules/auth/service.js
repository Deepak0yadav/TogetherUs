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
          password_hash TEXT,
          google_id TEXT UNIQUE,
          token_version INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );

        ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id TEXT;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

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

export async function createUser({ email, name, password_hash, google_id }) {
  const id = uuidv4();
  await withUsersSchemaRepair(() => query(
    `INSERT INTO users (id, email, name, password_hash, google_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, email, name, password_hash || null, google_id || null]
  ));
  return { id, email, name };
}

export async function findUserByEmail(email) {
  const { rows } = await withUsersSchemaRepair(() => query(
    'SELECT id, email, name, password_hash, google_id, token_version FROM users WHERE email = $1',
    [email]
  ));
  return rows[0];
}

export async function findUserByGoogleId(google_id) {
  const { rows } = await withUsersSchemaRepair(() => query(
    'SELECT id, email, name FROM users WHERE google_id = $1',
    [google_id]
  ));
  return rows[0];
}

export async function findUserById(id) {
  const { rows } = await withUsersSchemaRepair(() => query(
    'SELECT id, email, name, password_hash, google_id, token_version FROM users WHERE id = $1',
    [id]
  ));
  return rows[0];
}

export async function linkGoogleId(userId, googleId) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET google_id = $2
     WHERE id = $1
     RETURNING id, email, name, password_hash, google_id, token_version`,
    [userId, googleId]
  ));
  return rows[0];
}

export async function updateUserPassword(userId, password_hash) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET password_hash = $2
     WHERE id = $1
     RETURNING id, email, name, password_hash, google_id, token_version`,
    [userId, password_hash]
  ));
  return rows[0];
}

export async function updateUserName(userId, name) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET name = $2
     WHERE id = $1
     RETURNING id, email, name, password_hash, google_id, token_version`,
    [userId, name]
  ));
  return rows[0];
}

export async function incrementTokenVersion(userId) {
  const { rows } = await withUsersSchemaRepair(() => query(
    `UPDATE users
     SET token_version = COALESCE(token_version, 0) + 1
     WHERE id = $1
     RETURNING id, email, name, password_hash, google_id, token_version`,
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
