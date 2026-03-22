import { Server } from 'socket.io';
import { initRedis } from './db/redis.js';
import { getRedis } from './db/redis.js';
import { createAdapter } from '@socket.io/redis-adapter';
import { socketAuth } from './modules/auth/socket-auth.js';
import { registerRoomHandlers } from './modules/socket/room-handlers.js';
import { registerMovementHandlers } from './modules/socket/movement-handlers.js';
import { registerZoneHandlers } from './modules/socket/zone-handlers.js';
import { registerWatchHandlers } from './modules/socket/watch-handlers.js';
import { registerFocusHandlers } from './modules/socket/focus-handlers.js';
import { registerWebRTCHandlers } from './modules/socket/webrtc-handlers.js';
import { registerChatHandlers } from './modules/socket/chat-handlers.js';
import { registerWhiteboardHandlers } from './modules/socket/whiteboard-handlers.js';
import { registerAiHandlers } from './modules/socket/ai-handlers.js';
import { registerWatchTogetherHandlers } from './modules/watch-together/index.js';
import { registerMusicHandlers } from './modules/socket/music-handlers.js';
import { registerFeatureHandlers } from './modules/socket/feature-handlers.js';
import { registerArcadeHandlers } from './modules/socket/arcade-handlers.js';

let io;

function normalizeOrigin(value = '') {
  return String(value).trim().replace(/\/$/, '');
}

const configuredOrigins = [
  process.env.FRONTEND_URL,
  ...(process.env.FRONTEND_URLS || '').split(',').map((v) => v.trim()).filter(Boolean),
]
  .map(normalizeOrigin)
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (configuredOrigins.includes(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) return true;
  if (/^http:\/\/localhost:51\d{2}$/i.test(normalized)) return true;
  if (/^http:\/\/127\.0\.0\.1:51\d{2}$/i.test(normalized)) return true;
  return false;
}

export function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: (origin, cb) => {
        const allowed = isAllowedOrigin(origin);
        if (!allowed) console.warn('[socket] CORS rejected origin:', origin);
        cb(null, allowed);
      },
      credentials: true,
    },
    path: '/socket.io',
    maxHttpBufferSize: 5 * 1024 * 1024,
    maxHttpBufferSize: 5 * 1024 * 1024,
  });

  io.use(socketAuth);

  // Enable cross-instance socket event propagation in deployment.
  (async () => {
    try {
      await initRedis();
      const pubClient = getRedis();
      const subClient = pubClient.duplicate();
      io.adapter(createAdapter(pubClient, subClient));
      console.log('[socket] Redis adapter enabled for cross-instance broadcasting');
    } catch (error) {
      console.warn('[socket] Redis adapter disabled, falling back to single-instance mode:', error?.message || error);
    }
  })();

  io.on('connection', (socket) => {
    console.log('[socket] connected', {
      socketId: socket.id,
      userId: socket.user?.id,
      email: socket.user?.email,
      connectedClients: io.of('/').sockets.size,
    });
    console.log('[socket] connected', {
      socketId: socket.id,
      userId: socket.user?.id,
      email: socket.user?.email,
      connectedClients: io.of('/').sockets.size,
    });
    registerRoomHandlers(io, socket);
    registerMovementHandlers(io, socket);
    registerZoneHandlers(io, socket);
    registerWatchHandlers(io, socket);
    registerFocusHandlers(io, socket);
    registerWebRTCHandlers(io, socket);
    registerChatHandlers(io, socket);
    registerWhiteboardHandlers(io, socket);
    registerAiHandlers(io, socket);
    registerWatchTogetherHandlers(io, socket);
    registerMusicHandlers(io, socket);
    registerFeatureHandlers(io, socket);
    registerArcadeHandlers(io, socket);

    socket.on('disconnect', (reason) => {
      console.log('[socket] disconnected', {
        socketId: socket.id,
        userId: socket.user?.id,
        reason,
        connectedClients: io.of('/').sockets.size,
      });
    });
  });

  return io;
}

export function getIO() {
  return io;
}
