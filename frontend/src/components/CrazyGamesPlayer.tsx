import { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "../store/authStore";
import {
  extractRoomCodeFromInviteInput,
  formatGameEmbedUrl,
} from "../utils/gameParser";

interface CrazyGamesPlayerProps {
  activeGameSlug: string;
  title?: string;
  roomCode?: string;
  onRoomCodeChange?: (code: string) => void;
  socket?: any;
  onBack: () => void;
  onClose: () => void;
}

export default function CrazyGamesPlayer({
  activeGameSlug,
  title = "Arcade Game",
  roomCode = "",
  onRoomCodeChange,
  socket = null,
  onBack,
  onClose,
}: CrazyGamesPlayerProps) {
  const [inviteSent, setInviteSent] = useState(false);
  const [pasteBusy, setPasteBusy] = useState(false);
  const [shareRoomInput, setShareRoomInput] = useState(() =>
    String(roomCode || "").trim(),
  );
  const myId = useAuthStore((s) => s.user?.id);
  const gameSlug = activeGameSlug;

  useEffect(() => {
    setShareRoomInput(String(roomCode || "").trim());
  }, [roomCode]);

  const iframeSrc = useMemo(
    () => formatGameEmbedUrl(gameSlug, roomCode),
    [gameSlug, roomCode],
  );

  const shareRoomCode = useMemo(
    () => extractRoomCodeFromInviteInput(shareRoomInput),
    [shareRoomInput],
  );

  async function handlePasteInviteLink() {
    if (!navigator?.clipboard?.readText) return;
    setPasteBusy(true);
    try {
      const text = await navigator.clipboard.readText();
      if (text) setShareRoomInput(String(text).trim());
    } finally {
      setPasteBusy(false);
    }
  }

  function handleSendInvite() {
    if (!shareRoomCode) return;
    if (!socket?.emit || !activeGameSlug) return;
    socket.emit("broadcast_game_invite", {
      senderId: myId || null,
      gameSlug: activeGameSlug,
      inviteCode: shareRoomInput.trim(),
    });
    setInviteSent(true);
    setTimeout(() => setInviteSent(false), 1800);
  }

  return (
    <div className="fixed inset-0 z-[530] bg-black/70 p-3 backdrop-blur-sm sm:p-6">
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col rounded-3xl border border-purple-300/20 bg-[#1a153a] p-4 shadow-[0_30px_100px_rgba(0,0,0,0.75)] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
          className="rounded-lg border border-purple-300/25 bg-purple-500/20 px-4 py-2 text-sm font-semibold text-purple-100 hover:bg-purple-500/30">
            {"\u2B05"} Back to Menu
          </button>
          <div className="ml-auto rounded-md border border-purple-300/20 bg-purple-900/20 px-3 py-1 text-xs font-medium uppercase tracking-wide text-purple-100">
            {title}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-purple-300/25 bg-purple-500/15 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-purple-100 hover:bg-purple-500/30">
            Close
          </button>
        </div>

        <div
          className="relative flex-1 overflow-hidden rounded-2xl bg-black"
          style={{
            boxShadow: `
              0 0 0 5px #140f33,
              0 0 0 10px #3d2d7a,
              0 0 0 14px #140f33,
              0 24px 60px rgba(0,0,0,0.7),
              inset 0 0 0 2px rgba(255,255,255,0.08)
            `,
          }}>
          <div className="pointer-events-none absolute inset-0 z-10 bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,rgba(0,0,0,0.04)_2px,rgba(0,0,0,0.04)_4px)]" />
          <iframe
            key={gameSlug}
            src={iframeSrc}
            title={title}
            allow="gamepad *; clipboard-write; clipboard-read; autoplay; fullscreen; cross-origin-isolated;"
            referrerPolicy="no-referrer-when-downgrade"
            className="w-full h-full border-0"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-purple-500/40 bg-[#131026] px-4 py-3 shadow-[inset_0_0_0_2px_rgba(139,92,246,0.2)]">
          <input
            type="text"
            value={shareRoomInput}
            onChange={(event) => setShareRoomInput(event.target.value)}
            placeholder="Paste game invite link or room code..."
            className="min-w-[260px] flex-1 rounded-lg border border-purple-300/25 bg-[#1f1940] px-3 py-2 text-sm text-purple-50 outline-none placeholder:text-purple-200/40 focus:border-pink-400/70"
          />
          <button
            type="button"
            onClick={handlePasteInviteLink}
            disabled={pasteBusy}
            className="rounded-lg border border-purple-300/30 bg-purple-900/40 px-4 py-2 text-sm font-semibold text-purple-100 disabled:opacity-50"
          >
            {pasteBusy ? "Pasting..." : "Paste Link"}
          </button>
          <button
            type="button"
            onClick={handleSendInvite}
            disabled={!shareRoomCode}
            className="rounded-lg border border-pink-300/40 bg-gradient-to-r from-pink-600 to-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 hover:from-pink-500 hover:to-purple-500"
          >
            {inviteSent ? "Sent!" : "Send Invite"}
          </button>
        </div>
      </div>
    </div>
  );
}
