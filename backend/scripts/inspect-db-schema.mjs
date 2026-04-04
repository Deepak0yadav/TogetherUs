import 'dotenv/config';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

try {
  const rooms = await pool.query("select column_name, data_type from information_schema.columns where table_name='rooms' order by ordinal_position");
  const coupleMembers = await pool.query("select column_name, data_type from information_schema.columns where table_name='couple_members' order by ordinal_position");
  const users = await pool.query("select column_name, data_type from information_schema.columns where table_name='users' order by ordinal_position");

  console.log('rooms columns:', rooms.rows);
  console.log('couple_members columns:', coupleMembers.rows);
  console.log('users columns:', users.rows);
} catch (error) {
  console.error('DB inspection failed:', error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
