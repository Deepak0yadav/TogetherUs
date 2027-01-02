import { useEffect, useRef, useState } from "react";

interface CrazyGamesPlayerProps {
  activeGameSlug: string;
  directUrl?: string;
  title?: string;
  isFullscreen?: boolean;
  onShareScreen?: () => void;
  onBack: () => void;
  onClose: () => void;
  socket?: any;
}

const CRAZYGAMES_EMBED = "https://www.crazygames.com/embed";
const CRAZYGAMES_IFRAME_ALLOW =
  "autoplay; fullscreen; gamepad; clipboard-read; clipboard-write;";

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

function normalizeSharedUrl(url: string): string {
  return String(url || "").trim().replace(/[),.;!?]+$/g, "");
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  const value = String(text || "");
  if (!value) return false;

  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to legacy copy path.
  }

  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-9999px";
    document.body.appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

// ── Compact in-game chat ──────────────────────────────────────────────────────
function GameChat({ socket }: { socket: any }) {
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [copiedState, setCopiedState] = useState<"" | "ok" | "error">("");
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

  async function handleCopy(value: string) {
    const ok = await copyTextToClipboard(value);
    setCopiedState(ok ? "ok" : "error");
    setTimeout(() => setCopiedState(""), 1400);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="flex w-[300px] shrink-0 flex-col border-l-4 border-ink bg-cloud">
      {/* Header */}
      <div className="border-b-4 border-ink px-4 py-2.5 bg-sky/20">
        <p className="font-pixel text-[8px] uppercase tracking-widest text-ink">
          Game Chat
        </p>
        <p className="mt-0.5 font-sans text-[10px] text-ink/50">Share room codes here</p>
      </div>

      {/* Messages */}
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
        {messages.length === 0 && (
          <p className="m-auto text-center text-[11px] leading-5 text-ink/40 font-sans">
            No messages yet.{"\n"}Share room codes &amp; links here!
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className="border-2 border-ink bg-cloud px-3 py-2 shadow-neo-sm"
          >
            <div className="mb-1 flex items-baseline gap-2">
              <span className="text-[11px] font-bold text-ink">{m.userName}</span>
              <span className="text-[10px] text-ink/40">
                {new Date(m.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
            <p className="break-all text-[12px] leading-5 text-ink/80 whitespace-pre-wrap">
              {m.text}
            </p>
            {/* URL detection — extract room code or show tip */}
            {findUrls(m.text).map((url, i) => {
              const normalizedUrl = normalizeSharedUrl(url);
              const code = extractRoomCode(url);
              if (code) {
                return (
                  <div
                    key={i}
                    className="mt-1.5 flex items-center justify-between gap-2 border-2 border-ink bg-grass/20 px-2.5 py-1.5"
                  >
                    <span className="text-[11px] text-ink">
                      Room code:{" "}
                      <strong className="tracking-wide text-action">{code}</strong>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(code)}
                        className="shrink-0 cursor-pointer border-2 border-ink bg-action text-cloud px-2 py-0.5 text-[10px] font-pixel transition-none"
                      >
                        Copy Code
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(normalizedUrl)}
                        className="shrink-0 cursor-pointer border-2 border-ink bg-cloud text-ink px-2 py-0.5 text-[10px] font-pixel transition-none"
                      >
                        Copy Link
                      </button>
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={i}
                  className="mt-1.5 flex items-center justify-between gap-2 border-2 border-ink bg-sunny/30 px-2.5 py-1.5"
                >
                  <span className="text-[11px] leading-relaxed text-ink">
                    Open in new tab, then paste the room code in Join.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(normalizedUrl)}
                    className="shrink-0 cursor-pointer border-2 border-ink bg-cloud text-ink px-2 py-0.5 text-[10px] font-pixel transition-none"
                  >
                    Copy Link
                  </button>
                </div>
              );
            })}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t-4 border-ink p-3 bg-cloud">
        {copiedState === "ok" && (
          <p className="mb-2 text-[10px] text-grass-700">Copied to clipboard.</p>
        )}
        {copiedState === "error" && (
          <p className="mb-2 text-[10px] text-alert">Copy failed. Please copy manually.</p>
        )}
        <div className="flex gap-2">
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onKeyUp={(e) => e.stopPropagation()}
            placeholder="Type or paste room code..."
            rows={2}
            className="flex-1 resize-none border-2 border-ink bg-cloud px-3 py-2 text-[12px] text-ink placeholder-ink/30 outline-none"
          />
          <button
            type="button"
            onClick={send}
            disabled={!text.trim()}
            className="self-end border-2 border-ink bg-action px-3 py-2 text-[10px] font-pixel text-cloud transition-none disabled:opacity-40"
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
  isFullscreen = false,
  onShareScreen,
  onBack,
  onClose,
  socket,
}: CrazyGamesPlayerProps) {
  const [chatOpen, setChatOpen] = useState(true);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const src = directUrl ?? `${CRAZYGAMES_EMBED}/${activeGameSlug}`;

  return (
    <div
      className="room-arcade fixed inset-x-0 z-50 backdrop-blur-sm" style={{ top: isFullscreen ? 0 : "var(--room-top)" }}>
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden border-4 border-ink bg-cloud shadow-neo-lg">

        {/* ── Top bar ─────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-3 border-b-4 border-ink px-4 py-3 bg-sky/20">
          <button
            type="button"
            onClick={onBack}
            className="border-2 border-ink bg-cloud px-3 py-2 text-[9px] font-pixel text-ink uppercase shadow-neo-sm transition-none"
          >
            Back
          </button>

          <div className="flex items-center gap-2 border-2 border-ink bg-action px-3 py-1.5">
            <span className="h-2 w-2 animate-pulse bg-grass border border-ink" />
            <span className="font-pixel text-[9px] uppercase tracking-widest text-cloud">
              {title}
            </span>
          </div>

          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="border-4 border-ink bg-cloud px-3 py-2 text-[9px] font-pixel text-ink uppercase shadow-neo transition-all hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none"
              aria-label="Open game help"
              title="How to play"
            >
              ?
            </button>
            {/* Chat toggle */}
            <button
              type="button"
              onClick={() => setChatOpen((o) => !o)}
              className={`border-2 border-ink px-3 py-2 text-[9px] font-pixel uppercase transition-none ${
                chatOpen
                  ? "bg-sunny text-ink"
                  : "bg-cloud text-ink"
              }`}
            >
              Chat
            </button>

            {onShareScreen && (
              <button
                type="button"
                onClick={onShareScreen}
                className="border-2 border-ink bg-cloud px-3 py-2 text-[9px] font-pixel text-ink uppercase transition-none"
              >
                Share
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="border-2 border-ink bg-alert px-3 py-2 text-[9px] font-pixel text-cloud uppercase transition-none"
            >
              Close
            </button>
          </div>
        </div>

        {/* ── Content: iframe + optional chat sidebar ───────── */}
        <div className="flex flex-1 overflow-hidden">
          {/* Game iframe */}
          <div className="arcade-iframe-frame relative mx-4 my-4 flex-1 overflow-hidden border-4 border-ink bg-black">
            {/* CRT scanlines */}
            <div className="pointer-events-none absolute inset-0 z-10 bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,rgba(0,0,0,0.06)_2px,rgba(0,0,0,0.06)_4px)]" />
            <iframe
              key={activeGameSlug}
              src={src}
              title={title}
              allow={CRAZYGAMES_IFRAME_ALLOW}
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
              className="h-full w-full border-0"
            />
          </div>

          {/* Chat sidebar */}
          {chatOpen && socket && (
            <div className="my-4 mr-4 overflow-hidden border-4 border-ink shadow-neo-sm">
              <GameChat socket={socket} />
            </div>
          )}
        </div>

        {isHelpOpen && (
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) setIsHelpOpen(false);
            }}
          >
            <div
              className="w-full max-w-2xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                <h3 className="font-pixel text-ink text-xs m-0">How to play</h3>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(false)}
                  className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  aria-label="Close game help"
                >
                  X
                </button>
              </div>

              <div className="px-4 py-4 space-y-3 bg-cloud font-sans text-ink text-sm leading-relaxed">
                <p>1. Use <strong>Back</strong> to return to game selection, or <strong>Close</strong> to exit the game section.</p>
                <p>2. The selected game runs inside the main embedded frame under the current <strong>{title}</strong> header.</p>
                <p>3. Use <strong>Chat</strong> to show or hide the <strong>Game Chat</strong> sidebar.</p>
                <p>4. In <strong>Game Chat</strong>, share join details using <strong>Type or paste room code...</strong> and press <strong>Send</strong>.</p>
                <p>5. For game links, the chat can detect and highlight <strong>Room code:</strong> with a <strong>Copy</strong> action.</p>
                <p>6. If no code is detected from a link, follow the in-app tip: <strong>Open in new tab · copy the room code · paste in game&apos;s Join dialog</strong>.</p>
                <p>7. Turns, scoring, and win conditions are handled by the selected embedded game UI itself.</p>
              </div>

              <div className="px-4 pb-4 pt-1 bg-cloud flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(false)}
                  className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                >
                  Got it!
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
