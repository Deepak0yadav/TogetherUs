import { useCallback, useEffect } from "react";
import { useAuthStore } from "../store/authStore";
import { useArcadeStore } from "../store/arcadeStore";
import { extractRoomCodeFromInviteInput } from "../utils/gameParser";

function titleFromSlug(gameSlug: string) {
  if (!gameSlug) return "a game";
  return gameSlug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function normalizeInvitePayload(payload: any = {}) {
  const gameSlug = String(payload.gameSlug || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  if (!gameSlug) return null;

  const inviteData = String(payload.inviteData ?? payload.roomCode ?? "").trim();
  return {
    senderId: payload.senderId ?? payload.hostId ?? null,
    senderName: payload.senderName || payload.hostName || "Your partner",
    gameSlug,
    gameTitle: payload.gameTitle || titleFromSlug(gameSlug),
    inviteData,
    roomCode: extractRoomCodeFromInviteInput(inviteData),
    sentAt: Number(payload.sentAt) || Date.now(),
  };
}

export function useArcadeMultiplayer(
  socket: any,
  options: { enableListener?: boolean } = {},
) {
  const { enableListener = true } = options;
  const user = useAuthStore((state) => state.user);
  const setIncomingInvite = useArcadeStore((state) => state.setIncomingInvite);
  const openArcade = useArcadeStore((state) => state.openArcade);
  const dismissInvite = useArcadeStore((state) => state.dismissInvite);

  const broadcastGameInvite = useCallback(
    (gameSlug: string, inviteData = "") => {
      const normalizedSlug = String(gameSlug || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "");
      if (!socket?.emit || !normalizedSlug) return false;

      const payload = {
        senderId: user?.id || null,
        senderName: user?.name || user?.email?.split("@")[0] || "Your partner",
        gameSlug: normalizedSlug,
        inviteData: String(inviteData || "").trim(),
      };
      socket.emit("send_game_invite", payload);
      return true;
    },
    [socket, user?.email, user?.id, user?.name],
  );

  const joinIncomingInvite = useCallback(
    (invitePayload: any) => {
      const invite = normalizeInvitePayload(invitePayload);
      if (!invite) return false;
      openArcade(invite.gameSlug, invite.inviteData);
      dismissInvite();
      return true;
    },
    [dismissInvite, openArcade],
  );

  useEffect(() => {
    if (!enableListener || !socket?.on) return;

    const handleInvite = (rawPayload: any) => {
      const invite = normalizeInvitePayload(rawPayload);
      if (!invite) return;
      if (invite.senderId && user?.id && String(invite.senderId) === String(user.id)) {
        return;
      }
      setIncomingInvite(invite);
    };

    socket.on("receive_game_invite", handleInvite);
    return () => {
      socket?.off?.("receive_game_invite", handleInvite);
    };
  }, [enableListener, setIncomingInvite, socket, user?.id]);

  return {
    broadcastGameInvite,
    joinIncomingInvite,
  };
}
