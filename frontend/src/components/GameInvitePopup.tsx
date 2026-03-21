import { useArcadeStore } from "../store/arcadeStore";

function getInviteTitle(invite: { gameTitle: any; gameSlug: string; }) {
  if (invite?.gameTitle) return invite.gameTitle;
  if (!invite?.gameSlug) return "a game";
  return invite.gameSlug
    .split("-")
    .map((part: string) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function GameInvitePopup() {
  const incomingInvite = useArcadeStore((s) => s.incomingInvite);
  const dismissInvite = useArcadeStore((s) => s.dismissInvite);
  const openArcade = useArcadeStore((s) => s.openArcade);

  if (!incomingInvite) return null;

  const gameTitle = getInviteTitle(incomingInvite);
  const hostName =
    incomingInvite.senderName || incomingInvite.hostName || "Your partner";
  const inviteCode =
    incomingInvite.inviteCode ||
    incomingInvite.roomCode ||
    incomingInvite.inviteData ||
    "";

  function handleAccept() {
    openArcade(incomingInvite.gameSlug, inviteCode);
    dismissInvite();
  }

  return (
    <div className="fixed right-5 top-5 z-[560] w-[min(92vw,430px)] font-['Press_Start_2P','VT323',monospace]">
      <div className="rounded-xl border-2 border-purple-500 bg-gray-900/95 p-4 shadow-[0_0_0_3px_rgba(147,51,234,0.25),0_20px_50px_rgba(0,0,0,0.6)]">
        <p className="mb-3 text-[12px] leading-relaxed text-purple-100">
          {"\uD83C\uDFAE"} {hostName} invited you to play {gameTitle}!
        </p>

        {inviteCode ? (
          <div className="mb-3 rounded border border-purple-400/40 bg-purple-900/30 px-3 py-2 text-[10px] text-purple-200">
            Room Code: {inviteCode}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleAccept}
            className="rounded border border-pink-300/50 bg-gradient-to-r from-pink-600 to-purple-600 px-3 py-2 text-[10px] text-white hover:from-pink-500 hover:to-purple-500"
          >
            Accept
          </button>
          <button
            type="button"
            onClick={dismissInvite}
            className="ml-auto rounded border border-gray-600 bg-gray-800 px-3 py-2 text-[10px] text-gray-300 hover:bg-gray-700"
          >
            Decline
          </button>
        </div>
      </div>
    </div>
  );
}
