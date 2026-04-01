import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;

async function test() {
      const client = new Client({
            connectionString: process.env.DATABASE_URL,
            connectionTimeoutMillis: 3000,
      });

      try {
            await client.connect();
            const res = await client.query('SELECT NOW()');
      } catch (err) {} finally {
            await client.end().catch(() => { });
            process.exit(0);
      }
}

test();
