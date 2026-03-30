import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({
  connectionString,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  keepAlive: true,
});

// Do not crash process on idle client network hiccups.
pool.on('error', (err) => {
  console.error('[backend] Postgres pool error:', err?.message || err);
});

function getDbHostForLog() {
  try {
    const u = new URL(connectionString || '');
    return `${u.hostname}:${u.port || '5432'}`;
  } catch {
    return '(check DATABASE_URL)';
  }
}

export async function initDb() {
  const hostForLog = getDbHostForLog();
  console.log(`[backend] Connecting to Postgres at ${hostForLog}...`);
  const maxInitAttempts = 3;
  let lastError = null;

  for (let attempt = 1; attempt <= maxInitAttempts; attempt++) {
    const client = await pool.connect();
    let clientError = null;
    const onClientError = (err) => {
      clientError = err;
      console.error('[backend] Postgres client error:', err?.message || err);
    };
    client.on('error', onClientError);

    try {
      await client.query('SELECT 1');

      // Auto-apply schema so fresh environments have required tables.
      const schemaPath = path.join(__dirname, 'schema.sql');
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await client.query(schemaSql);

      // Verify chat_messages table exists and is writable
      const tableCheck = await client.query(
        "SELECT to_regclass('public.chat_messages')::text as tbl"
      );
      if (!tableCheck.rows?.[0]?.tbl) {
        console.warn('[backend] chat_messages table missing — chat persistence will fail');
      }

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

      console.warn(
        `[backend] initDb attempt ${attempt}/${maxInitAttempts} failed:`,
        error?.message || error,
      );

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
