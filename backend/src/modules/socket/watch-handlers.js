import { getRedis, watchStateKey, watchTabKey } from '../../db/redis.js';
import ytsr from 'ytsr';

const DEBOUNCE_MS = 150;
const lastEventByRoom = new Map();
const AUTO_NEXT_LOCK_MS = 5000;
const AUTO_NEXT_PLAY_DELAY_MS = 350;

function parseDurationToSeconds(duration = '') {
  if (!duration || typeof duration !== 'string') return null;
  const parts = duration.split(':').map((part) => Number(part));
  if (parts.some((part) => Number.isNaN(part))) return null;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return null;
}

function buildAutoNextQuery(current = {}) {
  const title = typeof current.title === 'string' ? current.title.trim() : '';
  const channel = typeof current.channel === 'string' ? current.channel.trim() : '';
  if (title && channel) return `${title} ${channel} official`;
  if (title) return `${title} official video`;
  if (channel) return `${channel} songs`;
  return 'latest hindi songs';
}

async function fetchNextTrack(current = {}) {
  const currentVideoId = typeof current.videoId === 'string' ? current.videoId : '';
  const query = buildAutoNextQuery(current);
  const results = await ytsr(query, { limit: 30 });
  const candidates = (results.items || [])
    .filter((item) => item?.type === 'video' && item?.id && item.id !== currentVideoId)
    .map((video) => {
      const seconds = parseDurationToSeconds(video.duration || '');
      const durationScore = seconds == null ? 0 : seconds >= 90 && seconds <= 900 ? 2 : 1;
      const title = String(video.title || '').toLowerCase();
      const titleBoost =
        title.includes('official') || title.includes('lyrical') || title.includes('video') ? 1 : 0;
      return {
        videoId: video.id,
        title: video.title || '',
        channel: video.author?.name || '',
        thumbnail: video.bestThumbnail?.url || video.thumbnails?.[0]?.url || '',
        duration: video.duration || '',
        score: durationScore + titleBoost,
      };
    })
    .sort((a, b) => b.score - a.score);

  return candidates[0] || null;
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
  socket.on('watch:load', async ({ url, meta }) => {
    if (!socket.roomId) return;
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
    socket.to(socket.roomId).emit('watch:load', {
      url,
      meta: meta || null,
      userId: socket.user.id,
      userName: socket.user?.name || socket.user?.email || 'Partner',
    });
  });

  socket.on('watch:play', async ({ time }) => {
    if (!socket.roomId) return;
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
    socket.to(socket.roomId).emit('watch:play', { time, userId: socket.user.id });
  });

  socket.on('watch:pause', async ({ time }) => {
    if (!socket.roomId) return;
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
    socket.to(socket.roomId).emit('watch:pause', { time, userId: socket.user.id });
  });

  socket.on('watch:seek', async ({ time }) => {
    if (!socket.roomId) return;
    if (!debounceGuard(socket.roomId, 'seek', socket.user?.id)) return;
    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);
    Object.assign(state, { time, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    socket.to(socket.roomId).emit('watch:seek', { time, userId: socket.user.id });
  });

  socket.on('watch:heartbeat', async ({ time, playing }) => {
    if (!socket.roomId || typeof time !== 'number') return;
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
    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const raw = await redis.get(key);
    if (!raw) return;
    const state = JSON.parse(raw);
    Object.assign(state, { playbackRate: rate, updatedAt: Date.now() });
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    socket.to(socket.roomId).emit('watch:speed', { rate, userId: socket.user.id });
  });

  socket.on('watch:sync', async (_, cb) => {
    if (!socket.roomId) return cb?.({ error: 'Not in a room' });
    const redis = getRedis();
    const raw = await redis.get(watchStateKey(socket.roomId));
    cb?.(raw ? JSON.parse(raw) : null);
  });

  socket.on('watch:tab-change', async ({ tab }) => {
    if (!socket.roomId) return;
    const t = tab === 'youtube' ? 'youtube' : 'netmirror';
    const redis = getRedis();
    await redis.set(watchTabKey(socket.roomId), t, 'EX', 3600);
    socket.to(socket.roomId).emit('watch:tab-change', { tab: t, userId: socket.user.id });
  });

  socket.on('watch:sync-tab', async (_, cb) => {
    if (!socket.roomId) return cb?.({ tab: 'netmirror' });
    const redis = getRedis();
    const tab = await redis.get(watchTabKey(socket.roomId));
    cb?.({ tab: tab === 'youtube' ? 'youtube' : 'netmirror' });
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

