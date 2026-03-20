const boardStrokesByRoom = new Map();
const MAX_STROKES_PER_ROOM = 5000;

function normalizeBoard(board) {
  if (typeof board !== 'string') return 'whiteboard';
  const value = board.trim().toLowerCase();
  if (!value) return 'whiteboard';
  return value.slice(0, 24);
}

function getBoardStoreKey(roomId, board) {
  return `${roomId}::${normalizeBoard(board)}`;
}

function sanitizeStroke(data = {}) {
  const {
    x0,
    y0,
    x1,
    y1,
    color,
    size,
  } = data;

  const numericValues = [x0, y0, x1, y1];
  if (!numericValues.every((value) => Number.isFinite(value))) {
    return null;
  }

  const safeColor = typeof color === 'string' ? color.trim().slice(0, 32) : '#ffffff';
  const safeSize = Number.isFinite(size) ? Math.min(Math.max(size, 1), 32) : 3;

  return {
    x0,
    y0,
    x1,
    y1,
    color: safeColor || '#ffffff',
    size: safeSize,
  };
}

function getRoomStrokes(roomId, board = 'whiteboard') {
  const storeKey = getBoardStoreKey(roomId, board);
  if (!boardStrokesByRoom.has(storeKey)) {
    boardStrokesByRoom.set(storeKey, []);
  }
  return boardStrokesByRoom.get(storeKey);
}

export function registerWhiteboardHandlers(io, socket) {
  const emitBoardState = (roomId, board = 'whiteboard') => {
    if (!roomId) return;
    const normalizedBoard = normalizeBoard(board);
    const strokes = boardStrokesByRoom.get(getBoardStoreKey(roomId, normalizedBoard)) || [];
    socket.emit('load-board', { roomId, board: normalizedBoard, strokes });
  };

  socket.on('room:join', (roomId) => {
    emitBoardState(roomId);
  });

  socket.on('load-board', (payload = {}) => {
    const roomId = payload.roomId || socket.roomId;
    const board = payload.board || 'whiteboard';
    if (!roomId || socket.roomId !== roomId) return;
    emitBoardState(roomId, board);
  });

  socket.on('draw', (payload = {}) => {
    const roomId = payload.roomId || socket.roomId;
    const board = payload.board || 'whiteboard';
    const normalizedBoard = normalizeBoard(board);
    if (!roomId || socket.roomId !== roomId) return;

    const stroke = sanitizeStroke(payload.data);
    if (!stroke) return;

    const strokes = getRoomStrokes(roomId, normalizedBoard);
    strokes.push(stroke);
    if (strokes.length > MAX_STROKES_PER_ROOM) {
      strokes.shift();
    }

    socket.to(roomId).emit('draw', {
      roomId,
      board: normalizedBoard,
      data: stroke,
    });
  });

  socket.on('clear-board', (payload = {}) => {
    const roomId = payload.roomId || socket.roomId;
    const board = payload.board || 'whiteboard';
    const normalizedBoard = normalizeBoard(board);
    if (!roomId || socket.roomId !== roomId) return;

    boardStrokesByRoom.set(getBoardStoreKey(roomId, normalizedBoard), []);
    io.to(roomId).emit('clear-board', { roomId, board: normalizedBoard });
  });
}
