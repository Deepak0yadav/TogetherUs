import { getRedis, musicStateKey, lobbyMusicQueueKey } from '../../db/redis.js';

const QUEUE_MAX = 5;
const AUTO_PLAY_DELAY_MS = 350;

/**
 * Returns the lobby ID from a room name like "lobby:main-c0dcb5db", or null
 * if the socket is in a private/trial room instead of a lobby.
 */
function getLobbyId(roomName) {
  const m = String(roomName || '').match(/^lobby:(.+)$/);
  return m ? m[1] : null;
}

function normalizeSong(song) {
  return {
    videoId: String(song.videoId || ''),
    title: String(song.title || ''),
    channel: String(song.channel || ''),
    thumbnail: String(song.thumbnail || ''),
    duration: String(song.duration || ''),
  };
}

export function registerLobbyMusicHandlers(io, socket) {
  // ── Sync queue on join ────────────────────────────────────────────────────
  socket.on('lobby:music:queue:state', async (_, cb) => {
    try {
      const lobbyId = getLobbyId(socket.roomId);
      if (!lobbyId) return cb?.({ queue: [] });
      const raw = await getRedis().get(lobbyMusicQueueKey(lobbyId));
      cb?.({ queue: raw ? JSON.parse(raw) : [] });
    } catch (err) {
      cb?.({ queue: [], error: err.message });
    }
  });

  // ── Add a song to the shared queue ───────────────────────────────────────
  socket.on('lobby:music:queue:add', async ({ song } = {}, cb) => {
    try {
      const lobbyId = getLobbyId(socket.roomId);
      if (!lobbyId) return cb?.({ error: 'Not in a lobby room' });
      if (!song?.videoId || !song?.title) return cb?.({ error: 'Invalid song' });

      const redis = getRedis();
      const qKey = lobbyMusicQueueKey(lobbyId);
      const raw = await redis.get(qKey);
      const queue = raw ? JSON.parse(raw) : [];

      if (queue.length >= QUEUE_MAX) {
        return cb?.({ error: `Queue is full (max ${QUEUE_MAX} songs)`, full: true });
      }

      const normalized = normalizeSong(song);

      // If nothing is currently playing, start this track immediately instead of queuing
      const mKey = musicStateKey(socket.roomId);
      const mRaw = await redis.get(mKey);
      const musicState = mRaw ? JSON.parse(mRaw) : null;
      const hasTrack = Boolean(musicState?.trackUri);

      if (!hasTrack) {
        const state = {
          trackUri: normalized.videoId,
          trackMeta: normalized,
          isPlaying: true,
          position: 0,
          updatedAt: Date.now(),
        };
        await redis.set(mKey, JSON.stringify(state), 'EX', 3600);
        io.to(socket.roomId).emit('music:load', {
          trackUri: state.trackUri,
          trackMeta: state.trackMeta,
          userId: socket.user.id,
        });
        setTimeout(() => {
          io.to(socket.roomId).emit('music:play', {
            position: 0,
            updatedAt: Date.now(),
            userId: socket.user.id,
          });
        }, AUTO_PLAY_DELAY_MS);
        return cb?.({ ok: true, playing: true, queue });
      }

      const item = {
        id: `${Date.now()}-${String(socket.user.id).slice(-8)}`,
        ...normalized,
        addedBy: socket.user.id,
        addedByName: socket.user?.name || socket.user?.displayName || 'Someone',
        votes: 1,
        voters: [socket.user.id],
        addedAt: Date.now(),
      };

      queue.push(item);
      await redis.set(qKey, JSON.stringify(queue), 'EX', 3600);
      io.to(socket.roomId).emit('lobby:music:queue:updated', { queue });
      cb?.({ ok: true, queue });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // ── Remove a specific item from the queue (used by client auto-play) ────────
  socket.on('lobby:music:queue:pop', async ({ itemId } = {}, cb) => {
    try {
      const lobbyId = getLobbyId(socket.roomId);
      if (!lobbyId) return cb?.({ error: 'Not in a lobby room' });

      const redis = getRedis();
      const qKey = lobbyMusicQueueKey(lobbyId);
      const raw = await redis.get(qKey);
      if (!raw) return cb?.({ ok: true, queue: [] });

      const queue = JSON.parse(raw);
      const idx = queue.findIndex((q) => q.id === itemId);
      if (idx !== -1) {
        queue.splice(idx, 1);
        await redis.set(qKey, JSON.stringify(queue), 'EX', 3600);
        io.to(socket.roomId).emit('lobby:music:queue:updated', { queue });
      }
      cb?.({ ok: true, queue });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // ── Upvote a queued song (once per user) ─────────────────────────────────
  socket.on('lobby:music:queue:upvote', async ({ itemId } = {}, cb) => {
    try {
      const lobbyId = getLobbyId(socket.roomId);
      if (!lobbyId) return cb?.({ error: 'Not in a lobby room' });

      const redis = getRedis();
      const qKey = lobbyMusicQueueKey(lobbyId);
      const raw = await redis.get(qKey);
      if (!raw) return cb?.({ error: 'Queue is empty' });

      const queue = JSON.parse(raw);
      const item = queue.find((q) => q.id === itemId);
      if (!item) return cb?.({ error: 'Item not found' });
      if (item.voters.includes(socket.user.id)) {
        return cb?.({ error: 'Already voted', alreadyVoted: true });
      }

      item.votes += 1;
      item.voters.push(socket.user.id);

      await redis.set(qKey, JSON.stringify(queue), 'EX', 3600);
      io.to(socket.roomId).emit('lobby:music:queue:updated', { queue });
      cb?.({ ok: true, queue });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });
}
