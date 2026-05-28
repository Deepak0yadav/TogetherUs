import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuthStore } from "../store/authStore";
import {
  appendLobbyChatMessage,
  clearLobbyChatHistory,
  readLobbyChatHistory,
  writeLobbyChatHistory,
} from "../lib/lobbyChatStorage";

const MAX_TEXT_LENGTH = 300;
const MAX_DISPLAYED = 50;
// Must match SLOWMODE_MS in lobby-chat-handlers.js (used to start the client-side
// cooldown timer immediately on success, before the server's next rejection).
const SLOWMODE_MS = 6000;

// Render as children of <React.Fragment>, never via dangerouslySetInnerHTML,
// so React's automatic escaping prevents any XSS from message text.
function MessageText({ text }) {
  return (
    <span className="font-sans text-ink text-[11px] leading-relaxed break-words whitespace-pre-wrap">
      {typeof text === "string" ? text : ""}
    </span>
  );
}

export default function LobbyChatPanel({ socket, lobbyId, connected }) {
  const selfUserId = useAuthStore((s) => s.user?.id);
  const selfName = useAuthStore(
    (s) =>
      (s.user?.name || s.user?.email?.split("@")[0] || "You").split(" ")[0],
  );

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [cooldownMs, setCooldownMs] = useState(0);

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const cooldownIntervalRef = useRef(null);
  const skipNextPersistForLobbyRef = useRef(null);

  const ready = connected && Boolean(lobbyId) && Boolean(socket?.connected);

  // Restore history when lobby changes.
  useEffect(() => {
    if (!lobbyId) {
      setMessages([]);
      skipNextPersistForLobbyRef.current = null;
      return;
    }

    const normalizedLobbyId = String(lobbyId);
    skipNextPersistForLobbyRef.current = normalizedLobbyId;
    setMessages(
      readLobbyChatHistory(normalizedLobbyId, { maxMessages: MAX_DISPLAYED }),
    );
  }, [lobbyId]);

  // Persist history whenever the message list updates.
  useEffect(() => {
    if (!lobbyId) return;

    const normalizedLobbyId = String(lobbyId);
    if (skipNextPersistForLobbyRef.current === normalizedLobbyId) {
      skipNextPersistForLobbyRef.current = null;
      return;
    }

    writeLobbyChatHistory(normalizedLobbyId, messages, {
      maxMessages: MAX_DISPLAYED,
    });
  }, [lobbyId, messages]);

  // ── Socket event listeners ──────────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    // Server broadcasts this immediately when a message is accepted.
    const onRecv = ({ message } = {}) => {
      if (!message?.id || typeof message.text !== "string") return;
      setMessages((prev) =>
        appendLobbyChatMessage(prev, message, MAX_DISPLAYED),
      );
    };

    // Server sends this when the per-user slowmode is still active.
    const onError = ({ reason, retryAfterMs: serverMs } = {}) => {
      setError(reason || "Could not send message.");
      if (serverMs > 0) startCooldown(serverMs);
    };

    socket.on("lobby:chat:recv", onRecv);
    socket.on("lobby:chat:error", onError);

    return () => {
      socket.off("lobby:chat:recv", onRecv);
      socket.off("lobby:chat:error", onError);
    };
  }, [socket]);

  // Auto-scroll to newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Clear interval on unmount
  useEffect(() => () => clearInterval(cooldownIntervalRef.current), []);

  // ── Helpers ─────────────────────────────────────────────────────────────────
  function startCooldown(ms) {
    clearInterval(cooldownIntervalRef.current);
    setCooldownMs(ms);
    cooldownIntervalRef.current = setInterval(() => {
      setCooldownMs((prev) => {
        if (prev <= 100) {
          clearInterval(cooldownIntervalRef.current);
          return 0;
        }
        return prev - 100;
      });
    }, 100);
  }

  const send = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed || !ready || cooldownMs > 0) return;

    if (trimmed.length > MAX_TEXT_LENGTH) {
      setError(`Max ${MAX_TEXT_LENGTH} characters`);
      return;
    }
    setError("");
    setText("");

    socket.emit(
      "lobby:chat:send",
      { roomId: lobbyId, text: trimmed },
      (ack) => {
        if (ack?.ok) {
          // Start client-side cooldown immediately so the UI reflects slowmode
          // without waiting for a server rejection on the next send.
          startCooldown(SLOWMODE_MS);
        } else if (ack?.error) {
          setError(ack.error);
          if (ack.retryAfterMs > 0) startCooldown(ack.retryAfterMs);
        }
      },
    );
  }, [text, ready, cooldownMs, socket, lobbyId]);

  const handleKeyDown = useCallback(
    (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    },
    [send],
  );

  const sendDisabled = !ready || cooldownMs > 0 || !text.trim();
  const inputDisabled = !ready || cooldownMs > 0;
  const cooldownSec = Math.ceil(cooldownMs / 1000);
  const canClear = messages.length > 0;

  return (
    <div
      className="border-4 border-ink bg-cloud shadow-neo flex flex-col"
      style={{ height: 264 }}>
      {/* ── Header ── */}
      <div className="flex-shrink-0 border-b-4 border-ink bg-sunny px-3 py-2 flex items-center justify-between">
        <span className="font-pixel text-[10px] text-ink uppercase">
          Lobby Chat
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              clearLobbyChatHistory(lobbyId);
              setMessages([]);
            }}
            disabled={!canClear}
            className="font-pixel text-[7px] text-ink/65 border border-ink px-1.5 py-0.5 bg-cloud disabled:opacity-35 disabled:cursor-not-allowed"
            title="Clear saved lobby chat">
            Clear
          </button>
          <span className="font-pixel text-[7px] text-ink/50 border border-ink px-1 py-0.5">
            Slowmode 6s
          </span>
        </div>
      </div>

      {/* ── Messages ── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 flex flex-col gap-1 bg-sky/10">
        {messages.length === 0 && (
          <div className="m-auto text-center font-pixel text-[8px] text-ink/40 leading-relaxed">
            {ready ? "Say hi to the lobby!" : "Joining lobby…"}
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m) => {
            const isSelf = String(m.user?.id) === String(selfUserId);
            return (
              <motion.div
                key={m.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: isSelf ? 20 : -20 }}
                transition={{ duration: 0.22 }}
                className={`px-2 py-1.5 border-2 border-ink shadow-neo-sm max-w-[92%] ${
                  isSelf ? "bg-sunny self-end ml-auto" : "bg-cloud self-start"
                }`}>
                <div className="font-pixel text-[7px] text-ink/55 mb-0.5">
                  {isSelf ? selfName : (m.user?.displayName ?? "?")}
                </div>
                <MessageText text={m.text} />
              </motion.div>
            );
          })}
        </AnimatePresence>

        <div ref={bottomRef} />
      </div>

      {/* ── Composer ── */}
      <div className="flex-shrink-0 border-t-4 border-ink bg-cloud px-2 py-2">
        {/* Slowmode / error notice */}
        {(error || cooldownMs > 0) && (
          <div className="font-pixel text-[8px] text-alert mb-1 px-0.5 truncate">
            {cooldownMs > 0 ? `Slowmode — wait ${cooldownSec}s` : error}
          </div>
        )}

        <div className="flex gap-1.5 border-2 border-ink bg-cloud px-2 py-1">
          <input
            ref={inputRef}
            type="text"
            value={text}
            maxLength={MAX_TEXT_LENGTH}
            disabled={inputDisabled}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError("");
            }}
            onKeyDown={handleKeyDown}
            onKeyUp={(e) => e.stopPropagation()}
            placeholder={
              cooldownMs > 0
                ? `Slowmode ${cooldownSec}s…`
                : !ready
                  ? "Joining lobby…"
                  : "Message the lobby…"
            }
            className="flex-1 bg-transparent border-none text-ink text-xs outline-none font-sans placeholder:text-ink/30 disabled:opacity-40"
          />
          <button
            onClick={send}
            disabled={sendDisabled}
            className="font-pixel text-[8px] uppercase px-2 py-0.5 border-2 border-ink bg-action text-cloud shadow-neo-sm hover:-translate-y-[1px] active:translate-y-[1px] disabled:opacity-40 disabled:pointer-events-none transition-none">
            Send
          </button>
        </div>

        <div className="text-[7px] font-pixel text-ink/25 text-right mt-0.5">
          {text.length}/{MAX_TEXT_LENGTH}
        </div>
      </div>
    </div>
  );
}
