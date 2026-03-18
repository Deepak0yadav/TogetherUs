const DEFAULT_SPAWN_X = 1488;
const DEFAULT_SPAWN_Y = 944;
const SPAWN_OFFSETS = [
  [0, 0],
  [32, 0],
  [-32, 0],
  [0, 32],
  [32, 32],
  [-32, 32],
];

const roomPresence = new Map();

function getRoomMap(roomId) {
  let roomMap = roomPresence.get(roomId);
  if (!roomMap) {
    roomMap = new Map();
    roomPresence.set(roomId, roomMap);
  }
  return roomMap;
}

export function getRoomPresence(roomId) {
  const roomMap = roomPresence.get(roomId);
  if (!roomMap) return {};
  return Object.fromEntries(roomMap.entries());
}

export function ensureRoomPresence(roomId, user, character = null) {
  const roomMap = getRoomMap(roomId);
  const existing = roomMap.get(user.id);
  if (existing) {
    if (character) {
      existing.character = {
        ...existing.character,
        ...character,
      };
      roomMap.set(user.id, existing);
    }
    return existing;
  }

  const [offsetX, offsetY] = SPAWN_OFFSETS[roomMap.size % SPAWN_OFFSETS.length];
  const state = {
    userId: user.id,
    name: user.name,
    x: DEFAULT_SPAWN_X + offsetX,
    y: DEFAULT_SPAWN_Y + offsetY,
    direction: 'down',
    emote: null,
    character: {
      palette: character?.palette || 'default',
      gender: character?.gender || 'male',
    },
    updatedAt: Date.now(),
  };
  roomMap.set(user.id, state);
  return state;
}

export function updateRoomPresence(roomId, userId, nextState) {
  const roomMap = getRoomMap(roomId);
  const previous = roomMap.get(userId) || {};
  const merged = {
    ...previous,
    ...nextState,
    updatedAt: Date.now(),
  };
  roomMap.set(userId, merged);
  return merged;
}

export function removeRoomPresence(roomId, userId) {
  const roomMap = roomPresence.get(roomId);
  if (!roomMap) return {};
  roomMap.delete(userId);
  if (roomMap.size === 0) {
    roomPresence.delete(roomId);
    return {};
  }
  return Object.fromEntries(roomMap.entries());
}
