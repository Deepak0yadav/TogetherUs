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

const PORT = process.env.PORT || 4001;

async function start() {
  if (!process.env.GEMINI_API_KEY && !process.env.OPENROUTER_API_KEY && !process.env.OPENAI_API_KEY) {}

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
      } catch (redisErr) {}
      break;
    } catch (err) {
      if (attempt === maxAttempts) {
        throw err;
      }
    }
  }
  const server = http.createServer(app);
  initSocket(server);

  // Start polling worker for time-based event reminders (24h / 1h / 10m)
  const { startNotificationWorker } = await import('./modules/public-room/notification-worker.js');
  startNotificationWorker();

  server.listen(PORT, () => {});
}

start().catch((err) => {
  console.error("STARTUP ERROR:", err);
  process.exit(1);
});
