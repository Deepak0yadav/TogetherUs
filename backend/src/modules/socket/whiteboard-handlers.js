const boardScenesByRoom = new Map();
const boardSceneTouchedAt = new Map();
const boardSceneSerializedByRoom = new Map();
const MAX_BOARD_ELEMENTS = 2500;
const MAX_BOARD_FILES = 24;
const MAX_SCENE_BYTES = 1_500_000;
const MAX_SCENES_IN_MEMORY = 300;
const SCENE_TTL_MS = 6 * 60 * 60 * 1000;

function normalizeRoomId(roomId) {
  if (roomId === null || roomId === undefined) return '';
  return String(roomId).trim();
}

function normalizeBoard(board) {
  if (typeof board !== 'string') return 'whiteboard';
  const value = board.trim().toLowerCase();
  if (!value) return 'whiteboard';
  return value.slice(0, 24);
}

function normalizeJoinedRoomId(payload) {
  if (typeof payload === 'string') return normalizeRoomId(payload);
  if (payload && typeof payload === 'object' && typeof payload.roomId === 'string') {
    return normalizeRoomId(payload.roomId);
  }
  return '';
}

function resolveBoardRoomId(socket, clientRoomId) {
  const joinedRoomId = normalizeRoomId(socket.roomId);
  const requestedRoomId = normalizeRoomId(clientRoomId);

  if (!joinedRoomId) return '';
  if (!requestedRoomId) return joinedRoomId;

  return joinedRoomId === requestedRoomId ? joinedRoomId : '';
}

function getBoardStoreKey(roomId, board) {
  return `${normalizeRoomId(roomId)}::${normalizeBoard(board)}`;
}

function touchScene(storeKey) {
  boardSceneTouchedAt.set(storeKey, Date.now());
}

function pruneSceneCache() {
  const now = Date.now();

  for (const [storeKey, touchedAt] of boardSceneTouchedAt.entries()) {
    if (now - touchedAt > SCENE_TTL_MS) {
      boardSceneTouchedAt.delete(storeKey);
      boardScenesByRoom.delete(storeKey);
      boardSceneSerializedByRoom.delete(storeKey);
    }
  }

  if (boardScenesByRoom.size <= MAX_SCENES_IN_MEMORY) {
    return;
  }

  const entries = [...boardSceneTouchedAt.entries()].sort((a, b) => a[1] - b[1]);
  const overflow = boardScenesByRoom.size - MAX_SCENES_IN_MEMORY;

  for (let i = 0; i < overflow && i < entries.length; i += 1) {
    const [storeKey] = entries[i];
    boardSceneTouchedAt.delete(storeKey);
    boardScenesByRoom.delete(storeKey);
    boardSceneSerializedByRoom.delete(storeKey);
  }
}

function setRoomScene(roomId, board = 'whiteboard', scene, serialized = null) {
  const storeKey = getBoardStoreKey(normalizeRoomId(roomId), board);
  boardScenesByRoom.set(storeKey, scene);
  boardSceneSerializedByRoom.set(
    storeKey,
    typeof serialized === 'string' ? serialized : JSON.stringify(scene)
  );
  touchScene(storeKey);
  pruneSceneCache();
}

function sanitizeBoardColor(color) {
  if (typeof color !== 'string') return '#ffffff';
  const trimmed = color.trim();
  if (!trimmed) return '#ffffff';
  return trimmed.slice(0, 32);
}

function sanitizeBoardName(name) {
  if (typeof name !== 'string') return 'Shared Whiteboard';
  const trimmed = name.trim();
  if (!trimmed) return 'Shared Whiteboard';
  return trimmed.slice(0, 80);
}

function sanitizeScene(scene = {}) {
  if (!scene || typeof scene !== 'object') {
    return null;
  }

  const elements = Array.isArray(scene.elements)
    ? scene.elements.slice(0, MAX_BOARD_ELEMENTS)
    : [];

  const files = scene.files && typeof scene.files === 'object'
    ? Object.fromEntries(Object.entries(scene.files).slice(0, MAX_BOARD_FILES))
    : {};

  const safeScene = {
    elements,
    files,
    appState: {
      viewBackgroundColor: sanitizeBoardColor(scene.appState?.viewBackgroundColor),
      name: sanitizeBoardName(scene.appState?.name),
    },
  };

  const serialized = JSON.stringify(safeScene);
  if (serialized.length > MAX_SCENE_BYTES) {
    return null;
  }

  return {
    scene: safeScene,
    serialized,
  };
}

