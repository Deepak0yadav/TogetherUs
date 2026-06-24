import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useAuthStore } from "../store/authStore";
import { getProfileAvatarSrc, getProfileInitial } from "../lib/profileAvatar";
import {
  appendLobbyChatMessage,
  clearLobbyChatHistory,
  readLobbyChatHistory,
  writeLobbyChatHistory,
} from "../lib/lobbyChatStorage";

const MAX_TEXT_LENGTH = 300;
const MAX_DISPLAYED = 50;
const SLOWMODE_MS = 6000;

function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(typeof ts === "number" ? ts : Date.parse(ts));
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function ChatAvatar({ src, name, isSelf }) {
  const [failed, setFailed] = useState(false);
  const initial = (name || "?")[0].toUpperCase();

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        className="w-8 h-8 rounded-full object-cover border-2 border-ink flex-shrink-0"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      className={`w-8 h-8 rounded-full border-2 border-ink flex items-center justify-center font-pixel text-[10px] text-white flex-shrink-0 ${
        isSelf ? "bg-action" : "bg-[#444]"
      }`}
    >
      {initial}
    </div>
  );
}

// Render as children of <React.Fragment> — React escapes text automatically, preventing XSS.
function MessageText({ text }) {
  return (
    <span className="font-sans text-[12px] leading-relaxed break-words whitespace-pre-wrap">
      {typeof text === "string" ? text : ""}
    </span>
  );
}

