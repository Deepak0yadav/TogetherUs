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
  const client = await pool.connect();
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
  } finally {
    client.release();
  }
}

export { pool };
export const query = (text, params) => pool.query(text, params);
