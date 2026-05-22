import { getRedis, musicStateKey, lobbyMusicQueueKey } from '../../db/redis.js';
import ytsr from 'ytsr';

const AUTO_NEXT_LOCK_MS = 5000;
const AUTO_NEXT_PLAY_DELAY_MS = 350;
const TITLE_STOP_WORDS = new Set([
  'official',
  'video',
  'lyrical',
  'lyrics',
  'song',
  'full',
  'hd',
  '4k',
  'audio',
  'music',
  'version',
  'feat',
  'ft',
  'new',
  'latest',
]);

function parseDurationToSeconds(duration = '') {
  if (!duration || typeof duration !== 'string') return null;
  const parts = duration.split(':').map((part) => Number(part));
  if (parts.some((part) => Number.isNaN(part))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function normalizeText(value = '') {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeTitle(title = '') {
  return normalizeText(title)
    .split(' ')
    .filter((token) => token && token.length > 2 && !TITLE_STOP_WORDS.has(token));
}

function getCoreTokens(current = {}) {
  const titleTokens = tokenizeTitle(current.title || '');
  // Keep only the first few strongest title words as "do not repeat" markers.
  return titleTokens.slice(0, 3);
}

function getContextTokens(current = {}) {
  const titleTokens = tokenizeTitle(current.title || '');
  const channelTokens = tokenizeTitle(current.channel || '');
  // Keep context words after the likely main song token.
  const fromTitle = titleTokens.slice(1, 6);
  const merged = [...new Set([...fromTitle, ...channelTokens])];
  return merged.slice(0, 6);
}

function buildAutoNextQueries(current = {}) {
  const title = typeof current.title === 'string' ? current.title.trim() : '';
  const channel = typeof current.channel === 'string' ? current.channel.trim() : '';
  const coreTokens = getCoreTokens(current);
  const contextTokens = getContextTokens(current);
  const negative = coreTokens.length ? ` -${coreTokens.join(' -')}` : '';
  const queries = [];
  if (title && channel) {
    queries.push(`${title} ${channel} soundtrack${negative}`);
    queries.push(`${title} ${channel} playlist${negative}`);
  }
  if (channel) {
    queries.push(`${channel} hit songs${negative}`);
    queries.push(`${channel} songs playlist${negative}`);
  }
  if (contextTokens.length) {
    queries.push(`${contextTokens.join(' ')} songs${negative}`);
  }
  if (title && !coreTokens.length) {
    queries.push(`${title} similar songs`);
  }
  if (!queries.length) {
    queries.push(`hindi songs${negative}`);
  }
  return [...new Set(queries.map((query) => query.trim()).filter(Boolean))];
}

function isTooSimilarToCurrentTitle(candidateTitle, currentTitle) {
  const currentNorm = normalizeText(currentTitle);
  if (!currentNorm) return false;
  const candidateNorm = normalizeText(candidateTitle);
  if (!candidateNorm) return false;
  if (candidateNorm.includes(currentNorm)) return true;

  const currentTokens = tokenizeTitle(currentTitle);
  if (!currentTokens.length) return false;
  const candidateTokens = new Set(tokenizeTitle(candidateTitle));
  if (!candidateTokens.size) return false;
  const overlap = currentTokens.filter((token) => candidateTokens.has(token)).length;
  const overlapRatio = overlap / currentTokens.length;
  // Stronger duplicate guard: block if enough overlap words OR high overlap ratio.
  return overlap >= 2 || overlapRatio >= 0.4;
}

async function fetchNextTrack(current = {}) {
  const currentVideoId = typeof current.videoId === 'string' ? current.videoId : '';
  const coreTokens = getCoreTokens(current);
  const contextTokens = getContextTokens(current);
  const queries = buildAutoNextQueries(current);
  const mergedById = new Map();

  for (const query of queries) {
    const results = await ytsr(query, { limit: 25 });
    for (const item of results.items || []) {
      if (item?.type !== 'video' || !item?.id || item.id === currentVideoId) continue;
      if (isTooSimilarToCurrentTitle(item.title || '', current.title || '')) continue;
      if (!mergedById.has(item.id)) mergedById.set(item.id, item);
    }
  }

  const candidates = [...mergedById.values()]
    .map((video) => {
      const seconds = parseDurationToSeconds(video.duration || '');
      const durationScore = seconds == null ? 0 : seconds >= 120 && seconds <= 480 ? 3 : 1;
      const title = String(video.title || '').toLowerCase();
      const channel = String(video.author?.name || '').toLowerCase();
      const qualityBoost =
        title.includes('official') || title.includes('lyrical') || title.includes('video') ? 1 : 0;
      const tokenPenalty = coreTokens.some((token) => title.includes(token)) ? -8 : 2;
      const contextMatchCount = contextTokens.filter(
        (token) => title.includes(token) || channel.includes(token),
      ).length;
      const contextBoost = contextMatchCount > 0 ? contextMatchCount * 3 : -6;
      return {
        videoId: video.id,
        title: video.title || '',
        channel: video.author?.name || '',
        thumbnail: video.bestThumbnail?.url || video.thumbnails?.[0]?.url || '',
        duration: video.duration || '',
        contextMatchCount,
        score: durationScore + qualityBoost + tokenPenalty + contextBoost,
      };
    })
    .sort((a, b) => b.score - a.score);

  const strictCandidates = candidates.filter((c) => c.contextMatchCount > 0);
  if (strictCandidates[0]) return strictCandidates[0];
  if (candidates[0]) return candidates[0];

  const fallbackQuery =
    (typeof current.channel === 'string' && current.channel.trim())
      ? `${current.channel.trim()} songs`
      : (typeof current.title === 'string' && current.title.trim())
        ? `${current.title.trim()} songs`
        : 'hindi songs';
  const fallbackResults = await ytsr(fallbackQuery, { limit: 20 });
  const fallback = (fallbackResults.items || []).find(
    (item) => item?.type === 'video' && item?.id && item.id !== currentVideoId,
  );
  if (!fallback) return null;
  return {
    videoId: fallback.id,
    title: fallback.title || '',
    channel: fallback.author?.name || '',
    thumbnail: fallback.bestThumbnail?.url || fallback.thumbnails?.[0]?.url || '',
    duration: fallback.duration || '',
    score: 0,
  };
}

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

  socket.on('music:auto-next', async ({ current } = {}, cb) => {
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
      // For lobby rooms, check the shared queue first before falling back to recommendation.
      const lobbyMatch = String(socket.roomId).match(/^lobby:(.+)$/);
      if (lobbyMatch) {
        const qKey = lobbyMusicQueueKey(lobbyMatch[1]);
        const qRaw = await redis.get(qKey);
        if (qRaw) {
          const queue = JSON.parse(qRaw);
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
        }
      }

      const nextTrack = await fetchNextTrack(current || {});
      if (!nextTrack?.videoId) {
        return cb?.({ ok: false, error: 'No recommendation found' });
      }

      const key = musicStateKey(socket.roomId);
      const state = {
        trackUri: nextTrack.videoId,
        trackMeta: {
          videoId: nextTrack.videoId,
          title: nextTrack.title,
          channel: nextTrack.channel,
          thumbnail: nextTrack.thumbnail,
          duration: nextTrack.duration,
        },
        isPlaying: true,
        position: 0,
        updatedAt: Date.now(),
      };
      await redis.set(key, JSON.stringify(state), 'EX', 3600);

      io.to(socket.roomId).emit('music:load', {
        trackUri: state.trackUri,
        trackMeta: state.trackMeta,
        userId: socket.user.id,
        auto: true,
      });

      setTimeout(() => {
        io.to(socket.roomId).emit('music:play', {
          position: 0,
          updatedAt: Date.now(),
          userId: socket.user.id,
          auto: true,
        });
      }, AUTO_NEXT_PLAY_DELAY_MS);

      cb?.({ ok: true, next: state.trackMeta });
    } catch (_) {
      cb?.({ ok: false, error: 'Failed to fetch recommendation' });
    }
  });
}
