import { getRedis, musicStateKey, lobbyMusicQueueKey, lobbyMusicSkipVotesKey } from '../../db/redis.js';

const AUTO_NEXT_LOCK_MS = 5000;
const AUTO_NEXT_PLAY_DELAY_MS = 350;

const DEBUG = process.env.MUSIC_DEBUG === '1';
function dbg(...args) {
  if (DEBUG) console.debug('[music]', ...args);
}

/**
 * Returns the authoritative socket.io room for music operations.
 * Prefers socket.lobbyRoomName (set by lobby:join, never overwritten by trial
 * room handlers) over socket.roomId, which trial-room-handlers clobber to
 * "trial:<id>" and reset to null on exit.
 */
function resolveRoom(socket) {
  if (socket.lobbyRoomName) return socket.lobbyRoomName;
  const rid = String(socket.roomId || '');
  return rid || null;
}

function defaultState(revision) {
  return {
    trackUri: null,
    trackMeta: null,
    isPlaying: false,
    position: 0,
    updatedAt: revision,
    revision,
  };
}

export function registerMusicHandlers(io, socket) {
  // Load a track.
  // Lobby rooms: broadcast to entire room (io.to) so sender gets canonical echo.
  // Private rooms: broadcast to others only (socket.to) — sender updates locally.
  socket.on('music:load', async ({ trackUri, trackMeta }) => {
    const room = resolveRoom(socket);
    if (!room || !trackUri) return;
    const normalizedMeta =
      trackMeta && typeof trackMeta === 'object'
        ? {
            videoId: typeof trackMeta.videoId === 'string' ? trackMeta.videoId : trackUri,
            title: typeof trackMeta.title === 'string' ? trackMeta.title : '',
            channel: typeof trackMeta.channel === 'string' ? trackMeta.channel : '',
            thumbnail: typeof trackMeta.thumbnail === 'string' ? trackMeta.thumbnail : '',
          }
        : null;
    const revision = Date.now();
    const state = { trackUri, trackMeta: normalizedMeta, isPlaying: false, position: 0, updatedAt: revision, revision };
    await getRedis().set(musicStateKey(room), JSON.stringify(state), 'EX', 3600);
    dbg('load', room, trackUri, revision);
    const isLobby = room.startsWith('lobby:');
    const payload = { trackUri, trackMeta: normalizedMeta, userId: socket.user.id, revision, updatedAt: revision };
    if (isLobby) {
      io.to(room).emit('music:load', payload);
    } else {
      socket.to(room).emit('music:load', payload);
    }
  });

  // Play — position in milliseconds.
  socket.on('music:play', async ({ position }) => {
    const room = resolveRoom(socket);
    if (!room) return;
    const redis = getRedis();
    const key = musicStateKey(room);
    const raw = await redis.get(key);
    const revision = Date.now();
    const state = raw ? JSON.parse(raw) : defaultState(revision);
    Object.assign(state, { isPlaying: true, position, updatedAt: revision, revision });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    dbg('play', room, position, revision);
    const isLobby = room.startsWith('lobby:');
    const payload = { position, updatedAt: revision, revision, userId: socket.user.id };
    if (isLobby) {
      io.to(room).emit('music:play', payload);
    } else {
      socket.to(room).emit('music:play', payload);
    }
  });

  socket.on('music:pause', async ({ position }) => {
    const room = resolveRoom(socket);
    if (!room) return;
    const redis = getRedis();
    const key = musicStateKey(room);
    const raw = await redis.get(key);
    if (!raw) return;
    const revision = Date.now();
    const state = JSON.parse(raw);
    Object.assign(state, { isPlaying: false, position, updatedAt: revision, revision });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    dbg('pause', room, position, revision);
    const isLobby = room.startsWith('lobby:');
    const payload = { position, updatedAt: revision, revision, userId: socket.user.id };
    if (isLobby) {
      io.to(room).emit('music:pause', payload);
    } else {
      socket.to(room).emit('music:pause', payload);
    }
  });

  socket.on('music:seek', async ({ position }) => {
    const room = resolveRoom(socket);
    if (!room) return;
    const redis = getRedis();
    const key = musicStateKey(room);
    const raw = await redis.get(key);
    if (!raw) return;
    const revision = Date.now();
    const state = JSON.parse(raw);
    Object.assign(state, { position, updatedAt: revision, revision });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    dbg('seek', room, position, revision);
    const isLobby = room.startsWith('lobby:');
    const payload = { position, updatedAt: revision, revision, userId: socket.user.id };
    if (isLobby) {
      io.to(room).emit('music:seek', payload);
    } else {
      socket.to(room).emit('music:seek', payload);
    }
  });

  socket.on('music:open', () => {
    const room = resolveRoom(socket);
    if (!room) return;
    socket.to(room).emit('music:open');
  });

  socket.on('music:close', () => {
    const room = resolveRoom(socket);
    if (!room) return;
    socket.to(room).emit('music:close');
  });

  // Sync — called on join / reconnect to hydrate full state.
  socket.on('music:sync', async (_, cb) => {
    const room = resolveRoom(socket);
    if (!room) return cb?.({ error: 'Not in a room' });
    const raw = await getRedis().get(musicStateKey(room));
    const state = raw ? JSON.parse(raw) : null;
    dbg('sync', room, state?.trackUri, state?.revision);
    cb?.(state);
  });

  socket.on('music:auto-next', async (_data, cb) => {
    const room = resolveRoom(socket);
    if (!room) return cb?.({ error: 'Not in a room' });
    const redis = getRedis();
    const lockKey = `room:${room}:music:auto-next-lock`;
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
      const lobbyMatch = String(room).match(/^lobby:(.+)$/);
      if (lobbyMatch) {
        const qKey = lobbyMusicQueueKey(lobbyMatch[1]);
        const qRaw = await redis.get(qKey);
        const queue = qRaw ? JSON.parse(qRaw) : [];

        if (queue.length > 0) {
          queue.sort((a, b) => b.votes - a.votes || a.addedAt - b.addedAt);
          const next = queue.shift();
          await redis.set(qKey, JSON.stringify(queue), 'EX', 3600);

          const revision = Date.now();
          const key = musicStateKey(room);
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
            updatedAt: revision,
            revision,
          };
          await redis.set(key, JSON.stringify(state), 'EX', 3600);
          await redis.del(lobbyMusicSkipVotesKey(room));

          dbg('auto-next load', room, state.trackUri, revision);
          io.to(room).emit('music:load', {
            trackUri: state.trackUri,
            trackMeta: state.trackMeta,
            userId: socket.user.id,
            auto: true,
            revision,
            updatedAt: revision,
          });
          io.to(room).emit('lobby:music:queue:updated', { queue });

          const playRevision = revision + AUTO_NEXT_PLAY_DELAY_MS;
          setTimeout(() => {
            io.to(room).emit('music:play', {
              position: 0,
              updatedAt: playRevision,
              revision: playRevision,
              userId: socket.user.id,
              auto: true,
            });
          }, AUTO_NEXT_PLAY_DELAY_MS);

          return cb?.({ ok: true, next: state.trackMeta });
        }

        // Queue empty — clear track state so late joiners see a clean slate.
        const mKey = musicStateKey(room);
        const mRaw = await redis.get(mKey);
        const revision = Date.now();
        const mState = mRaw ? JSON.parse(mRaw) : {};
        Object.assign(mState, { isPlaying: false, trackUri: null, trackMeta: null, updatedAt: revision, revision });
        await redis.set(mKey, JSON.stringify(mState), 'EX', 3600);
        io.to(room).emit('music:load', { trackUri: null, trackMeta: null, auto: true, revision, updatedAt: revision });
      }

      return cb?.({ ok: false, done: true });
    } catch (_) {
      cb?.({ ok: false, error: 'auto-next failed' });
    }
  });
}
