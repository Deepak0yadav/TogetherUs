const MAX_GAME_SLUG_LENGTH = 120;
const MAX_NAME_LENGTH = 80;
const MAX_GAME_CHAT_TEXT = 300;
const MAX_GAME_CHAT_HISTORY = 50;

// Ephemeral per-room game chat — cleared when both users leave
const gameChatHistory = new Map();

// Last game selection per room — so late-joining sockets can catch up
const pendingGameSelect = new Map();

function sanitizeString(value, maxLength) {
  if (value == null) return "";
  return String(value).trim().slice(0, maxLength);
}

function sanitizeSlug(value) {
  return sanitizeString(value, MAX_GAME_SLUG_LENGTH)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
}

function normalizeSenderName(socket, payload) {
  const fromPayload = sanitizeString(payload?.senderName, MAX_NAME_LENGTH);
  if (fromPayload) return fromPayload;
  return (
    sanitizeString(socket.user?.name, MAX_NAME_LENGTH) ||
    sanitizeString(socket.user?.email?.split("@")[0], MAX_NAME_LENGTH) ||
    "Your partner"
  );
}

export function registerArcadeHandlers(io, socket) {
  async function getRoomUsers() {
    if (!socket.roomId) return [];
    const roomSockets = await io.in(socket.roomId).fetchSockets();
    return roomSockets.map((s) => ({
      socketId: s.id,
      isMobile: Boolean(s.user?.isMobile),
    }));
  }
  // Host picked a game — notify partner with a toast + cache for late joiners
  socket.on("game:select", async (payload = {}, cb) => {
    if (!socket.roomId) { cb?.({ error: "Not in a room" }); return; }
    const roomUsers = await getRoomUsers();
    const hasMobileUser = roomUsers.some((user) => user.isMobile);
    if (hasMobileUser) {
      socket.emit("error", "Game not allowed when a mobile user is present");
      cb?.({ error: "Game not allowed when a mobile user is present" });
      return;
    }
    const gameSlug = sanitizeSlug(payload.gameSlug);
    if (!gameSlug) { cb?.({ error: "Invalid game slug" }); return; }
    const data = {
      gameSlug,
      senderName: normalizeSenderName(socket, payload),
      senderUserId: socket.user?.id,
      sentAt: Date.now(),
    };
    // Cache so a partner who connects late can still get the invite
    pendingGameSelect.set(socket.roomId, data);
    roomUsers.forEach((user) => {
      if (!user.isMobile && user.socketId !== socket.id) {
        io.to(user.socketId).emit("game:select", data);
      }
    });
    cb?.({ ok: true });
  });

  // Partner fetches any missed invite on connect.
  // Accepts roomId from client because socket.roomId may not be set yet
  // (this can arrive before room:join completes on the backend).
  socket.on("game:select:fetch", (payload, cb) => {
    if (typeof cb !== "function") return;
    if (socket.user?.isMobile) {
      socket.emit("error", "Mobile users cannot join the game");
      cb(null);
      return;
    }
    // Prefer socket.roomId (set after room:join), fall back to client-provided roomId
    const roomId = socket.roomId || (typeof payload === "string" ? payload : payload?.roomId);
    if (!roomId) { cb(null); return; }
    const pending = pendingGameSelect.get(roomId);
    // Only deliver if sent within last 30 seconds AND not by this user
    if (
      pending &&
      (Date.now() - pending.sentAt) < 30_000 &&
      pending.senderUserId !== socket.user?.id
    ) {
      cb(pending);
    } else {
      cb(null);
    }
  });

  // Ephemeral in-game chat — NOT stored in the main chat history
  socket.on("game:chat:message", async (payload = {}) => {
    if (!socket.roomId) return;
    if (socket.user?.isMobile) {
      socket.emit("error", "Mobile users cannot join the game");
      return;
    }
    const text = sanitizeString(payload.text, MAX_GAME_CHAT_TEXT);
    if (!text) return;

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userName: socket.user?.name || socket.user?.email?.split("@")[0] || "Player",
      text,
      ts: Date.now(),
    };

    if (!gameChatHistory.has(socket.roomId)) gameChatHistory.set(socket.roomId, []);
    const history = gameChatHistory.get(socket.roomId);
    history.push(msg);
    if (history.length > MAX_GAME_CHAT_HISTORY) history.shift();

    const roomUsers = await getRoomUsers();
    roomUsers.forEach((user) => {
      if (!user.isMobile) {
        io.to(user.socketId).emit("game:chat:message", msg);
      }
    });
  });

  socket.on("game:chat:history", (_, cb) => {
    if (typeof cb !== "function") return;
    if (socket.user?.isMobile) {
      socket.emit("error", "Mobile users cannot join the game");
      cb([]);
      return;
    }
    const history = gameChatHistory.get(socket.roomId) || [];
    cb(history.slice(-MAX_GAME_CHAT_HISTORY));
  });

  // Clear ephemeral game chat when user disconnects (room cleans up naturally)
  socket.on("disconnect", () => {
    if (!socket.roomId) return;
    // Only clear if no sockets remain in the room
    const room = io.sockets.adapter.rooms.get(socket.roomId);
    if (!room || room.size === 0) {
      gameChatHistory.delete(socket.roomId);
      pendingGameSelect.delete(socket.roomId);
    }
  });
}
