import { getRedis, musicStateKey, lobbyMusicQueueKey, lobbyMusicSkipVotesKey } from '../../db/redis.js';

const QUEUE_MAX = 5;
const AUTO_PLAY_DELAY_MS = 350;

/**
 * Returns the socket.io room name for the lobby this socket is in, or null.
 *
 * Prefers socket.lobbyRoomName (set exclusively by lobby:join / leaveLobby and
 * never overwritten by trial-room-handlers) over socket.roomId, which is a
 * shared field that trial-room-handlers clobber with "trial:<id>" while the
 * user is in a trial room and reset to null on trial:leave.
 */
function resolveLobbyRoom(socket) {
  if (socket.lobbyRoomName) return socket.lobbyRoomName;
  const rid = String(socket.roomId || '');
  return rid.startsWith('lobby:') ? rid : null;
}

/**
 * Extracts the lobby ID from a room name like "lobby:11f1221ec8a1", or null
 * if the room name is not a lobby room.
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
      const lobbyRoom = resolveLobbyRoom(socket);
      const lobbyId = getLobbyId(lobbyRoom);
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
      const lobbyRoom = resolveLobbyRoom(socket);
      const lobbyId = getLobbyId(lobbyRoom);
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
      const mKey = musicStateKey(lobbyRoom);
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
        io.to(lobbyRoom).emit('music:load', {
          trackUri: state.trackUri,
          trackMeta: state.trackMeta,
          userId: socket.user.id,
        });
        setTimeout(() => {
          io.to(lobbyRoom).emit('music:play', {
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
      io.to(lobbyRoom).emit('lobby:music:queue:updated', { queue });
      cb?.({ ok: true, queue });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // ── Remove a specific item from the queue (used by client auto-play) ────────
  socket.on('lobby:music:queue:pop', async ({ itemId } = {}, cb) => {
    try {
      const lobbyRoom = resolveLobbyRoom(socket);
      const lobbyId = getLobbyId(lobbyRoom);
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
        io.to(lobbyRoom).emit('lobby:music:queue:updated', { queue });
      }
      cb?.({ ok: true, queue });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // ── Upvote a queued song (once per user) ─────────────────────────────────
  socket.on('lobby:music:queue:upvote', async ({ itemId } = {}, cb) => {
    try {
      const lobbyRoom = resolveLobbyRoom(socket);
      const lobbyId = getLobbyId(lobbyRoom);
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
      io.to(lobbyRoom).emit('lobby:music:queue:updated', { queue });
      cb?.({ ok: true, queue });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // ── Sync skip-vote state on join ──────────────────────────────────────────
  socket.on('lobby:music:skip:state', async (_, cb) => {
    try {
      const lobbyRoom = resolveLobbyRoom(socket);
      if (!lobbyRoom) return cb?.({ votes: 0, voters: [], needed: 1, trackUri: null });
      const redis = getRedis();
      const [mRaw, sRaw] = await Promise.all([
        redis.get(musicStateKey(lobbyRoom)),
        redis.get(lobbyMusicSkipVotesKey(lobbyRoom)),
      ]);
      const musicState = mRaw ? JSON.parse(mRaw) : null;
      const totalCount = io.sockets.adapter.rooms.get(lobbyRoom)?.size || 1;
      const needed = Math.floor(totalCount / 2) + 1;
      if (!musicState?.trackUri) return cb?.({ votes: 0, voters: [], needed, trackUri: null });
      if (!sRaw) return cb?.({ votes: 0, voters: [], needed, trackUri: musicState.trackUri });
      const skipState = JSON.parse(sRaw);
      if (skipState.trackUri !== musicState.trackUri) {
        return cb?.({ votes: 0, voters: [], needed, trackUri: musicState.trackUri });
      }
      cb?.({ votes: skipState.voters.length, voters: skipState.voters, needed, trackUri: musicState.trackUri });
    } catch (err) {
      cb?.({ votes: 0, voters: [], needed: 1, error: err.message });
    }
  });

  // ── Vote to skip the currently playing song ───────────────────────────────
  socket.on('lobby:music:skip:vote', async (_, cb) => {
    try {
      const lobbyRoom = resolveLobbyRoom(socket);
      const lobbyId = getLobbyId(lobbyRoom);
      if (!lobbyId) return cb?.({ error: 'Not in a lobby room' });

      const redis = getRedis();
      const mRaw = await redis.get(musicStateKey(lobbyRoom));
      const musicState = mRaw ? JSON.parse(mRaw) : null;
      if (!musicState?.trackUri || !musicState?.isPlaying) {
        return cb?.({ error: 'No song is currently playing' });
      }

      const skipKey = lobbyMusicSkipVotesKey(lobbyRoom);
      const sRaw = await redis.get(skipKey);
      let skipState = sRaw ? JSON.parse(sRaw) : { trackUri: musicState.trackUri, voters: [] };

      // Reset if a new track started since votes were cast
      if (skipState.trackUri !== musicState.trackUri) {
        skipState = { trackUri: musicState.trackUri, voters: [] };
      }

      if (skipState.voters.includes(socket.user.id)) {
        return cb?.({ error: 'Already voted', alreadyVoted: true });
      }

      skipState.voters.push(socket.user.id);
      await redis.set(skipKey, JSON.stringify(skipState), 'EX', 3600);

      const totalCount = io.sockets.adapter.rooms.get(lobbyRoom)?.size || 1;
      const needed = Math.floor(totalCount / 2) + 1;
      const votes = skipState.voters.length;

      io.to(lobbyRoom).emit('lobby:music:skip:updated', {
        trackUri: musicState.trackUri,
        votes,
        voters: skipState.voters,
        needed,
        totalCount,
      });

      if (votes >= needed) {
        // Clear skip votes before loading next track
        await redis.del(skipKey);

        const qKey = lobbyMusicQueueKey(lobbyId);
        const qRaw = await redis.get(qKey);
        const queue = qRaw ? JSON.parse(qRaw) : [];

        if (queue.length > 0) {
          queue.sort((a, b) => b.votes - a.votes || a.addedAt - b.addedAt);
          const next = queue.shift();
          await redis.set(qKey, JSON.stringify(queue), 'EX', 3600);

          const state = {
            trackUri: next.videoId,
            trackMeta: { videoId: next.videoId, title: next.title, channel: next.channel, thumbnail: next.thumbnail, duration: next.duration || '' },
            isPlaying: true,
            position: 0,
            updatedAt: Date.now(),
          };
          await redis.set(musicStateKey(lobbyRoom), JSON.stringify(state), 'EX', 3600);

          io.to(lobbyRoom).emit('music:load', { trackUri: state.trackUri, trackMeta: state.trackMeta, userId: socket.user.id, skipped: true });
          io.to(lobbyRoom).emit('lobby:music:queue:updated', { queue });
          setTimeout(() => {
            io.to(lobbyRoom).emit('music:play', { position: 0, updatedAt: Date.now(), userId: socket.user.id, skipped: true });
          }, AUTO_PLAY_DELAY_MS);
        } else {
          // Queue empty — stop playback
          const mKey = musicStateKey(lobbyRoom);
          const currentMRaw = await redis.get(mKey);
          if (currentMRaw) {
            const mState = JSON.parse(currentMRaw);
            mState.isPlaying = false;
            mState.trackUri = null;
            mState.trackMeta = null;
            await redis.set(mKey, JSON.stringify(mState), 'EX', 3600);
          }
          io.to(lobbyRoom).emit('music:load', { trackUri: null, trackMeta: null, skipped: true });
        }

        return cb?.({ ok: true, skipped: true, votes, needed });
      }

      cb?.({ ok: true, votes, needed, totalCount });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });
}
