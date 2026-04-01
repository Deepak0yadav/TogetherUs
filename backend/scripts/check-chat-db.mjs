import 'dotenv/config';
import { query, pool } from '../src/db/client.js';

async function main() {
  try {
    const table = await query("select to_regclass('public.chat_messages') as table_name");

    const count = await query('select count(*)::int as total from chat_messages');

    const rows = await query(`
      select room_id, user_id, user_name, text, created_at
      from chat_messages
      order by created_at desc
      limit 5
    `);
  } catch (error) {
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
