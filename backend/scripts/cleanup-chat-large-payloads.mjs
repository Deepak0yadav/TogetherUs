import 'dotenv/config';
import { query, pool } from '../src/db/client.js';

async function main() {
  try {
    const before = await query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE attachment_data_url IS NOT NULL)::int AS with_attachment_data_url,
        COUNT(*) FILTER (WHERE encrypted_payload IS NOT NULL AND length(encrypted_payload::text) > 500000)::int AS huge_encrypted_payloads
      FROM chat_messages
    `);

    console.log('[cleanup] before:', before.rows[0]);

    const clearedAttachmentData = await query(`
      UPDATE chat_messages
      SET attachment_data_url = NULL
      WHERE attachment_data_url IS NOT NULL
      RETURNING id
    `);

    const clearedHugeEncrypted = await query(`
      UPDATE chat_messages
      SET encrypted_payload = NULL
      WHERE encrypted_payload IS NOT NULL
        AND length(encrypted_payload::text) > 500000
      RETURNING id
    `);

    const after = await query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE attachment_data_url IS NOT NULL)::int AS with_attachment_data_url,
        COUNT(*) FILTER (WHERE encrypted_payload IS NOT NULL AND length(encrypted_payload::text) > 500000)::int AS huge_encrypted_payloads
      FROM chat_messages
    `);

    console.log('[cleanup] cleared attachment_data_url rows:', clearedAttachmentData.rowCount);
    console.log('[cleanup] cleared huge encrypted_payload rows:', clearedHugeEncrypted.rowCount);
    console.log('[cleanup] after:', after.rows[0]);
  } catch (error) {
    console.error('[cleanup] failed:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
