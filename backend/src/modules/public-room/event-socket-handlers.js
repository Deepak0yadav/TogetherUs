import { getEventSnapshot, getEvent } from './events.service.js';
import { getRedis } from '../../db/redis.js';

// Socket room key — prefixed to avoid collision with couple room UUIDs
const eventRoom = (eventId) => `event:${eventId}`;

// Redis key for cached snapshot (reconnect support)
const snapshotKey = (eventId) => `event:${eventId}:snapshot`;
const SNAPSHOT_TTL_SECONDS = 10;

// Server-authoritative timer: one interval per live event
const activeTimers = new Map(); // eventId → NodeJS.Timeout

// ---------- Timer helpers ----------

function computeTimerPayload(event) {
  const now = Date.now();

  if (event.status === 'scheduled') {
    const remaining = Math.max(0, Math.floor((new Date(event.scheduled_at) - now) / 1000));
    return { event_id: event.id, phase: 'prelive', remaining_seconds: remaining };
  }

  if (event.status === 'live') {
    const liveAt    = event.live_at ? new Date(event.live_at).getTime() : now;
    const totalSecs = (event.duration_minutes ?? 60) * 60;
    const elapsed   = Math.floor((now - liveAt) / 1000);
    const remaining = Math.max(0, totalSecs - elapsed);
    return { event_id: event.id, phase: 'live', remaining_seconds: remaining };
  }

  return { event_id: event.id, phase: 'ended', remaining_seconds: 0 };
}

async function startTimer(io, eventId) {
  if (activeTimers.has(eventId)) return;

  const interval = setInterval(async () => {
    try {
      const event = await getEvent(eventId);
      if (!event || ['ended', 'cancelled'].includes(event.status)) {
        stopTimer(eventId);
        io.to(eventRoom(eventId)).emit('event:timer:update', {
          event_id: eventId,
          phase: 'ended',
          remaining_seconds: 0,
        });
        return;
      }

      // Check if anyone is still in this socket room before burning a DB read every tick
      const sockets = await io.in(eventRoom(eventId)).fetchSockets();
      if (sockets.length === 0) {
        stopTimer(eventId);
        return;
      }

      const payload = computeTimerPayload(event);
      io.to(eventRoom(eventId)).emit('event:timer:update', payload);
    } catch {
      // Non-fatal — next tick will retry
    }
  }, 2000);

  activeTimers.set(eventId, interval);
}

function stopTimer(eventId) {
  const id = activeTimers.get(eventId);
  if (id != null) {
    clearInterval(id);
    activeTimers.delete(eventId);
  }
}

// ---------- Snapshot helpers ----------

async function buildAndCacheSnapshot(eventId) {
  const snapshot = await getEventSnapshot(eventId);
  if (!snapshot) return null;

  try {
    const redis = getRedis();
    await redis.setex(snapshotKey(eventId), SNAPSHOT_TTL_SECONDS, JSON.stringify(snapshot));
  } catch {
    // Redis failure is non-fatal — clients get a slightly stale snapshot at worst
  }

  return snapshot;
}

async function getCachedOrFreshSnapshot(eventId) {
  try {
    const redis = getRedis();
    const raw = await redis.get(snapshotKey(eventId));
    if (raw) return JSON.parse(raw);
  } catch {
    // Fall through to fresh fetch
  }
  return buildAndCacheSnapshot(eventId);
}

// ---------- Presence helpers ----------

async function getEventPresence(io, eventId) {
  const sockets = await io.in(eventRoom(eventId)).fetchSockets();
  const seen = new Set();
  const users = [];
  for (const s of sockets) {
    const uid = s.user?.id;
    if (uid && !seen.has(uid)) {
      seen.add(uid);
      users.push({ userId: uid, name: s.user?.name ?? null, gender: s.user?.gender ?? null });
    }
  }
  return users;
}

async function broadcastPresence(io, eventId) {
  const users = await getEventPresence(io, eventId);
  io.to(eventRoom(eventId)).emit('event:presence:update', { event_id: eventId, users });
}

