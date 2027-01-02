import { migrateDb, pool } from './client.js';

try {
  await migrateDb();
} catch (error) {
  console.error('Database migration failed', error.code || error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
