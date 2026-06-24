import crypto from 'crypto';
import { getRedis, lobbyDmRequestKey, lobbyDmApprovedKey } from '../../db/redis.js';
import { blockUser, getBlockList } from './block.service.js';

const MAX_TEXT_LENGTH = 300;
const MAX_DM_TEXT_LENGTH = 500;
// Per-user slowmode: a user cannot send again until SLOWMODE_MS has elapsed.
// Configurable via env; must be 5000–10000 ms per product spec.
const SLOWMODE_MS = Math.min(10000, Math.max(5000, Number(process.env.LOBBY_CHAT_SLOWMODE_MS) || 6000));

// Pending DM request TTL (seconds). After this the request silently expires.
const DM_REQUEST_TTL = 120;
// Approved DM pair TTL (seconds = 24 h). Prevents re-requesting between sessions.
const DM_APPROVED_TTL = 86400;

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

/**
 * @param {object} io  - Socket.IO server
 * @param {object} socket - Socket.IO socket
 * @param {object} deps - Optional overrides for testing:
 *   deps.redis        - Redis client (skips DM-key checks when null/undefined)
 *   deps.getBlockList - async (userId) => string[]
 *   deps.blockUser    - async (blockerId, blockedId) => void
 */
export function registerLobbyChatHandlers(io, socket, deps = {}) {
  const userId = socket?.user?.id;
  if (!userId) return;

  // Inject-or-fallback pattern keeps handlers testable without a real Redis/DB.
  const getR = () => (deps.redis !== undefined ? deps.redis : getRedis());
  const blockSvc = {
    getBlockList: deps.getBlockList ?? getBlockList,
    blockUser: deps.blockUser ?? blockUser,
  };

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
          // Embed a snapshot of the sender's avatar so recipients can render it
          // even after the user disconnects and leaves the live roster.
          avatarUrl: socket.lobbyAvatarUrl || null,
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

  // ── lobby:dm:request ───────────────────────────────────────────────────────
  // Initiates a consent-based DM request. If the pair is already approved the
  // ack returns { ok: true, alreadyApproved: true } so the client can open the
  // panel directly. Otherwise a pending request is stored in Redis and the
  // target receives lobby:dm:request:recv.
  socket.on('lobby:dm:request', async ({ toUserId } = {}, cb) => {
    try {
      if (!socket.lobbyId || !socket.lobbyRoomName) {
        return cb?.({ error: 'You are not in a lobby', code: 403 });
      }

      const targetId = typeof toUserId === 'string' ? toUserId.trim() : '';
      if (!targetId) return cb?.({ error: 'Missing recipient', code: 400 });
      if (targetId === String(userId)) {
        return cb?.({ error: 'Cannot request chat with yourself', code: 400 });
      }

      const r = getR();

      // Fast-path: pair already approved
      if (r) {
        const isApproved = await r.exists(lobbyDmApprovedKey(String(userId), targetId));
        if (isApproved) return cb?.({ ok: true, alreadyApproved: true });
      }

      // Block check — both directions
      const [myBlocks, theirBlocks] = await Promise.all([
        blockSvc.getBlockList(String(userId)),
        blockSvc.getBlockList(targetId),
      ]);
      if (myBlocks.includes(targetId) || theirBlocks.includes(String(userId))) {
        return cb?.({ error: 'Cannot send chat request', code: 403 });
      }

      // Deduplicate: if a request from this user is already pending, return early
      if (r) {
        const reqKey = lobbyDmRequestKey(String(userId), targetId);
        const existing = await r.get(reqKey);
        if (existing === String(userId)) return cb?.({ ok: true, pending: true });

        await r.set(reqKey, String(userId), 'EX', DM_REQUEST_TTL);
      }

      const fromDisplayName =
        socket.user?.name ||
        (socket.user?.email ? socket.user.email.split('@')[0] : null) ||
        'Wanderer';

      io.to(`user:${targetId}`).emit('lobby:dm:request:recv', {
        requesterId: String(userId),
        fromDisplayName,
      });

      cb?.({ ok: true, pending: true });
    } catch (err) {
      cb?.({ error: err?.message || 'Internal error', code: 500 });
    }
  });

  // ── lobby:dm:request:respond ───────────────────────────────────────────────
  // Target responds to an incoming DM request.
  // Payload: { requesterId: string, accept: boolean }
  // Ack (accept):  { ok: true, approved: true, peerUserId: string }
  // Ack (decline): { ok: true }
  socket.on('lobby:dm:request:respond', async ({ requesterId, accept } = {}, cb) => {
    try {
      if (!socket.lobbyId || !socket.lobbyRoomName) {
        return cb?.({ error: 'You are not in a lobby', code: 403 });
      }

      const requesterUid = typeof requesterId === 'string' ? requesterId.trim() : '';
      if (!requesterUid) return cb?.({ error: 'Missing requesterId', code: 400 });

      const r = getR();

      // Verify the request actually exists before deleting — prevents any
      // authenticated socket from cancelling another user's pending DM request
      // by spoofing requesterId.
      if (r) {
        const reqKey = lobbyDmRequestKey(requesterUid, String(userId));
        const owner = await r.get(reqKey);
        if (!owner) return cb?.({ error: 'No pending request found', code: 404 });
        await r.del(reqKey);
      }

      if (accept) {
        if (r) {
          await r.set(
            lobbyDmApprovedKey(String(userId), requesterUid),
            '1',
            'EX',
            DM_APPROVED_TTL,
          );
        }

        const targetDisplayName =
          socket.user?.name ||
          (socket.user?.email ? socket.user.email.split('@')[0] : null) ||
          'Wanderer';

        io.to(`user:${requesterUid}`).emit('lobby:dm:request:accepted', {
          withUserId: String(userId),
          withDisplayName: targetDisplayName,
        });

        return cb?.({ ok: true, approved: true, peerUserId: requesterUid });
      } else {
        io.to(`user:${requesterUid}`).emit('lobby:dm:request:declined', {
          byUserId: String(userId),
        });
        return cb?.({ ok: true });
      }
    } catch (err) {
      cb?.({ error: err?.message || 'Internal error', code: 500 });
    }
  });

  // ── lobby:dm:request:block ─────────────────────────────────────────────────
  // Target blocks the requester — uses the existing DB block service.
  // Payload: { requesterId: string }
  socket.on('lobby:dm:request:block', async ({ requesterId } = {}, cb) => {
    try {
      const requesterUid = typeof requesterId === 'string' ? requesterId.trim() : '';
      if (!requesterUid) return cb?.({ error: 'Missing requesterId', code: 400 });

      await blockSvc.blockUser(String(userId), requesterUid);

      const r = getR();
      if (r) {
        await r.del(
          lobbyDmRequestKey(requesterUid, String(userId)),
          lobbyDmApprovedKey(requesterUid, String(userId)),
          lobbyDmApprovedKey(String(userId), requesterUid),
        );
      }

      io.to(`user:${requesterUid}`).emit('lobby:dm:request:blocked', {
        byUserId: String(userId),
      });

      cb?.({ ok: true });
    } catch (err) {
      cb?.({ error: err?.message || 'Internal error', code: 500 });
    }
  });

  // ── lobby:dm:block ─────────────────────────────────────────────────────────
  // In-chat block: either party can block the other at any time during an
  // active DM conversation. Removes the approved pair key and blocks in DB.
  // Payload: { toUserId: string }
  socket.on('lobby:dm:block', async ({ toUserId } = {}, cb) => {
    try {
      const targetId = typeof toUserId === 'string' ? toUserId.trim() : '';
      if (!targetId) return cb?.({ error: 'Missing toUserId', code: 400 });
      if (targetId === String(userId)) return cb?.({ error: 'Cannot block yourself', code: 400 });

      await blockSvc.blockUser(String(userId), targetId);

      const r = getR();
      if (r) {
        await r.del(lobbyDmApprovedKey(String(userId), targetId));
      }

      // Notify the blocked user so they can close their panel
      io.to(`user:${targetId}`).emit('lobby:dm:blocked', {
        byUserId: String(userId),
      });

      cb?.({ ok: true });
    } catch (err) {
      cb?.({ error: err?.message || 'Internal error', code: 500 });
    }
  });

  // ── lobby:dm:send ──────────────────────────────────────────────────────────
  // Forwards a private message between two lobby users.
  // Now requires an approved DM pair (set by lobby:dm:request:respond).
  socket.on('lobby:dm:send', async ({ toUserId, text } = {}, cb) => {
    try {
      if (!socket.lobbyId || !socket.lobbyRoomName) {
        return cb?.({ error: 'You are not in a lobby', code: 403 });
      }

      const targetId = typeof toUserId === 'string' ? toUserId.trim() : '';
      if (!targetId) return cb?.({ error: 'Missing recipient', code: 400 });
      if (targetId === String(userId)) return cb?.({ error: 'Cannot message yourself', code: 400 });

      const sanitized = typeof text === 'string' ? text.trim() : '';
      if (!sanitized) return cb?.({ error: 'Message cannot be empty', code: 400 });
      if (sanitized.length > MAX_DM_TEXT_LENGTH) {
        return cb?.({ error: `Message exceeds ${MAX_DM_TEXT_LENGTH} characters`, code: 400 });
      }

      // Block check — both directions
      const [myBlocks, theirBlocks] = await Promise.all([
        blockSvc.getBlockList(String(userId)),
        blockSvc.getBlockList(targetId),
      ]);
      if (myBlocks.includes(targetId) || theirBlocks.includes(String(userId))) {
        return cb?.({ error: 'Cannot send message', code: 403 });
      }

      // Consent gate: pair must be approved before messages can flow
      const r = getR();
      if (r) {
        const isApproved = await r.exists(lobbyDmApprovedKey(String(userId), targetId));
        if (!isApproved) {
          return cb?.({ error: 'Chat not approved', code: 403, needsRequest: true });
        }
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
        toUserId: targetId,
        text: sanitized,
        ts: Date.now(),
      };

      io.to(`user:${targetId}`).emit('lobby:dm:recv', { message });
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
