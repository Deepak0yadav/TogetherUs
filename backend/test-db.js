import { checkDb, pool } from './src/db/client.js';

try {
  await checkDb();
  console.log('PostgreSQL connection and UUID/interval checks passed.');
} catch (error) {
  console.error('Connection check failed', error.code || error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
