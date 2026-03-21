const MAX_GAME_SLUG_LENGTH = 120;
const MAX_INVITE_DATA_LENGTH = 2048;
const MAX_NAME_LENGTH = 80;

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

function normalizeInvitePayload(socket, payload = {}) {
  const gameSlug = sanitizeSlug(payload.gameSlug);
  if (!gameSlug) return null;

  const inviteCode =
    sanitizeString(payload.inviteCode, MAX_INVITE_DATA_LENGTH) ||
    sanitizeString(payload.inviteData, MAX_INVITE_DATA_LENGTH);

  return {
    senderId: sanitizeString(payload.senderId, 128) || socket.user?.id || null,
    senderName: normalizeSenderName(socket, payload),
    gameSlug,
    inviteCode,
    inviteData: inviteCode,
    sentAt: Date.now(),
  };
}

export function registerArcadeHandlers(io, socket) {
  const handleInviteBroadcast = (payload = {}, cb) => {
    if (!socket.roomId) {
      cb?.({ error: "Not in a room" });
      return;
    }

    const normalized = normalizeInvitePayload(socket, payload);
    if (!normalized) {
      cb?.({ error: "Invalid invite payload" });
      return;
    }

    socket.to(socket.roomId).emit("receive_game_invite", normalized);
    cb?.({ ok: true });
  };

  socket.on("broadcast_game_invite", handleInviteBroadcast);
  socket.on("send_game_invite", handleInviteBroadcast);
}
