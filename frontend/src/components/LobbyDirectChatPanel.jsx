import { useCallback, useEffect, useRef, useState } from "react";
import { X, Send, UserX } from "lucide-react";
import { getProfileAvatarSrc } from "../lib/profileAvatar";

const MAX_TEXT_LENGTH = 500;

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

function MessageBubble({ message, selfUserId, selfDisplayName, selfPhotoUrl, peerDisplayName, peerPhotoUrl }) {
  const isSelf = String(message?.fromUser?.id || "") === String(selfUserId || "");
  const name = isSelf ? selfDisplayName : peerDisplayName;
  const photo = isSelf ? selfPhotoUrl : peerPhotoUrl;
  const time = formatTime(message?.createdAt || message?.sentAt || null);

  return (
    <div className={`flex items-end gap-2 ${isSelf ? "flex-row-reverse" : "flex-row"}`}>
      <ChatAvatar src={photo} name={name} isSelf={isSelf} />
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
          <span className="font-sans text-[12px] leading-relaxed break-words whitespace-pre-wrap">
            {typeof message?.text === "string" ? message.text : ""}
          </span>
          {time && (
            <div className={`text-[6px] font-pixel text-ink/40 mt-1 ${isSelf ? "text-right" : "text-left"}`}>
              {time}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LobbyDirectChatPanel({
  socket,
  connected,
  selfUserId,
  peer,
  messages,
  onClose,
  onSent,
  onBlock,
  myProfile,
  lobbyRoster = [],
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [confirmBlock, setConfirmBlock] = useState(false);
  const inputRef = useRef(null);
  const bottomRef = useRef(null);

  const selfDisplayName = myProfile?.display_name || myProfile?.displayName || "You";
  const selfPhotoUrl = getProfileAvatarSrc(myProfile);

  const peerRosterEntry = lobbyRoster.find(
    (r) => String(r.userId || r.user_id || r.id || "") === String(peer?.userId || "")
  ) || null;
  const peerDisplayName =
    peerRosterEntry?.displayName ||
    peerRosterEntry?.display_name ||
    peer?.displayName ||
    "Player";
  const peerPhotoUrl = getProfileAvatarSrc(peerRosterEntry) || peerRosterEntry?.photoUrl || "";

  useEffect(() => {
    inputRef.current?.focus();
  }, [peer?.userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (!peer?.userId) return null;

  const ready = connected && Boolean(socket?.connected);
  const trimmed = text.trim();

  function send() {
    if (!ready || !trimmed) return;
    if (trimmed.length > MAX_TEXT_LENGTH) {
      setError(`Max ${MAX_TEXT_LENGTH} characters`);
      return;
    }
    const nextText = trimmed;
    setText("");
    setError("");
    socket.emit(
      "lobby:dm:send",
      { toUserId: peer.userId, text: nextText },
      (ack = {}) => {
        if (ack.ok && ack.message) {
          onSent?.(peer.userId, {
            ...ack.message,
            createdAt: ack.message.createdAt || Date.now(),
          });
          return;
        }
        setText(nextText);
        setError(ack.error || "Could not send message");
      },
    );
  }

  return (
    <div className="fixed inset-x-3 bottom-[88px] z-[1102] border-4 border-ink bg-cloud shadow-neo pointer-events-auto xl:inset-x-auto xl:right-[388px] xl:bottom-[92px] xl:z-[70] xl:w-[320px]">
      {/* Header */}
      <div className="border-b-4 border-ink bg-sunny px-3 flex items-center justify-between min-h-[44px]">
        {confirmBlock ? (
          <div className="flex items-center gap-2 w-full py-1">
            <span className="font-pixel text-[7px] uppercase text-alert flex-1">
              Block {peerDisplayName}?
            </span>
            <button
              type="button"
              onClick={() => { setConfirmBlock(false); onBlock?.(); }}
              className="font-pixel text-[7px] uppercase px-2 py-1 border-2 border-alert bg-alert text-cloud"
            >
              Block
            </button>
            <button
              type="button"
              onClick={() => setConfirmBlock(false)}
              className="font-pixel text-[7px] uppercase px-2 py-1 border-2 border-ink bg-cloud text-ink"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <div className="min-w-0">
              <div className="font-pixel text-[9px] uppercase text-ink truncate">
                {peerDisplayName}
              </div>
              <div className="font-pixel text-[7px] uppercase text-ink/45">
                Private chat
              </div>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => setConfirmBlock(true)}
                className="w-7 h-7 border-2 border-ink bg-cloud text-alert flex items-center justify-center hover:bg-alert hover:text-cloud transition-colors"
                aria-label="Block user"
                title="Block this user"
              >
                <UserX size={13} />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 border-2 border-ink bg-cloud text-ink flex items-center justify-center"
                aria-label="Close private chat"
              >
                <X size={15} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Messages */}
      <div className="h-[280px] overflow-y-auto px-3 py-3 flex flex-col gap-3 bg-sky/10">
        {messages?.length ? (
          messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              selfUserId={selfUserId}
              selfDisplayName={selfDisplayName}
              selfPhotoUrl={selfPhotoUrl}
              peerDisplayName={peerDisplayName}
              peerPhotoUrl={peerPhotoUrl}
            />
          ))
        ) : (
          <div className="m-auto text-center font-pixel text-[8px] uppercase text-ink/35 leading-relaxed">
            Say hi privately
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t-4 border-ink bg-cloud px-2 py-2">
        {error && (
          <div className="font-pixel text-[7px] uppercase text-alert mb-1 truncate">
            {error}
          </div>
        )}
        <div className="flex gap-1.5 border-2 border-ink bg-cloud px-2 py-1">
          <input
            ref={inputRef}
            value={text}
            maxLength={MAX_TEXT_LENGTH}
            disabled={!ready}
            onChange={(event) => {
              setText(event.target.value);
              if (error) setError("");
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter") {
                event.preventDefault();
                send();
              }
              if (event.key === "Escape") {
                event.preventDefault();
                onClose?.();
              }
            }}
            onKeyUp={(event) => event.stopPropagation()}
            placeholder={ready ? "Message privately..." : "Connecting..."}
            className="flex-1 bg-transparent border-none text-ink text-xs outline-none font-sans placeholder:text-ink/30 disabled:opacity-40"
          />
          <button
            type="button"
            onClick={send}
            disabled={!ready || !trimmed}
            className="w-8 h-8 border-2 border-ink bg-action text-cloud flex items-center justify-center disabled:opacity-40"
            aria-label="Send private message"
          >
            <Send size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
