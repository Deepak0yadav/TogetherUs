import { getRedis, musicStateKey, lobbyMusicQueueKey, lobbyMusicSkipVotesKey } from '../../db/redis.js';

const AUTO_NEXT_LOCK_MS = 5000;
const AUTO_NEXT_PLAY_DELAY_MS = 350;

function defaultState() {
  return {
    trackUri: null,
    trackMeta: null,
    isPlaying: false,
    position: 0,
    updatedAt: Date.now(),
  };
}

export function registerMusicHandlers(io, socket) {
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

  socket.on('music:auto-next', async (_data, cb) => {
    if (!socket.roomId) return cb?.({ error: 'Not in a room' });
    const redis = getRedis();
    const lockKey = `room:${socket.roomId}:music:auto-next-lock`;
    const lockAcquired = await redis.set(
      lockKey,
      String(socket.user?.id || socket.id),
      'PX',
      AUTO_NEXT_LOCK_MS,
      'NX',
    );
    if (!lockAcquired) {
      return cb?.({ ok: false, skipped: true, reason: 'auto-next already in progress' });
    }

    try {
      // Only play from the shared queue — no auto-recommendations.
      const lobbyMatch = String(socket.roomId).match(/^lobby:(.+)$/);
      if (lobbyMatch) {
        const qKey = lobbyMusicQueueKey(lobbyMatch[1]);
        const qRaw = await redis.get(qKey);
        const queue = qRaw ? JSON.parse(qRaw) : [];

        if (queue.length > 0) {
          // Pick highest-voted item; break ties by earliest addedAt
          queue.sort((a, b) => b.votes - a.votes || a.addedAt - b.addedAt);
          const next = queue.shift();
          await redis.set(qKey, JSON.stringify(queue), 'EX', 3600);

          const key = musicStateKey(socket.roomId);
          const state = {
            trackUri: next.videoId,
            trackMeta: {
              videoId: next.videoId,
              title: next.title,
              channel: next.channel,
              thumbnail: next.thumbnail,
              duration: next.duration || '',
            },
            isPlaying: true,
            position: 0,
            updatedAt: Date.now(),
          };
          await redis.set(key, JSON.stringify(state), 'EX', 3600);
          await redis.del(lobbyMusicSkipVotesKey(socket.roomId));

          io.to(socket.roomId).emit('music:load', {
            trackUri: state.trackUri,
            trackMeta: state.trackMeta,
            userId: socket.user.id,
            auto: true,
          });
          io.to(socket.roomId).emit('lobby:music:queue:updated', { queue });

          setTimeout(() => {
            io.to(socket.roomId).emit('music:play', {
              position: 0,
              updatedAt: Date.now(),
              userId: socket.user.id,
              auto: true,
            });
          }, AUTO_NEXT_PLAY_DELAY_MS);

          return cb?.({ ok: true, next: state.trackMeta });
        }

        // Queue is empty — clear track from Redis so late-joining clients see
        // a clean slate (no stale paused song). Always write even if there was
        // no prior Redis key, so music:sync returns null for new joiners.
        const mKey = musicStateKey(socket.roomId);
        const mRaw = await redis.get(mKey);
        const mState = mRaw ? JSON.parse(mRaw) : {};
        mState.isPlaying = false;
        mState.trackUri = null;
        mState.trackMeta = null;
        mState.updatedAt = Date.now();
        await redis.set(mKey, JSON.stringify(mState), 'EX', 3600);
        // Emit music:load with null to all clients — this clears roomState.trackUri
        // everywhere, which hides the mini-player and shows "No music playing".
        // useMusicSync already handles music:load; no new client code needed.
        io.to(socket.roomId).emit('music:load', { trackUri: null, trackMeta: null, auto: true });
      }

      // Queue empty (or non-lobby room) — stop playback, no recommendation.
      return cb?.({ ok: false, done: true });
    } catch (_) {
      cb?.({ ok: false, error: 'auto-next failed' });
    }
  });
}
