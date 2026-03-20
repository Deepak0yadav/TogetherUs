import { Server } from 'socket.io';
import { initRedis } from './db/redis.js';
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

let io;

export function initSocket(server) {
  const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';
  io = new Server(server, {
    cors: {
      origin: (origin, cb) => {
        const allowed = !origin || origin === allowedOrigin ||
          /^http:\/\/localhost:51\d{2}$/.test(origin) ||
          /^http:\/\/127\.0\.0\.1:51\d{2}$/.test(origin);
        if (!allowed) console.warn('[socket] CORS rejected origin:', origin);
        cb(null, allowed);
      },
      credentials: true,
    },
    path: '/socket.io',
    maxHttpBufferSize: 5 * 1024 * 1024,
  });

  io.use(socketAuth);

  io.on('connection', (socket) => {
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
