import 'dotenv/config';
import { query, pool } from '../src/db/client.js';

async function main() {
  try {
    const table = await query("select to_regclass('public.chat_messages') as table_name");
    console.log('chat_messages table:', table.rows?.[0]?.table_name ?? null);

    const count = await query('select count(*)::int as total from chat_messages');
    console.log('chat_messages count:', count.rows?.[0]?.total ?? 0);

    const rows = await query(`
      select room_id, user_id, user_name, text, created_at
      from chat_messages
      order by created_at desc
      limit 5
    `);
    console.log('recent rows:', rows.rows);
  } catch (error) {
    console.error('db check error:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
