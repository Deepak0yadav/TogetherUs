import { getRedis, musicStateKey } from '../../db/redis.js';

function defaultState() {
  return {
    trackUri: null,
    trackMeta: null,
    isPlaying: false,
    position: 0,
    updatedAt: Date.now(),
  };
}

export function registerMusicHandlers(_io, socket) {
  // Load a Spotify track into the room (broadcast to OTHERS — sender handles locally)
  socket.on('music:load', async ({ trackUri, trackMeta }) => {
    if (!socket.roomId || !trackUri) return;
    const normalizedMeta =
      trackMeta && typeof trackMeta === 'object'
        ? {
            videoId: typeof trackMeta.videoId === 'string' ? trackMeta.videoId : trackUri,
            title: typeof trackMeta.title === 'string' ? trackMeta.title : '',
            channel: typeof trackMeta.channel === 'string' ? trackMeta.channel : '',
            thumbnail: typeof trackMeta.thumbnail === 'string' ? trackMeta.thumbnail : '',
          }
        : null;
    const state = {
      trackUri,
      trackMeta: normalizedMeta,
      isPlaying: false,
      position: 0,
      updatedAt: Date.now(),
    };
    await getRedis().set(musicStateKey(socket.roomId), JSON.stringify(state), 'EX', 3600);
    socket.to(socket.roomId).emit('music:load', { trackUri, trackMeta: normalizedMeta, userId: socket.user.id });
  });

  // Play — position is in milliseconds (Spotify)
  socket.on('music:play', async ({ position }) => {
    if (!socket.roomId) return;
    const redis = getRedis();
    const key = musicStateKey(socket.roomId);
    const raw = await redis.get(key);
    const state = raw ? JSON.parse(raw) : defaultState();
    const updatedAt = Date.now();
    Object.assign(state, { isPlaying: true, position, updatedAt });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    // Include updatedAt so receivers can do latency correction
    socket.to(socket.roomId).emit('music:play', { position, updatedAt, userId: socket.user.id });
  });

  socket.on('music:pause', async ({ position }) => {
    if (!socket.roomId) return;
    const redis = getRedis();
    const key = musicStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);
    Object.assign(state, { isPlaying: false, position, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    socket.to(socket.roomId).emit('music:pause', { position, userId: socket.user.id });
  });

  socket.on('music:seek', async ({ position }) => {
    if (!socket.roomId) return;
    const redis = getRedis();
    const key = musicStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);
    Object.assign(state, { position, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    socket.to(socket.roomId).emit('music:seek', { position, userId: socket.user.id });
  });

  // Open — one user opened the music player; tell the other to open theirs
  socket.on('music:open', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('music:open');
  });

  // Close — one user closed the music player; tell the other to close theirs
  socket.on('music:close', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('music:close');
  });

  // Sync — called on join to hydrate state
  socket.on('music:sync', async (_, cb) => {
    if (!socket.roomId) return cb?.({ error: 'Not in a room' });
    const raw = await getRedis().get(musicStateKey(socket.roomId));
    cb?.(raw ? JSON.parse(raw) : null);
  });
}
