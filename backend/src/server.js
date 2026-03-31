import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../.env');
const envResult = dotenv.config({ path: envPath });

if (envResult.error) {
  // Fallback to default dotenv lookup for non-standard setups.
  dotenv.config();
}

const PORT = process.env.PORT || 4000;

async function start() {
  if (!process.env.GEMINI_API_KEY && !process.env.OPENROUTER_API_KEY && !process.env.OPENAI_API_KEY) {
    console.warn(
      `[backend] GEMINI_API_KEY / OPENROUTER_API_KEY / OPENAI_API_KEY is missing. AI chat will be unavailable. (loaded env path: ${envPath})`,
    );
  }

  const [{ app }, { initSocket }, { initDb }, { initRedis }] = await Promise.all([
    import('./app.js'),
    import('./socket.js'),
    import('./db/client.js'),
    import('./db/redis.js'),
  ]);

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt > 1) {
        await new Promise((r) => setTimeout(r, 2000));
      }
      await initDb();
      // Verify Redis
      try {
        await initRedis();
      } catch (redisErr) {
        console.error('[backend] Redis connection FAILED:', redisErr.message);
        console.error('[backend] Make sure Redis is running: docker-compose up -d redis');
      }
      break;
    } catch (err) {
      console.error(`[backend] DB connection failed (attempt ${attempt}/${maxAttempts}):`, err.message);
      if (attempt === maxAttempts) {
        console.error('[backend] Make sure Docker is running and Postgres is up: docker ps');
        console.error('[backend] Then: npm run docker:up  (or  docker-compose up -d )');
        throw err;
      }
    }
  }
  const server = http.createServer(app);
  initSocket(server);
  server.listen(PORT, () => {
    console.log(`TogetherOS backend listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