// ---------- Public slot broadcast (called externally after slot changes) ----------

export async function broadcastSlotUpdate(io, eventId) {
  try {
    const snapshot = await buildAndCacheSnapshot(eventId);
    if (!snapshot) return;
    io.to(eventRoom(eventId)).emit('event:slots:update', {
      event_id:        eventId,
      available_slots: snapshot.available_slots,
      used_slots:      snapshot.used_slots,
      registered_slots: snapshot.registered_slots,
      joined_count: snapshot.joined_count,
      waitlist_count: snapshot.waitlist_count,
    });
  } catch {
    // Non-fatal
  }
}

export async function broadcastStageUpdate(io, eventId, newStatus) {
  io.to(eventRoom(eventId)).emit('event:stage:update', { event_id: eventId, status: newStatus });
  if (newStatus === 'live') {
    await startTimer(io, eventId);
  }
  if (['ended', 'cancelled'].includes(newStatus)) {
    stopTimer(eventId);
  }
}

// ---------- Handler registration ----------

export function registerEventRoomHandlers(io, socket) {
  // Join an event's socket room
  socket.on('event:join', async (payload, cb) => {
    try {
      const eventId = typeof payload === 'string' ? payload : payload?.eventId;
      if (!eventId) return cb?.({ error: 'eventId required' });

      const event = await getEvent(eventId);
      if (!event) return cb?.({ error: 'Event not found' });
      if (['ended', 'cancelled'].includes(event.status)) {
        return cb?.({ error: 'Event has ended' });
      }

      await socket.join(eventRoom(eventId));
      socket.eventId = eventId;

      // Send snapshot immediately so reconnecting clients are up-to-date
      const snapshot = await getCachedOrFreshSnapshot(eventId);
      const timerPayload = computeTimerPayload(event);

      socket.emit('event:slots:update', {
        event_id:        eventId,
        available_slots: snapshot?.available_slots ?? null,
        used_slots:      snapshot?.used_slots ?? null,
        registered_slots: snapshot?.registered_slots ?? null,
        joined_count: snapshot?.joined_count ?? 0,
        waitlist_count: snapshot?.waitlist_count ?? 0,
      });
      socket.emit('event:timer:update', timerPayload);

      // Start server timer for this event if not already running
      if (['scheduled', 'live'].includes(event.status)) {
        await startTimer(io, eventId);
      }

      await broadcastPresence(io, eventId);

      cb?.({ ok: true, snapshot, timer: timerPayload });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // Leave an event's socket room
  socket.on('event:leave', async (payload, cb) => {
    try {
      const eventId =
        typeof payload === 'string' ? payload : (payload?.eventId ?? socket.eventId);
      if (!eventId) return cb?.({ ok: true });

      socket.leave(eventRoom(eventId));
      if (socket.eventId === eventId) socket.eventId = null;

      await broadcastPresence(io, eventId);

      // Stop timer if no one is left
      const sockets = await io.in(eventRoom(eventId)).fetchSockets();
      if (sockets.length === 0) stopTimer(eventId);

      cb?.({ ok: true });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // Snapshot request — polling fallback / reconnect
  socket.on('event:snapshot', async (payload, cb) => {
    try {
      const eventId =
        typeof payload === 'string' ? payload : (payload?.eventId ?? socket.eventId);
      if (!eventId) return cb?.({ error: 'eventId required' });

      const snapshot = await getCachedOrFreshSnapshot(eventId);
      if (!snapshot) return cb?.({ error: 'Event not found' });

      const timerPayload = computeTimerPayload(snapshot.event);
      cb?.({ ok: true, snapshot, timer: timerPayload });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  // Clean up on disconnect
  socket.on('disconnect', async () => {
    const eventId = socket.eventId;
    if (!eventId) return;
    try {
      await broadcastPresence(io, eventId);
      const sockets = await io.in(eventRoom(eventId)).fetchSockets();
      if (sockets.length === 0) stopTimer(eventId);
    } catch {
      // best-effort
    }
  });
}
