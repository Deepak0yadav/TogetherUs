import Redis from 'ioredis';

let redis;

export function getRedis() {
  if (!redis) {
    const url = process.env.REDIS_URL || 'redis://localhost:6379';
    redis = new Redis(url);
  }
  return redis;
}

export async function initRedis() {
  const r = getRedis();
  await r.ping();
  return r;
}

export const roomPositionsKey = (roomId) => `room:${roomId}:positions`;
export const activeZoneKey = (roomId) => `room:${roomId}:active_zone`;
export const watchStateKey = (roomId) => `room:${roomId}:watch`;
export const watchTabKey = (roomId) => `room:${roomId}:watch-tab`;
export const focusStateKey = (roomId) => `room:${roomId}:focus`;
export const musicStateKey = (roomId) => `room:${roomId}:music`;
export const pdfStateKey = (roomId) => `room:${roomId}:pdf`;
export const chatE2EEKeysKey = (roomId) => `chat:e2ee:keys:${roomId}`;
export const chatHistoryVisibleSinceKey = (roomId) => `chat:history:visible-since:${roomId}`;

// Lobby discovery keys (legacy — kept for any external references)
export const lobbyActiveKey = () => `lobby:active`;
export const lobbyPositionKey = (userId) => `lobby:pos:${userId}`;

// Sharded lobby keys
export const lobbyRoomsKey = () => `lobby:rooms`;
export const lobbyInstanceActiveKey = (lobbyId) => `lobby:${lobbyId}:active`;
export const lobbyInstancePositionKey = (lobbyId, userId) => `lobby:${lobbyId}:pos:${userId}`;
export const lobbyUserRoomKey = (userId) => `lobby:user:${userId}:room`;

export const trialRoomKey = (roomId) => `trial:room:${roomId}`;
export const trialStayKey = (roomId) => `trial:stay:${roomId}`;

// Lobby invite tracking keys
export const lobbyInviteFromKey = (userId) => `lobby:invite:from:${userId}`;
export const lobbyInviteToKey = (userId) => `lobby:invite:to:${userId}`;
export const lobbyInviteCooldownKey = (uid1, uid2) => {
  const [a, b] = [uid1, uid2].sort();
  return `lobby:invite:cooldown:${a}:${b}`;
};
// Short invite code → roomId index (used by shareable link invites)
export const lobbyInviteCodeKey = (inviteCode) => `lobby:invite:code:${inviteCode}`;

// Lobby jukebox queue (shared song queue per lobby shard)
export const lobbyMusicQueueKey = (lobbyId) => `lobby:${lobbyId}:music:queue`;
// Skip-vote state for the currently playing track (keyed by roomId)
export const lobbyMusicSkipVotesKey = (roomId) => `room:${roomId}:music:skip-votes`;

// Lobby ephemeral chat — used only in the cluster-resilient (Redis-backed) path.
// The single-server path uses in-memory state; see lobby-chat-handlers.js.
export const lobbyChatRateLimitKey = (userId) => `lobby:chat:ratelimit:${userId}`;
export const lobbyChatBurstKey = (userId) => `lobby:chat:burst:${userId}`;

// Lobby DM consent keys — pair-based, sorted so key is order-independent.
// lobbyDmRequestKey: pending DM request from requester to target, TTL 120 s.
//   Value = requesterId (lets the respond handler verify direction).
// lobbyDmApprovedKey: approved chat pair, TTL 24 h.
//   Value = "1".
export const lobbyDmRequestKey = (uid1, uid2) => {
  const [a, b] = [uid1, uid2].sort();
  return `lobby:dm:req:${a}:${b}`;
};
export const lobbyDmApprovedKey = (uid1, uid2) => {
  const [a, b] = [uid1, uid2].sort();
  return `lobby:dm:approved:${a}:${b}`;
};

// Private-pairs count keys — track how many couples are currently in private rooms per lobby.
// lobbyPrivatePairsKey: Redis Set of active private roomIds for a lobby shard.
// privateRoomLobbyKey: stores which lobbyId a private room originated from.
export const lobbyPrivatePairsKey = (lobbyId) => `lobby:${lobbyId}:private_pairs`;
export const privateRoomLobbyKey = (roomId) => `private_room:${roomId}:lobby`;