function getRoomScene(roomId, board = 'whiteboard') {
  const normalizedRoomId = normalizeRoomId(roomId);
  const storeKey = getBoardStoreKey(normalizedRoomId, board);
  if (!boardScenesByRoom.has(storeKey)) {
    setRoomScene(normalizedRoomId, board, {
      elements: [],
      files: {},
      appState: {
        viewBackgroundColor: '#ffffff',
        name: 'Shared Whiteboard',
      },
    });
  } else {
    touchScene(storeKey);
  }
  return boardScenesByRoom.get(storeKey);
}

function getRoomSceneSerialized(roomId, board = 'whiteboard') {
  const normalizedRoomId = normalizeRoomId(roomId);
  const storeKey = getBoardStoreKey(normalizedRoomId, board);
  return boardSceneSerializedByRoom.get(storeKey) || '';
}

export function clearWhiteboardRoomState(roomId) {
  const normalizedRoomId = normalizeRoomId(roomId);
  if (!normalizedRoomId) return;

  const prefix = `${normalizedRoomId}::`;
  for (const key of [...boardScenesByRoom.keys()]) {
    if (!key.startsWith(prefix)) continue;
    boardScenesByRoom.delete(key);
    boardSceneSerializedByRoom.delete(key);
    boardSceneTouchedAt.delete(key);
  }
}

export function registerWhiteboardHandlers(io, socket) {
  const emitBoardState = (roomId, board = 'whiteboard') => {
    const normalizedRoomId = normalizeRoomId(roomId);
    if (!normalizedRoomId) return;

    const normalizedBoard = normalizeBoard(board);
    const scene = getRoomScene(normalizedRoomId, normalizedBoard);
    socket.emit('load-board', {
      roomId: normalizedRoomId,
      board: normalizedBoard,
      scene,
    });
  };

  // Open whiteboard UI for everyone in the room when one user opens it.
  socket.on('whiteboard:open', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('whiteboard:open');
  });

  socket.on('whiteboard:close', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('whiteboard:close');
  });

  socket.on('room:join', (payload) => {
    const roomId = normalizeJoinedRoomId(payload);
    emitBoardState(roomId);
  });

  socket.on('load-board', (payload = {}) => {
    const roomId = resolveBoardRoomId(socket, payload.roomId);
    const board = payload.board || 'whiteboard';
    if (!roomId) return;

    emitBoardState(roomId, board);
  });

  socket.on('board:scene', (payload = {}) => {
    const roomId = resolveBoardRoomId(socket, payload.roomId);
    const board = payload.board || 'whiteboard';
    const normalizedBoard = normalizeBoard(board);
    if (!roomId) return;

    const sanitized = sanitizeScene(payload.scene);
    if (!sanitized) return;

    const { scene, serialized } = sanitized;
    if (serialized === getRoomSceneSerialized(roomId, normalizedBoard)) {
      touchScene(getBoardStoreKey(roomId, normalizedBoard));
      return;
    }

    setRoomScene(roomId, normalizedBoard, scene, serialized);

    socket.to(roomId).emit('board:scene', {
      roomId,
      board: normalizedBoard,
      scene,
    });
  });

  socket.on('clear-board', (payload = {}) => {
    const roomId = resolveBoardRoomId(socket, payload.roomId);
    const board = payload.board || 'whiteboard';
    const normalizedBoard = normalizeBoard(board);
    if (!roomId) return;

    setRoomScene(roomId, normalizedBoard, {
      elements: [],
      files: {},
      appState: {
        viewBackgroundColor: '#ffffff',
        name: 'Shared Whiteboard',
      },
    });

    io.to(roomId).emit('clear-board', { roomId, board: normalizedBoard });
  });
}
