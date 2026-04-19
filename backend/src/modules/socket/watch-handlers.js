import { getRedis, watchStateKey, watchTabKey } from '../../db/redis.js';
import ytsr from 'ytsr';

const DEBOUNCE_MS = 150;
const lastEventByRoom = new Map();
const DESKTOP_ONLY_WATCH_PROVIDERS = new Set(['netmirror', 'hotstar', 'prime', 'netflix']);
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

function normalizeWatchProvider(value) {
  if (value === 'youtube') return 'youtube';
  if (value === 'hotstar') return 'hotstar';
  if (value === 'prime') return 'prime';
  if (value === 'netflix') return 'netflix';
  return 'netmirror';
}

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

function buildAutoNextQueries(current = {}) {
  const title = typeof current.title === 'string' ? current.title.trim() : '';
  const channel = typeof current.channel === 'string' ? current.channel.trim() : '';
  const queries = [];

  if (channel) {
    queries.push(`${channel} hit songs`);
    queries.push(`${channel} songs playlist`);
  }
  if (title && channel) {
    queries.push(`${title} ${channel}`);
  }
  if (title) {
    queries.push(`${title} similar songs`);
  }
  queries.push('latest hindi songs');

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
  return overlapRatio >= 0.6;
}

async function fetchNextTrack(current = {}) {
  const currentVideoId = typeof current.videoId === 'string' ? current.videoId : '';
  const queries = buildAutoNextQueries(current);
  const mergedById = new Map();

  for (const query of queries) {
    const results = await ytsr(query, { limit: 25 });
    for (const item of results.items || []) {
      if (item?.type !== 'video' || !item?.id || item.id === currentVideoId) continue;
      if (isTooSimilarToCurrentTitle(item.title || '', current.title || '')) continue;
      if (!mergedById.has(item.id)) {
        mergedById.set(item.id, item);
      }
    }
  }

  const candidates = [...mergedById.values()]
    .map((video) => {
      const seconds = parseDurationToSeconds(video.duration || '');
      const durationScore = seconds == null ? 0 : seconds >= 120 && seconds <= 480 ? 3 : 1;
      const title = String(video.title || '').toLowerCase();
      const qualityBoost =
        title.includes('official') || title.includes('lyrical') || title.includes('video') ? 1 : 0;
      const diversityBoost = isTooSimilarToCurrentTitle(video.title || '', current.title || '') ? -10 : 2;
      return {
        videoId: video.id,
        title: video.title || '',
        channel: video.author?.name || '',
        thumbnail: video.bestThumbnail?.url || video.thumbnails?.[0]?.url || '',
        duration: video.duration || '',
        score: durationScore + qualityBoost + diversityBoost,
      };
    })
    .sort((a, b) => b.score - a.score);

  if (candidates[0]) return candidates[0];

  const fallbackQuery = queries[queries.length - 1] || 'latest hindi songs';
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

function debounceGuard(roomId, eventType, fromUserId) {
  const key = `${roomId}:${eventType}`;
  const now = Date.now();
  const last = lastEventByRoom.get(key);
  if (last && now - last.ts < DEBOUNCE_MS && last.from !== fromUserId) {
    return false;
  }
  lastEventByRoom.set(key, { ts: now, from: fromUserId });
  return true;
}

export function registerWatchHandlers(io, socket) {
  async function getRoomUsers() {
    if (!socket.roomId) return [];
    const roomSockets = await io.in(socket.roomId).fetchSockets();
    return roomSockets.map((s) => ({
      socketId: s.id,
      isMobile: Boolean(s.user?.isMobile),
    }));
  }

  async function emitToDesktopUsers(event, payload, excludeSocketId = null) {
    const roomUsers = await getRoomUsers();
    roomUsers.forEach((user) => {
      if (!user.isMobile && user.socketId !== excludeSocketId) {
        io.to(user.socketId).emit(event, payload);
      }
    });
  }

  async function getActiveDesktopOnlyProvider() {
    if (!socket.roomId) return null;
    const redis = getRedis();
    const rawProvider = await redis.get(watchTabKey(socket.roomId));
    if (!rawProvider) return null;
    const provider = normalizeWatchProvider(rawProvider);
    return DESKTOP_ONLY_WATCH_PROVIDERS.has(provider) ? provider : null;
  }

  async function enforceDesktopOnlyWatch(provider) {
    const normalizedProvider = normalizeWatchProvider(provider);
    if (!DESKTOP_ONLY_WATCH_PROVIDERS.has(normalizedProvider)) {
      return false;
    }

    if (socket.user?.isMobile) {
      socket.emit('watch:blockedMobile', {
        message: 'This feature works on desktop only.',
      });
      socket.emit('netmirror:blockedMobile', {
        message: 'NetMirror works on desktop only.',
      });
      return true;
    }

    const roomUsers = await getRoomUsers();
    const hasMobileUser = roomUsers.some((user) => user.isMobile);

    if (hasMobileUser) {
      socket.emit('watch:block', {
        message: "Your partner is on phone - can't watch together.",
      });
      socket.emit('netmirror:block', {
        message: "Your partner is on phone - can't watch together.",
      });

      roomUsers.forEach((user) => {
        if (user.isMobile) {
          io.to(user.socketId).emit('watch:blockedMobile', {
            message: 'This feature works on desktop only.',
          });
          io.to(user.socketId).emit('netmirror:blockedMobile', {
            message: 'NetMirror works on desktop only.',
          });
        }
      });

      return true;
    }

    return false;
  }

  socket.on('watch:load', async ({ url, meta }) => {
    if (!socket.roomId) return;
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return;

    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const state = {
      url,
      meta: meta || null,
      playing: false,
      time: 0,
      playbackRate: 1,
      heartbeats: {},
      updatedAt: Date.now(),
    };
    await redis.set(key, JSON.stringify(state), 'EX', 3600);

    await emitToDesktopUsers('watch:load', {
      url,
      meta: meta || null,
      userId: socket.user.id,
      userName: socket.user?.name || socket.user?.email || 'Partner',
    }, socket.id);
  });

  socket.on('watch:play', async ({ time }) => {
    if (!socket.roomId) return;
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return;
    if (!debounceGuard(socket.roomId, 'play', socket.user?.id)) return;

    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);

    state.heartbeats = state.heartbeats || {};
    state.heartbeats[socket.user.id] = { time, playing: true, at: Date.now() };
    Object.assign(state, { playing: true, time, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);

    await emitToDesktopUsers('watch:play', { time, userId: socket.user.id }, socket.id);
  });

  socket.on('watch:pause', async ({ time }) => {
    if (!socket.roomId) return;
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return;
    if (!debounceGuard(socket.roomId, 'pause', socket.user?.id)) return;

    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);

    state.heartbeats = state.heartbeats || {};
    state.heartbeats[socket.user.id] = { time, playing: false, at: Date.now() };
    Object.assign(state, { playing: false, time, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);

    await emitToDesktopUsers('watch:pause', { time, userId: socket.user.id }, socket.id);
  });

  socket.on('watch:seek', async ({ time }) => {
    if (!socket.roomId) return;
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return;
    if (!debounceGuard(socket.roomId, 'seek', socket.user?.id)) return;

    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);

    Object.assign(state, { time, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);

    await emitToDesktopUsers('watch:seek', { time, userId: socket.user.id }, socket.id);
  });

  socket.on('watch:heartbeat', async ({ time, playing }) => {
    if (!socket.roomId || typeof time !== 'number') return;
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return;

    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);

    state.heartbeats = state.heartbeats || {};
    state.heartbeats[socket.user.id] = { time, playing: !!playing, at: Date.now() };

    const now = Date.now();
    const staleThreshold = 15000;
    let roomTime = state.time || 0;
    let anyonePlaying = false;

    for (const [_, h] of Object.entries(state.heartbeats)) {
      if (now - (h.at || 0) > staleThreshold) continue;
      if (h.playing) {
        anyonePlaying = true;
        roomTime = Math.max(roomTime, h.time || 0);
      }
    }

    if (anyonePlaying) {
      state.time = roomTime;
    }

    state.updatedAt = now;
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
  });

  socket.on('watch:get-room-time', async (_, cb) => {
    if (!socket.roomId) return cb?.({ error: 'Not in a room' });
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return cb?.({ error: 'Desktop only' });

    const redis = getRedis();
    const raw = await redis.get(watchStateKey(socket.roomId));
    if (!raw) return cb?.({ roomTime: 0, playing: false });

    const state = JSON.parse(raw);
    const now = Date.now();
    const staleThreshold = 15000;
    let roomTime = state.time || 0;
    let anyonePlaying = state.playing || false;

    if (state.heartbeats) {
      for (const [_, h] of Object.entries(state.heartbeats)) {
        if (now - (h.at || 0) > staleThreshold) continue;
        if (h.playing) {
          anyonePlaying = true;
          roomTime = Math.max(roomTime, h.time || 0);
        }
      }
    }

    cb?.({ roomTime, playing: anyonePlaying });
  });

  socket.on('watch:speed', async ({ rate }) => {
    if (!socket.roomId || typeof rate !== 'number') return;
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return;

    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);

    Object.assign(state, { playbackRate: rate, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);

    await emitToDesktopUsers('watch:speed', { rate, userId: socket.user.id }, socket.id);
  });

  socket.on('watch:sync', async (_, cb) => {
    if (!socket.roomId) return cb?.({ error: 'Not in a room' });
    const provider = await getActiveDesktopOnlyProvider();
    if (provider && await enforceDesktopOnlyWatch(provider)) return cb?.({ error: 'Desktop only' });

    const redis = getRedis();
    const raw = await redis.get(watchStateKey(socket.roomId));
    cb?.(raw ? JSON.parse(raw) : null);
  });

  socket.on('watch:tab-change', async ({ tab, provider }) => {
    if (!socket.roomId) return;
    const t = normalizeWatchProvider(provider || tab);
    if (await enforceDesktopOnlyWatch(t)) return;

    const redis = getRedis();
    await redis.set(watchTabKey(socket.roomId), t, 'EX', 3600);
    await emitToDesktopUsers('watch:tab-change', { tab: t, provider: t, userId: socket.user.id }, socket.id);
  });

  socket.on('watch:sync-tab', async (_, cb) => {
    if (!socket.roomId) return cb?.({ tab: 'netmirror' });

    const redis = getRedis();
    const tab = normalizeWatchProvider(await redis.get(watchTabKey(socket.roomId)));

    if (socket.user?.isMobile && DESKTOP_ONLY_WATCH_PROVIDERS.has(tab)) {
      socket.emit('watch:blockedMobile', {
        message: 'This feature works on desktop only.',
      });
      socket.emit('netmirror:blockedMobile', {
        message: 'NetMirror works on desktop only.',
      });
      return cb?.({ tab: 'youtube', provider: 'youtube' });
    }

    cb?.({ tab, provider: tab });
  });

  socket.on('watch:auto-next', async ({ current } = {}, cb) => {
    if (!socket.roomId) return cb?.({ error: 'Not in a room' });

    const redis = getRedis();
    const lockKey = `room:${socket.roomId}:watch:auto-next-lock`;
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
      const nextTrack = await fetchNextTrack(current || {});
      if (!nextTrack?.videoId) {
        return cb?.({ ok: false, error: 'No recommendation found' });
      }

      const url = `https://www.youtube.com/watch?v=${nextTrack.videoId}`;
      const key = watchStateKey(socket.roomId);
      const raw = await redis.get(key);
      const previous = raw ? JSON.parse(raw) : {};
      const state = {
        ...previous,
        url,
        meta: {
          videoId: nextTrack.videoId,
          title: nextTrack.title,
          channel: nextTrack.channel,
          thumbnail: nextTrack.thumbnail,
          duration: nextTrack.duration,
        },
        playing: true,
        time: 0,
        heartbeats: {},
        updatedAt: Date.now(),
      };
      await redis.set(key, JSON.stringify(state), 'EX', 3600);

      io.to(socket.roomId).emit('watch:load', {
        url,
        meta: state.meta,
        userId: socket.user.id,
        userName: socket.user?.name || socket.user?.email || 'Partner',
        auto: true,
      });

      setTimeout(() => {
        io.to(socket.roomId).emit('watch:play', {
          time: 0,
          userId: socket.user.id,
          auto: true,
        });
      }, AUTO_NEXT_PLAY_DELAY_MS);

      cb?.({ ok: true, next: state.meta });
    } catch (error) {
      cb?.({ ok: false, error: 'Failed to fetch recommendation' });
    }
  });

  socket.on('watch:end', async () => {
    if (!socket.roomId) return;
    const redis = getRedis();
    await redis.del(watchStateKey(socket.roomId));
    io.to(socket.roomId).emit('watch:end', { userId: socket.user.id });
  });

  socket.on('disconnect', () => {
    if (!socket.roomId) return;
    const room = io.sockets.adapter.rooms.get(socket.roomId);
    const remaining = room ? room.size : 0;
    if (remaining > 0) {
      io.to(socket.roomId).emit('watch:peer-disconnected', {
        userId: socket.user?.id,
        userName: socket.user?.name || socket.user?.email || 'A partner',
        remaining,
      });
    }
  });
}
