import { expireInactiveLobbies } from './public-lobby.service.js';

const EXPIRY_CHECK_INTERVAL_MS = 30 * 1000; // 30 seconds

let workerInterval = null;
let isRunning = false;

/**
 * Start the lobby expiry worker
 */
export function startLobbyExpiryWorker() {
      if (isRunning) {
            console.log('[lobby-expiry-worker] Already running');
            return;
      }

      isRunning = true;
      console.log('[lobby-expiry-worker] Starting lobby expiry worker');

      // Run immediately on start
      runExpiryCheck();

      // Then run periodically
      workerInterval = setInterval(() => {
            runExpiryCheck();
      }, EXPIRY_CHECK_INTERVAL_MS);

      // Prevent the interval from keeping the process alive
      if (workerInterval.unref) {
            workerInterval.unref();
      }
}

/**
 * Stop the lobby expiry worker
 */
export function stopLobbyExpiryWorker() {
      if (workerInterval) {
            clearInterval(workerInterval);
            workerInterval = null;
      }
      isRunning = false;
      console.log('[lobby-expiry-worker] Stopped lobby expiry worker');
}

/**
 * Run a single expiry check
 */
async function runExpiryCheck() {
      try {
            const expiredCount = await expireInactiveLobbies();

            if (expiredCount.system > 0 || expiredCount.user > 0) {
                  console.log(
                        `[lobby-expiry-worker] Expired ${expiredCount.system} system lobbies and ${expiredCount.user} user lobbies`
                  );
                  // Dynamic import avoids circular dep (socket.js imports this module)
                  import('../../socket.js').then(({ getIO }) => {
                        getIO()?.emit('lobby:directory_update', {});
                  }).catch(() => {});
            }
      } catch (err) {
            console.error('[lobby-expiry-worker] Error during expiry check:', err);
      }
}
