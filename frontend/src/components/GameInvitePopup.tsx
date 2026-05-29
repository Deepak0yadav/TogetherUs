import { useEffect, useRef } from "react";
import { Gamepad2, Play } from "lucide-react";
import { useArcadeStore } from "../store/arcadeStore";

const AUTO_DISMISS_MS = 20_000;

function formatTitle(slug: string) {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function GameInvitePopup() {
  const incomingGameSelect = useArcadeStore((s) => s.incomingGameSelect);
  const dismissGameSelect = useArcadeStore((s) => s.dismissGameSelect);
  const acceptGameSelect = useArcadeStore((s) => s.acceptGameSelect);
  const barRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (!incomingGameSelect) {
      if (barRef.current) barRef.current.style.width = "100%";
      return;
    }
    const start = Date.now();
    timerRef.current = setInterval(() => {
      const pct = Math.max(0, 100 - ((Date.now() - start) / AUTO_DISMISS_MS) * 100);
      if (barRef.current) barRef.current.style.width = `${pct}%`;
      if (pct === 0) { dismissGameSelect(); clearInterval(timerRef.current!); }
    }, 80);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [incomingGameSelect, dismissGameSelect]);

  if (!incomingGameSelect) return null;

  const gameTitle = formatTitle(incomingGameSelect.gameSlug || "");
  const hostName = incomingGameSelect.senderName || "Your partner";

  return (
    <div className="fixed right-4 top-4 z-[560] w-[min(92vw,400px)] overflow-hidden rounded-xl border-2 border-purple-500 bg-gray-950 shadow-[0_0_0_4px_rgba(147,51,234,0.2),0_24px_60px_rgba(0,0,0,0.75)]">
      {/* Auto-dismiss progress bar */}
      <div
        ref={barRef}
        className="h-[3px] w-full bg-gradient-to-r from-pink-500 to-purple-500 transition-[width] duration-75"
      />

      <div className="p-5">
        {/* Header */}
        <p className="mb-1 font-['Press_Start_2P'] text-[8px] uppercase tracking-[0.2em] text-purple-400">
          Game Invite
        </p>
        <p className="mb-4 font-['Press_Start_2P'] text-[11px] leading-6 text-white">
          <Gamepad2 size={11} className="inline mr-1 align-middle" /> {hostName} wants to play{" "}
          <span className="text-pink-300">{gameTitle}</span>!
        </p>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={acceptGameSelect}
            className="flex-1 rounded-lg border border-pink-400/40 bg-gradient-to-r from-pink-600 to-purple-600 py-2.5 font-['Press_Start_2P'] text-[9px] text-white shadow-[0_4px_16px_rgba(219,39,119,0.3)] transition-all hover:from-pink-500 hover:to-purple-500 active:scale-95"
          >
            <Play size={9} className="inline mr-1 align-middle" fill="currentColor" strokeWidth={0} /> Join
          </button>
          <button
            type="button"
            onClick={dismissGameSelect}
            className="rounded-lg border border-gray-700 bg-gray-800 px-5 py-2.5 font-['Press_Start_2P'] text-[9px] text-gray-400 transition-colors hover:bg-gray-700"
          >
            Ignore
          </button>
        </div>
      </div>
    </div>
  );
}
