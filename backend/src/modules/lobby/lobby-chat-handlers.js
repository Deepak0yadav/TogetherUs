import crypto from 'crypto';

const MAX_TEXT_LENGTH = 300;
const MAX_DM_TEXT_LENGTH = 500;
// Per-user slowmode: a user cannot send again until SLOWMODE_MS has elapsed.
// Configurable via env; must be 5000–10000 ms per product spec.
const SLOWMODE_MS = Math.min(10000, Math.max(5000, Number(process.env.LOBBY_CHAT_SLOWMODE_MS) || 6000));

// In-memory per-user slowmode state: userId -> lastSendAt timestamp (ms).
// NOTE: Not cluster-safe — each server process owns its own Map.
// Replace with Redis GETEX / SET EX for multi-server deployments;
// see docs/LOBBY_CHAT.md for the Redis approach.
const userSlowmodeState = new Map();

/**
 * Check whether userId is still within the slowmode window.
 * Returns { allowed: true } or { allowed: false, code, reason, retryAfterMs }.
 * Does NOT record a send — call recordSlowmode() separately on success.
 */
export function checkSlowmode(userId) {
  const lastSendAt = userSlowmodeState.get(userId) ?? 0;
  if (lastSendAt > 0) {
    const elapsed = Date.now() - lastSendAt;
    if (elapsed < SLOWMODE_MS) {
      const retryAfterMs = SLOWMODE_MS - elapsed;
      return {
        allowed: false,
        code: 429,
        reason: `Slowmode — wait ${Math.ceil(retryAfterMs / 1000)}s`,
        retryAfterMs,
      };
    }
  }
  return { allowed: true };
}

export function recordSlowmode(userId) {
  userSlowmodeState.set(userId, Date.now());
}

export function clearSlowmodeState(userId) {
  userSlowmodeState.delete(userId);
}

export function registerLobbyChatHandlers(io, socket) {
  const userId = socket?.user?.id;
  if (!userId) return;

  // ── lobby:chat:send ────────────────────────────────────────────────────────
  // Client payload: { roomId: string, text: string }
  // Server ack:     { ok: true, messageId: string } | { error: string, code: number }
  socket.on('lobby:chat:send', async ({ roomId, text } = {}, cb) => {
    try {
      // Authorisation: socket must have joined a lobby room
      if (!socket.lobbyId || !socket.lobbyRoomName) {
        return cb?.({ error: 'You are not in a lobby', code: 403 });
      }

      // Reject messages directed at a different lobby than the socket joined
      const clientRoomId = typeof roomId === 'string' ? roomId.trim() : '';
      if (clientRoomId !== socket.lobbyId) {
        return cb?.({ error: 'Lobby mismatch', code: 403 });
      }

      // Text validation — trim and enforce length
      const sanitized = typeof text === 'string' ? text.trim() : '';
      if (!sanitized) {
        return cb?.({ error: 'Message cannot be empty', code: 400 });
      }
      if (sanitized.length > MAX_TEXT_LENGTH) {
        return cb?.({ error: `Message exceeds ${MAX_TEXT_LENGTH} characters`, code: 400 });
      }

      // Slowmode check (server-authoritative)
      const slowCheck = checkSlowmode(String(userId));
      if (!slowCheck.allowed) {
        socket.emit('lobby:chat:error', {
          reason: slowCheck.reason,
          code: slowCheck.code,
          retryAfterMs: slowCheck.retryAfterMs,
        });
        return cb?.({
          error: slowCheck.reason,
          code: slowCheck.code,
          retryAfterMs: slowCheck.retryAfterMs,
        });
      }

      const message = {
        id: crypto.randomUUID(),
        roomId: socket.lobbyId,
        user: {
          id: String(userId),
          displayName:
            socket.user?.name ||
            (socket.user?.email ? socket.user.email.split('@')[0] : null) ||
            'Wanderer',
        },
        text: sanitized,
        ts: Date.now(),
      };

      // Record slowmode before broadcast so concurrent sends are rejected.
      recordSlowmode(String(userId));

      // Broadcast immediately to everyone in the room — no delay.
      // Text is plain text; clients MUST render via textContent (not innerHTML).
      io.to(socket.lobbyRoomName).emit('lobby:chat:recv', { message });

      cb?.({ ok: true, messageId: message.id });
    } catch (err) {
      cb?.({ error: err?.message || 'Internal error', code: 500 });
    }
  });

  socket.on('lobby:dm:send', async ({ toUserId, text } = {}, cb) => {
    try {
      if (!socket.lobbyId || !socket.lobbyRoomName) {
        return cb?.({ error: 'You are not in a lobby', code: 403 });
      }

      const targetUserId = typeof toUserId === 'string' ? toUserId.trim() : '';
      if (!targetUserId) return cb?.({ error: 'Missing recipient', code: 400 });
      if (targetUserId === String(userId)) return cb?.({ error: 'Cannot message yourself', code: 400 });

      const sanitized = typeof text === 'string' ? text.trim() : '';
      if (!sanitized) return cb?.({ error: 'Message cannot be empty', code: 400 });
      if (sanitized.length > MAX_DM_TEXT_LENGTH) {
        return cb?.({ error: `Message exceeds ${MAX_DM_TEXT_LENGTH} characters`, code: 400 });
      }

      const message = {
        id: crypto.randomUUID(),
        fromUser: {
          id: String(userId),
          displayName:
            socket.user?.name ||
            (socket.user?.email ? socket.user.email.split('@')[0] : null) ||
            'Wanderer',
        },
        toUserId: targetUserId,
        text: sanitized,
        ts: Date.now(),
      };

      io.to(`user:${targetUserId}`).emit('lobby:dm:recv', { message });
      cb?.({ ok: true, message });
    } catch (err) {
      cb?.({ error: err?.message || 'Internal error', code: 500 });
    }
  });

  // Clean up slowmode state on disconnect to prevent memory leaks.
  socket.once('disconnect', () => {
    clearSlowmodeState(String(userId));
  });
}
