import { useEffect, useRef, useState } from "react";

interface CrazyGamesPlayerProps {
  activeGameSlug: string;
  title?: string;
  onShareScreen?: () => void;
  onBack: () => void;
  onClose: () => void;
  socket?: any;
}

const CRAZYGAMES_EMBED = "https://www.crazygames.com/embed";

// ── URL / room-code helpers ───────────────────────────────────────────────────
function findUrls(text: string): string[] {
  return text.match(/https?:\/\/[^\s]+/g) ?? [];
}

function extractRoomCode(url: string): string | null {
  // Pattern 1: query param — ?code=xxx, ?room=xxx, ?roomCode=xxx, ?join=xxx, ?r=xxx, ?id=xxx
  const qm = url.match(/[?&](code|room|roomCode|join|r|id)=([A-Za-z0-9_-]{3,20})/i);
  if (qm) return qm[2];
  // Pattern 2: /join/xxx
  const jm = url.match(/\/join\/([A-Za-z0-9_-]{3,20})/i);
  if (jm) return jm[1];
  // Pattern 3: /room/xxx
  const rm = url.match(/\/room\/([A-Za-z0-9_-]{3,20})/i);
  if (rm) return rm[1];
  return null;
}

// ── Compact in-game chat ──────────────────────────────────────────────────────
function GameChat({ socket }: { socket: any }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!socket) return;
    socket.emit("game:chat:history", null, (history: any[]) => {
      if (Array.isArray(history)) setMessages(history);
    });
    const handler = (msg: any) => {
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === msg.id);
        if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
        return [...prev.slice(-50), msg];
      });
    };
    socket.on("game:chat:message", handler);
    return () => socket.off("game:chat:message", handler);
  }, [socket]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function send() {
    const trimmed = text.trim();
    if (!trimmed || !socket) return;
    socket.emit("game:chat:message", { text });
    setText("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="flex w-[280px] shrink-0 flex-col border-l border-purple-300/10 bg-[#0e0c22]">
      {/* Header */}
      <div className="border-b border-purple-300/10 px-4 py-2.5">
        <p className="font-['Press_Start_2P'] text-[8px] uppercase tracking-widest text-purple-400">
          💬 Game Chat
        </p>
        <p className="mt-0.5 text-[10px] text-purple-300/50">Share room codes here</p>
      </div>

      {/* Messages */}
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
        {messages.length === 0 && (
          <p className="m-auto text-center text-[11px] leading-5 text-purple-300/40">
            No messages yet.{"\n"}Share room codes &amp; links here!
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2"
          >
            <div className="mb-1 flex items-baseline gap-2">
              <span className="text-[11px] font-bold text-white">{m.userName}</span>
              <span className="text-[10px] text-purple-300/40">
                {new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
            <p className="break-all text-[12px] leading-5 text-purple-100/80 whitespace-pre-wrap">
              {m.text}
            </p>
            {/* URL detection — extract room code or show tip */}
            {findUrls(m.text).map((url, i) => {
              const code = extractRoomCode(url);
              if (code) {
                return (
                  <div
                    key={i}
                    className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-2.5 py-1.5"
                  >
                    <span className="text-[11px] text-green-300">
                      Room code:{" "}
                      <strong className="tracking-wide text-green-400">{code}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(code)}
                      className="shrink-0 cursor-pointer rounded-md border border-green-500/40 bg-green-500/20 px-2 py-0.5 text-[10px] font-bold text-green-400 transition-colors hover:bg-green-500/30"
                    >
                      Copy
                    </button>
                  </div>
                );
              }
              return (
                <div
                  key={i}
                  className="mt-1.5 rounded-lg border border-yellow-400/25 bg-yellow-400/8 px-2.5 py-1.5 text-[11px] leading-relaxed text-yellow-300"
                >
                  💡 Open in new tab · copy the room code · paste in game&apos;s Join dialog
                </div>
              );
            })}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-purple-300/10 p-3">
        <div className="flex gap-2">
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onKeyUp={(e) => e.stopPropagation()}
            placeholder="Type or paste room code..."
            rows={2}
            className="flex-1 resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[12px] text-white placeholder-purple-300/30 outline-none focus:border-purple-500/50"
          />
          <button
            type="button"
            onClick={send}
            disabled={!text.trim()}
            className="self-end rounded-xl bg-purple-600 px-3 py-2 text-[11px] font-bold text-white transition-colors hover:bg-purple-500 disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function CrazyGamesPlayer({
  activeGameSlug,
  directUrl,
  title = "Arcade Game",
  onShareScreen,
  onBack,
  onClose,
  socket,
}: CrazyGamesPlayerProps) {
  const [chatOpen, setChatOpen] = useState(true);
  const src = directUrl ?? `${CRAZYGAMES_EMBED}/${activeGameSlug}`;

  return (
    <div className="fixed inset-0 z-[530] bg-black/75 p-3 backdrop-blur-sm sm:p-5">
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col rounded-3xl border border-purple-400/20 bg-[#13102b] shadow-[0_30px_100px_rgba(0,0,0,0.8),0_0_0_1px_rgba(139,92,246,0.15)]">

        {/* ── Top bar ─────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-3 border-b border-purple-300/10 px-5 py-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg border border-purple-300/25 bg-purple-500/15 px-4 py-2 text-sm font-semibold text-purple-200 transition-colors hover:bg-purple-500/30"
          >
            ⬅ Menu
          </button>

          <div className="flex items-center gap-2 rounded-lg border border-purple-400/20 bg-purple-900/30 px-3 py-1.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-green-400 shadow-[0_0_6px_#4ade80]" />
            <span className="font-['Press_Start_2P'] text-[9px] uppercase tracking-widest text-purple-100">
              {title}
            </span>
          </div>

          <div className="ml-auto flex gap-2">
            {/* Chat toggle */}
            <button
              type="button"
              onClick={() => setChatOpen((o) => !o)}
              className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                chatOpen
                  ? "border-purple-400/40 bg-purple-500/30 text-purple-100"
                  : "border-purple-300/25 bg-purple-500/15 text-purple-200 hover:bg-purple-500/30"
              }`}
            >
              💬 Chat
            </button>

            {onShareScreen && (
              <button
                type="button"
                onClick={onShareScreen}
                className="rounded-lg border border-purple-300/25 bg-purple-500/15 px-3 py-2 text-xs font-semibold text-purple-200 transition-colors hover:bg-purple-500/30"
              >
                🖥️ Share Screen
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-red-400/20 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 transition-colors hover:bg-red-500/20"
            >
              ✕ Close
            </button>
          </div>
        </div>

        {/* ── Content: iframe + optional chat sidebar ───────── */}
        <div className="flex flex-1 overflow-hidden">
          {/* Game iframe */}
          <div className="arcade-iframe-frame relative mx-4 my-4 flex-1 overflow-hidden rounded-2xl bg-black">
            {/* CRT scanlines */}
            <div className="pointer-events-none absolute inset-0 z-10 bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,rgba(0,0,0,0.06)_2px,rgba(0,0,0,0.06)_4px)]" />
            <iframe
              key={activeGameSlug}
              src={src}
              title={title}
              allow="gamepad *; clipboard-write; clipboard-read; autoplay; fullscreen; cross-origin-isolated;"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-full w-full border-0"
            />
          </div>

          {/* Chat sidebar */}
          {chatOpen && socket && (
            <div className="my-4 mr-4 overflow-hidden rounded-2xl">
              <GameChat socket={socket} />
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
