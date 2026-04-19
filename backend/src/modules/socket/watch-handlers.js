import { getRedis, watchStateKey, watchTabKey } from '../../db/redis.js';

const DEBOUNCE_MS = 150;
const lastEventByRoom = new Map();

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

  socket.on('watch:load', async ({ url }) => {
    if (!socket.roomId) return;
    const redis = getRedis();
    const key = watchStateKey(socket.roomId);
    const state = {
      url,
      playing: false,
      time: 0,
      playbackRate: 1,
      heartbeats: {},
      updatedAt: Date.now(),
    };
    await redis.set(key, JSON.stringify(state), 'EX', 3600);
    socket.to(socket.roomId).emit('watch:load', { url, userId: socket.user.id, userName: socket.user?.name || socket.user?.email || 'Partner' });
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
    if (t === 'netmirror') {
      const roomUsers = await getRoomUsers();
      const hasMobileUser = roomUsers.some((user) => user.isMobile);

      if (hasMobileUser) {
        socket.emit('netmirror:block', {
          message: "Your partner is on phone - can't watch together.",
        });

        roomUsers.forEach((user) => {
          if (user.isMobile) {
            io.to(user.socketId).emit('netmirror:blockedMobile', {
              message: 'NetMirror works on desktop only.',
            });
          }
        });

        return;
      }
    }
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