export default function LobbyChatPanel({ socket, lobbyId, connected, myProfile, lobbyRoster = [], onClose }) {
  const selfUserId = useAuthStore((s) => s.user?.id);
  const selfName = useAuthStore(
    (s) =>
      (s.user?.display_name || s.user?.name || "You").split(" ")[0],
  );
  const selfPhotoUrl = getProfileAvatarSrc(myProfile);
  const selfDisplayName = myProfile?.display_name || selfName;

  const getRosterEntry = useCallback((userId) => {
    return lobbyRoster.find((r) => String(r.userId || r.user_id || r.id || "") === String(userId || "")) || null;
  }, [lobbyRoster]);

  const getRosterPhoto = useCallback((userId) => {
    const entry = getRosterEntry(userId);
    return getProfileAvatarSrc(entry) || entry?.photo_url || entry?.avatar_url || entry?.photoUrl || "";
  }, [getRosterEntry]);

  const getRosterName = useCallback((userId, fallback) => {
    const entry = getRosterEntry(userId);
    return entry?.display_name || entry?.displayName || fallback || "?";
  }, [getRosterEntry]);

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [cooldownMs, setCooldownMs] = useState(0);

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const cooldownIntervalRef = useRef(null);
  const skipNextPersistForLobbyRef = useRef(null);

  const ready = connected && Boolean(lobbyId) && Boolean(socket?.connected);

  useEffect(() => {
    if (!lobbyId) {
      setMessages([]);
      skipNextPersistForLobbyRef.current = null;
      return;
    }
    const normalizedLobbyId = String(lobbyId);
    skipNextPersistForLobbyRef.current = normalizedLobbyId;
    setMessages(readLobbyChatHistory(normalizedLobbyId, { maxMessages: MAX_DISPLAYED }));
  }, [lobbyId]);

  useEffect(() => {
    if (!lobbyId) return;
    const normalizedLobbyId = String(lobbyId);
    if (skipNextPersistForLobbyRef.current === normalizedLobbyId) {
      skipNextPersistForLobbyRef.current = null;
      return;
    }
    writeLobbyChatHistory(normalizedLobbyId, messages, { maxMessages: MAX_DISPLAYED });
  }, [lobbyId, messages]);

  useEffect(() => {
    if (!socket) return;

    const onRecv = ({ message } = {}) => {
      if (!message?.id || typeof message.text !== "string") return;
      setMessages((prev) => appendLobbyChatMessage(prev, message, MAX_DISPLAYED));
    };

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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => () => clearInterval(cooldownIntervalRef.current), []);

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
    socket.emit("lobby:chat:send", { roomId: lobbyId, text: trimmed }, (ack) => {
      if (ack?.ok) {
        startCooldown(SLOWMODE_MS);
      } else if (ack?.error) {
        setError(ack.error);
        if (ack.retryAfterMs > 0) startCooldown(ack.retryAfterMs);
      }
    });
  }, [text, ready, cooldownMs, socket, lobbyId]);

  const handleKeyDown = useCallback(
    (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        inputRef.current?.blur();
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    },
    [send, inputRef],
  );

  const sendDisabled = !ready || cooldownMs > 0 || !text.trim();
  const inputDisabled = !ready || cooldownMs > 0;
  const cooldownSec = Math.ceil(cooldownMs / 1000);
  const canClear = messages.length > 0;

  return (
    <div className="lobby-chat-panel border-4 border-ink bg-cloud shadow-neo flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex-shrink-0 border-b-4 border-ink bg-sunny px-3 py-2 flex items-center justify-between">
        <span className="font-pixel text-[10px] text-ink uppercase">Lobby Chat</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              clearLobbyChatHistory(lobbyId);
              setMessages([]);
            }}
            disabled={!canClear}
            className="font-pixel text-[7px] text-ink/65 border border-ink px-1.5 py-0.5 bg-cloud disabled:opacity-35 disabled:cursor-not-allowed"
            title="Clear saved lobby chat"
          >
            Clear
          </button>
          <span className="font-pixel text-[7px] text-ink/50 border border-ink px-1 py-0.5">
            Slowmode 6s
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="xl:hidden w-6 h-6 border-2 border-ink bg-cloud text-ink flex items-center justify-center"
              aria-label="Close public chat"
              title="Close public chat"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2 flex flex-col gap-3 bg-sky/10">
        {messages.length === 0 && (
          <div className="m-auto text-center font-pixel text-[8px] text-ink/40 leading-relaxed">
            {ready ? "Say hi to the lobby!" : "Joining lobby…"}
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((m) => {
            const isSelf = String(m.user?.id) === String(selfUserId);
            const name = isSelf ? selfDisplayName : getRosterName(m.user?.id, m.user?.displayName);
            const photo = isSelf ? selfPhotoUrl : (getRosterPhoto(m.user?.id) || m.user?.photoUrl || "");
            const time = formatTime(m.createdAt);

            return (
              <motion.div
                key={m.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: isSelf ? 20 : -20 }}
                transition={{ duration: 0.22 }}
                className={`flex items-end gap-2 ${isSelf ? "flex-row-reverse" : "flex-row"}`}
              >
                {/* Avatar */}
                <ChatAvatar src={photo} name={name} isSelf={isSelf} />

                {/* Name + bubble + time */}
                <div className={`flex flex-col gap-0.5 max-w-[75%] ${isSelf ? "items-end" : "items-start"}`}>
                  <span className="font-pixel text-[7px] text-ink/60 px-1 truncate max-w-full">
                    {name}
                  </span>
                  <div
                    className={`px-3 pt-2 pb-1.5 border-2 border-ink shadow-neo-sm ${
                      isSelf
                        ? "bg-sunny rounded-t-2xl rounded-bl-2xl rounded-br-sm text-ink"
                        : "bg-white rounded-t-2xl rounded-br-2xl rounded-bl-sm text-ink"
                    }`}
                  >
                    <MessageText text={m.text} />
                    {time && (
                      <div className={`text-[6px] font-pixel text-ink/40 mt-1 ${isSelf ? "text-right" : "text-left"}`}>
                        {time}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="lobby-chat-composer flex-shrink-0 border-t-4 border-ink bg-cloud px-2 py-2">
        {(error || cooldownMs > 0) && (
          <div className="font-pixel text-[8px] text-alert mb-1 px-0.5 truncate">
            {cooldownMs > 0 ? `Slowmode — wait ${cooldownSec}s` : error}
          </div>
        )}
        <div className="lobby-chat-input-row flex gap-1.5 border-2 border-ink bg-cloud px-2 py-1">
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
            className="lobby-chat-input flex-1 bg-transparent border-none text-ink text-xs outline-none font-sans placeholder:text-ink/30 disabled:opacity-40"
          />
          <button
            onClick={send}
            disabled={sendDisabled}
            className="lobby-chat-send font-pixel text-[8px] uppercase px-2 py-0.5 border-2 border-ink bg-action text-cloud shadow-neo-sm hover:-translate-y-[1px] active:translate-y-[1px] disabled:opacity-40 disabled:pointer-events-none transition-none"
          >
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
