import { Router } from 'express';
import { requireAuth } from '../auth/auth-middleware.js';
import { getTrialRoom, createCoupleFromTrial } from './trial-room.service.js';
import * as blockService from './block.service.js';
import { getLobbyEligibility } from '../public-room/publicProfile.service.js';
import {
  createPublicLobby,
  getActiveLobbies,
  getLobbyDirectory,
  getLobbyMetadata,
  getRecommendedLobby,
  getLobbyAnalytics,
  expireInactiveLobbies,
  ensureDefaultLobby,
  DEFAULT_LOBBY_ID,
  touchLobbyActivity,
  reserveLobbySlots,
  reactivateLobbySlot,
  upsertLobbyMember,
} from './public-lobby.service.js';
import { incrementMatchedPairs, incrementLobbyMatchedPairs } from '../stats/stats.service.js';
import {
  getRedis,
  trialRoomKey,
  lobbyInviteFromKey,
  lobbyInviteToKey,
  lobbyInviteCodeKey,
  lobbyRoomsKey,
  lobbyInstanceActiveKey,
  lobbyInstancePositionKey,
  lobbyUserRoomKey,
} from '../../db/redis.js';
import { query } from '../../db/client.js';
import { getIO } from '../../socket.js';
import crypto from 'crypto';

const LINK_INVITE_TTL = 10 * 60; // 10 minutes
const TRIAL_TTL = 32 * 60;       // 32 minutes

function privateRoomUrl(roomId) {
  const params = new URLSearchParams({
    autoJoin: '1',
    inviteSession: '1',
    privateRoomId: String(roomId || ''),
  });
  return `/home?${params.toString()}`;
}

function privateRoomPayload(roomId) {
  return {
    roomId,
    roomUrl: privateRoomUrl(roomId),
    source: 'lobby_invite',
  };
}

function emitPrivateRoomJoin(io, participantIds, roomId) {
  const payload = privateRoomPayload(roomId);
  for (const participantId of participantIds) {
    io.to(`user:${participantId}`).emit('join_private_room', payload);
    io.to(`user:${participantId}`).emit('lobby:trial_room_started', payload);
  }
}

const router = Router();
router.use(requireAuth);

// ── Public Lobby Management ───────────────────────────────────

// Get lobby directory with network stats
router.get('/directory', async (req, res, next) => {
  try {
    const directory = await getLobbyDirectory();
    res.json(directory);
  } catch (err) {
    next(err);
  }
});

// Get all active lobbies
router.get('/lobbies', async (req, res, next) => {
  try {
    const lobbies = await getActiveLobbies();
    res.json({ lobbies });
  } catch (err) {
    next(err);
  }
});

// Get the permanent default lobby with live occupancy
router.get('/lobbies/default', async (req, res, next) => {
  try {
    await ensureDefaultLobby();
    const lobbies = await getActiveLobbies();
    const def = lobbies.find((l) => l.lobby_id === DEFAULT_LOBBY_ID) || null;
    res.json({ lobby: def });
  } catch (err) {
    next(err);
  }
});

