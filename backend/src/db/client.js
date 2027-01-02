import dotenv from 'dotenv';
import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { postgresUrl } from './connection.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (process.env.DATABASE_URL === undefined) {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });
}

// Allow isolated tests to import and mock the pool without a configured server.
const connectionString = process.env.DATABASE_URL?.trim();
const pool = new Pool({
  connectionString: connectionString && postgresUrl(connectionString),
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  keepAlive: true,
});

// Do not crash process on idle client network hiccups.
pool.on('error', () => {});

function requireDatabaseUrl() {
  if (!connectionString) throw new Error('Set DATABASE_URL in backend/.env or the environment.');
}

export async function checkDb() {
  requireDatabaseUrl();
  // Read-only preflight for the UUID defaults and interval expressions in schema.sql.
  await pool.query('SELECT gen_random_uuid(), make_interval(secs => $1::double precision)', [1]);
}

export async function migrateDb(client = pool) {
  requireDatabaseUrl();
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await client.query(schema);
}

export async function initDb() {
  requireDatabaseUrl();
  const maxInitAttempts = 3;
  let lastError = null;

  for (let attempt = 1; attempt <= maxInitAttempts; attempt++) {
    const client = await pool.connect();
    let clientError = null;
    const onClientError = (err) => {
      clientError = err;
    };
    client.on('error', onClientError);

    try {
      await client.query('SELECT 1');

      // Auto-apply schema so fresh environments have required tables.
      await migrateDb(client);

      await client.query('SELECT id FROM chat_messages LIMIT 0');

      if (clientError) {
        throw clientError;
      }

      return;
    } catch (error) {
      lastError = error;
      const isRetryable =
        error?.code === 'ECONNRESET' ||
        error?.code === '57P01' ||
        error?.code === '08006' ||
        error?.code === '08001' ||
        error?.code === 'ETIMEDOUT';

      if (!isRetryable || attempt === maxInitAttempts) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
    } finally {
      client.off('error', onClientError);
      client.release();
    }
  }

  if (lastError) throw lastError;
}

export { pool };
export const query = (text, params) => pool.query(text, params);