// Heartbeat — keeps lobby alive in DB; call every 30 s while user is present.
// Also handles reserved members sending heartbeats from inside a private room.
router.patch('/lobbies/:lobbyId/heartbeat', async (req, res, next) => {
  try {
    const { lobbyId } = req.params;
    const userId = req.user.id;

    await touchLobbyActivity(lobbyId);

    // Re-add default lobby to Redis active set if it was somehow removed
    if (lobbyId === DEFAULT_LOBBY_ID) {
      const redis = getRedis();
      await redis.sadd(lobbyRoomsKey(), DEFAULT_LOBBY_ID);
    }

    // Upsert member record — preserves 'reserved' status for users in private rooms
    try {
      const { rows } = await query(
        `SELECT gender FROM public_profiles WHERE user_id = $1`,
        [userId],
      );
      const gender = rows[0]?.gender || 'other';
      await upsertLobbyMember(lobbyId, userId, gender);
    } catch {
      // Non-critical — don't fail the heartbeat if member upsert fails
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Leave — best-effort Redis + DB cleanup (socket disconnect handles the main flow)
router.delete('/lobbies/:lobbyId/leave', async (req, res, next) => {
  try {
    const { lobbyId } = req.params;
    const userId = req.user.id;
    const redis = getRedis();
    await Promise.all([
      redis.srem(lobbyInstanceActiveKey(lobbyId), userId),
      redis.del(lobbyInstancePositionKey(lobbyId, userId)),
      redis.del(lobbyUserRoomKey(userId)),
      // Remove the member record entirely on explicit leave (slot freed permanently)
      query(
        `DELETE FROM public_lobby_members WHERE lobby_id = $1 AND user_id = $2`,
        [lobbyId, userId],
      ).catch(() => {}),
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Reactivate a reserved slot when user returns to their origin lobby from a private room
router.patch('/lobbies/:lobbyId/reactivate', async (req, res, next) => {
  try {
    const { lobbyId } = req.params;
    const userId = req.user.id;

    const lobby = await getLobbyMetadata(lobbyId);
    if (!lobby || lobby.status !== 'active') {
      return res.status(404).json({ error: 'Origin lobby no longer exists.' });
    }

    const { rows } = await query(
      `SELECT gender FROM public_profiles WHERE user_id = $1`,
      [userId],
    );
    const gender = rows[0]?.gender || 'other';
    await reactivateLobbySlot(lobbyId, userId, gender);

    res.json({ ok: true, lobbyId });
  } catch (err) {
    next(err);
  }
});

// Get specific lobby metadata
router.get('/lobbies/:lobbyId', async (req, res, next) => {
  try {
    const { lobbyId } = req.params;
    const lobby = await getLobbyMetadata(lobbyId);

    if (!lobby) {
      return res.status(404).json({ error: 'Lobby not found' });
    }

    res.json({ lobby });
  } catch (err) {
    next(err);
  }
});

// Create a new public lobby
router.post('/lobbies/create', async (req, res, next) => {
  try {
    const { name, vibeTag, vibeTags } = req.body;

    const normalizedName = String(name || '').trim();
    const rawSelectedVibeTags = Array.isArray(vibeTags)
      ? vibeTags
          .map((tag) => String(tag || '').trim())
          .filter(Boolean)
      : [];
    const selectedVibeTags = rawSelectedVibeTags.slice(0, 3);
    const normalizedVibeTag = selectedVibeTags.length
      ? selectedVibeTags.join(', ')
      : String(vibeTag || '').trim();

    if (!normalizedName) {
      return res.status(400).json({ error: 'Lobby name is required' });
    }

    if (!normalizedVibeTag) {
      return res.status(400).json({ error: 'Vibe tag is required' });
    }

    if (rawSelectedVibeTags.length > 3) {
      return res.status(400).json({ error: 'You can select up to 3 vibe tags' });
    }

    // Validate eligibility
    const eligibility = await getLobbyEligibility(req.user.id);
    if (!eligibility.eligible) {
      return res.status(403).json({
        error: 'You are not eligible to create lobbies',
        reason: eligibility.reason,
      });
    }

    // Rate limit: max 3 lobbies per user per hour
    const { rows: recentLobbies } = await query(
      `SELECT COUNT(*) as count 
       FROM public_lobbies 
       WHERE created_by = $1 
       AND created_at > NOW() - INTERVAL '1 hour'`,
      [req.user.id]
    );

    if (parseInt(recentLobbies[0].count) >= 3) {
      return res.status(429).json({
        error: 'Rate limit exceeded. You can create up to 3 lobbies per hour.',
      });
    }

    const lobby = await createPublicLobby({
      createdBy: req.user.id,
      name: normalizedName,
      vibeTag: normalizedVibeTag,
      capacity: 20,
      genderBalanceEnabled: true,
      isSystemGenerated: false,
    });

    res.json({ lobby });
  } catch (err) {
    next(err);
  }
});

// Get recommended lobby for user
router.get('/recommended', async (req, res, next) => {
  try {
    // Get user's gender from profile
    const { rows } = await query(
      `SELECT gender FROM public_profiles WHERE user_id = $1`,
      [req.user.id]
    );

    const userGender = rows[0]?.gender || 'other';
    const lobby = await getRecommendedLobby(req.user.id, userGender);

    if (!lobby) {
      return res.json({ lobby: null, message: 'No available lobbies' });
    }

    res.json({ lobby });
  } catch (err) {
    next(err);
  }
});

// Get lobby analytics — requires lobbyId (own lobby or admin) or admin for full dump
router.get('/analytics', async (req, res, next) => {
  try {
    const { lobbyId, startDate, endDate } = req.query;

    if (lobbyId) {
      const lobby = await getLobbyMetadata(lobbyId);
      if (!lobby) {
        return res.status(404).json({ error: 'Lobby not found' });
      }
      if (lobby.created_by !== req.user.id && !req.user.isAdmin) {
        return res.status(403).json({ error: 'Forbidden' });
      }
    } else if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'lobbyId is required' });
    }

    const analytics = await getLobbyAnalytics({
      lobbyId,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
    });

    res.json({ analytics });
  } catch (err) {
    next(err);
  }
});

// Expire inactive lobbies — admin only
router.post('/expire-inactive', async (req, res, next) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const expiredCount = await expireInactiveLobbies();
    res.json({ expiredCount });
  } catch (err) {
    next(err);
  }
});

// ── Trial room ────────────────────────────────────────────────
router.get('/trial-room/:roomId', async (req, res) => {
  try {
    const room = await getTrialRoom(req.params.roomId);
    if (!room) return res.status(404).json({ error: 'Trial room not found or expired' });

    const userId = req.user.id;
    const isParticipant = room.fromUserId === userId || room.toUserId === userId;
    if (!isParticipant) return res.status(403).json({ error: 'Not a participant' });

    res.json({ room });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Lobby eligibility ─────────────────────────────────────────
router.get('/eligibility', async (req, res, next) => {
  try {
    const result = await getLobbyEligibility(req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ── Blocks ────────────────────────────────────────────────────
router.get('/blocks', async (req, res, next) => {
  try {
    const blocks = await blockService.getMyBlocks(req.user.id);
    res.json({ blocks });
  } catch (err) {
    next(err);
  }
});

router.post('/block/:userId', async (req, res, next) => {
  try {
    const { userId: targetId } = req.params;
    if (!targetId) return res.status(400).json({ error: 'Missing userId' });
    await blockService.blockUser(req.user.id, targetId);
    res.json({ ok: true });
  } catch (err) {
    if (err.message === 'Cannot block yourself') return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.delete('/block/:userId', async (req, res, next) => {
  try {
    const { userId: targetId } = req.params;
    if (!targetId) return res.status(400).json({ error: 'Missing userId' });
    await blockService.unblockUser(req.user.id, targetId);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ── Reports ───────────────────────────────────────────────────
router.post('/report/:userId', async (req, res, next) => {
  try {
    const { userId: targetId } = req.params;
    if (!targetId) return res.status(400).json({ error: 'Missing userId' });

    const { reason, details, context } = req.body ?? {};
    if (!reason) return res.status(400).json({ error: 'reason is required' });

    await blockService.reportUser(req.user.id, targetId, { reason, details, context });
    res.json({ ok: true });
  } catch (err) {
    if (err.message === 'Cannot report yourself') return res.status(400).json({ error: err.message });
    next(err);
  }
});

// ── Link-based lobby invite ───────────────────────────────────
//
// Flow:
//   1. POST /invite/create  — inviter generates a unique code + link to share externally
//   2. GET  /invite/:code   — invitee previews the invite (inviter profile, expiry)
//   3. POST /invite/:code/accept — invitee accepts; trial room goes active; both navigate to it

router.post('/invite/create', async (req, res, next) => {
  try {
    const redis = getRedis();
    const userId = req.user.id;
    const fromKey = lobbyInviteFromKey(userId);

    const eligibility = await getLobbyEligibility(userId);
    if (!eligibility.eligible) {
      return res.status(403).json({
        error: 'You are not eligible to create lobby invites',
        reason: eligibility.reason,
      });
    }

    // Reuse if an active invite already exists for this user
    const existingRoomId = await redis.get(fromKey);
    if (existingRoomId) {
      const raw = await redis.get(trialRoomKey(existingRoomId));
      if (raw) {
        const invite = JSON.parse(raw);
        if (invite.status === 'pending' && invite.inviteCode) {
          const ttl = await redis.ttl(trialRoomKey(existingRoomId));
          return res.json({ inviteCode: invite.inviteCode, expiresIn: Math.max(0, ttl) });
        }
      }
      // Stale fromKey — remove it so we can create a fresh invite
      await redis.del(fromKey);
    }

    // Require a complete public profile
    const { rows } = await query(
      `SELECT display_name, avatar_url, bio, interests, city_region,
              EXTRACT(YEAR FROM AGE(NOW(), date_of_birth))::int AS age
       FROM public_profiles
       WHERE user_id = $1 AND is_complete = TRUE`,
      [userId]
    );
    if (!rows[0]) return res.status(400).json({ error: 'Complete your profile first' });
    const profile = rows[0];

    const roomId = crypto.randomUUID();
    const inviteCode = crypto.randomBytes(6).toString('hex'); // 12-char hex, same format as couple codes

    // Capture the lobby the inviter is currently in (so we can return both users there)
    let originLobbyId = null;
    let originLobbyName = null;
    try {
      const currentLobbyId = await redis.get(lobbyUserRoomKey(userId));
      if (currentLobbyId) {
        originLobbyId = currentLobbyId;
        const lobbyMeta = await getLobbyMetadata(currentLobbyId);
        originLobbyName = lobbyMeta?.name || null;
      }
    } catch {
      // Non-critical — invite still works without origin tracking
    }

    const inviteData = {
      roomId,
      inviteCode,
      fromUserId: userId,
      toUserId: null,   // unknown until accepted via link
      fromProfile: {
        display_name: profile.display_name,
        avatar_url: profile.avatar_url,
        bio: profile.bio,
        interests: profile.interests,
        age: profile.age,
        city_region: profile.city_region,
      },
      originLobbyId,
      originLobbyName,
      status: 'pending',
      createdAt: Date.now(),
    };

    await Promise.all([
      redis.setex(trialRoomKey(roomId), LINK_INVITE_TTL, JSON.stringify(inviteData)),
      redis.setex(fromKey, LINK_INVITE_TTL, roomId),
      redis.setex(lobbyInviteCodeKey(inviteCode), LINK_INVITE_TTL, roomId),
    ]);

    setTimeout(async () => {
      try {
        const r = getRedis();
        const still = await r.get(trialRoomKey(roomId));
        if (!still) return;
        const parsed = JSON.parse(still);
        if (parsed.status !== 'pending') return;

        await Promise.all([
          r.del(trialRoomKey(roomId)),
          r.del(fromKey),
          r.del(lobbyInviteCodeKey(inviteCode)),
        ]);

        const io = getIO();
        io.to(`user:${userId}`).emit('lobby:invite_expired', { roomId });
      } catch {
        // best effort
      }
    }, LINK_INVITE_TTL * 1000);

    res.json({ inviteCode, expiresIn: LINK_INVITE_TTL });
  } catch (err) {
    next(err);
  }
});

router.get('/invite/:inviteCode', async (req, res, next) => {
  try {
    const redis = getRedis();
    const { inviteCode } = req.params;

    const roomId = await redis.get(lobbyInviteCodeKey(inviteCode));
    if (!roomId) return res.status(404).json({ error: 'Invite not found or expired' });

    const raw = await redis.get(trialRoomKey(roomId));
    if (!raw) return res.status(404).json({ error: 'Invite not found or expired' });

    const inviteData = JSON.parse(raw);
    if (inviteData.status !== 'pending') {
      return res.status(410).json({ error: 'Invite has already been used' });
    }
    const ttl = await redis.ttl(trialRoomKey(roomId));
    res.json({
      invite: {
        roomId,
        inviteCode,
        fromProfile: inviteData.fromProfile,
        isOwnInvite: inviteData.fromUserId === req.user.id,
        expiresIn: Math.max(0, ttl),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/invite/:inviteCode/accept', async (req, res, next) => {
  try {
    const redis = getRedis();
    const { inviteCode } = req.params;
    const userId = req.user.id;

    const roomId = await redis.get(lobbyInviteCodeKey(inviteCode));
    if (!roomId) return res.status(404).json({ error: 'Invite not found or expired' });

    const raw = await redis.get(trialRoomKey(roomId));
    if (!raw) return res.status(404).json({ error: 'Invite not found or expired' });

    const inviteData = JSON.parse(raw);
    if (inviteData.status !== 'pending') return res.status(410).json({ error: 'Invite has already been used' });
    if (inviteData.fromUserId === userId) return res.status(400).json({ error: 'Cannot accept your own invite' });
    if (inviteData.toUserId && inviteData.toUserId !== userId) {
      return res.status(403).json({ error: 'This invite was not sent to you' });
    }

    const eligibility = await getLobbyEligibility(userId);
    if (!eligibility.eligible) {
      return res.status(403).json({
        error: 'You are not eligible to accept lobby invites',
        reason: eligibility.reason,
      });
    }

    // Block enforcement — both directions
    const [myBlocks, theirBlocks] = await Promise.all([
      blockService.getBlockList(userId),
      blockService.getBlockList(inviteData.fromUserId),
    ]);
    if (myBlocks.includes(inviteData.fromUserId)) {
      return res.status(403).json({ error: 'You have blocked this user.', code: 'USER_BLOCKED' });
    }
    if (theirBlocks.includes(userId)) {
      return res.status(403).json({ error: 'This user has blocked you.', code: 'BLOCKED_BY_USER' });
    }

    const io = getIO();
    const senderSockets = io
      ? await io.in(`user:${inviteData.fromUserId}`).fetchSockets().catch(() => [])
      : [];
    if (!senderSockets?.length) {
      const fromKey = lobbyInviteFromKey(inviteData.fromUserId);
      await Promise.all([
        redis.del(trialRoomKey(roomId)),
        redis.del(fromKey),
        redis.del(lobbyInviteCodeKey(inviteCode)),
        redis.del(lobbyInviteToKey(userId)),
        inviteData.toUserId ? redis.del(lobbyInviteToKey(inviteData.toUserId)) : Promise.resolve(),
      ]);
      return res.status(409).json({ error: 'User left before you could join', reason: 'sender_left' });
    }

    const { roomId: privateRoomId, coupleId } = await createCoupleFromTrial(
      inviteData.fromUserId,
      userId,
      roomId,
      {
        originLobbyId:   inviteData.originLobbyId   || null,
        originLobbyName: inviteData.originLobbyName || null,
      },
    );

    // Reserve lobby slots so origin lobby count stays consistent
    try {
      if (inviteData.originLobbyId) {
        await reserveLobbySlots(
          inviteData.originLobbyId,
          inviteData.fromUserId,
          userId,
          privateRoomId,
        );
      }
    } catch (err) {
      console.error('Slot reservation failed:', err);
    }

    try {
      await incrementMatchedPairs();
    } catch (err) {
      console.error('Pairs counter failed:', err);
    }

    try {
      await incrementLobbyMatchedPairs(inviteData?.lobbyId);
    } catch (err) {
      console.error('Lobby pairs counter failed:', err);
    }

    const fromKey = lobbyInviteFromKey(inviteData.fromUserId);
    const ops = [
      redis.del(trialRoomKey(roomId)),
      redis.del(fromKey),
      redis.del(lobbyInviteCodeKey(inviteCode)),
      redis.del(lobbyInviteToKey(userId)),
    ];
    if (inviteData.toUserId) ops.push(redis.del(lobbyInviteToKey(inviteData.toUserId)));
    await Promise.all(ops);

    // Notify both participants to auto-join.
    try {
      emitPrivateRoomJoin(io, [inviteData.fromUserId, userId], privateRoomId);
    } catch {
      // Inviter not connected — they'll find the accepted state when they reconnect
    }

    res.json({ roomId: privateRoomId, roomUrl: privateRoomUrl(privateRoomId), coupleId });
  } catch (err) {
    next(err);
  }
});

// ── Activate an accepted trial room ──────────────────────────
//
// Either participant can call this after the invite has been accepted.
// Transitions status: 'accepted' → 'active' and notifies both users via socket.

router.post('/trial-room/:roomId/start', async (req, res, next) => {
  try {
    const redis = getRedis();
    const { roomId } = req.params;
    const userId = req.user.id;

    const raw = await redis.get(trialRoomKey(roomId));
    if (!raw) return res.status(404).json({ error: 'Trial room not found or expired' });

    const roomData = JSON.parse(raw);
    if (roomData.fromUserId !== userId && roomData.toUserId !== userId) {
      return res.status(403).json({ error: 'Not a participant' });
    }
    if (roomData.status === 'active') {
      return res.json({
        roomId,
        roomUrl: privateRoomUrl(roomId),
        alreadyActive: true,
      });
    }
    if (roomData.status !== 'accepted') {
      return res.status(409).json({ error: `Cannot start a room with status '${roomData.status}'` });
    }

    const activeData = {
      ...roomData,
      status: 'active',
      startedAt: Date.now(),
      user1StayLonger: false,
      user2StayLonger: false,
    };

    await redis.setex(trialRoomKey(roomId), TRIAL_TTL, JSON.stringify(activeData));

    // Notify both participants so either can navigate to the trial room
    try {
      const io = getIO();
      emitPrivateRoomJoin(io, [roomData.fromUserId, roomData.toUserId], roomId);
    } catch {
      // best effort
    }

    res.json({ roomId, roomUrl: privateRoomUrl(roomId) });
  } catch (err) {
    next(err);
  }
});

export default router;
