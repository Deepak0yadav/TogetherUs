import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthStore } from "../store/authStore";

const DRAWER_TOP = 48;
const DRAWER_BOTTOM = 88;
const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
const ACCEPTED_FILE_TYPES = [
  "image/*",
  "video/*",
  "audio/*",
  ".pdf",
  ".txt",
  ".zip",
  ".doc",
  ".docx",
].join(",");
const EMOJI_OPTIONS = [
  "😀",
  "😂",
  "😍",
  "🥹",
  "❤️",
  "🔥",
  "🎉",
  "👍",
  "👀",
  "😭",
  "😴",
  "✨",
];
const EMOJI_CATEGORIES = [
  { label: "Smileys", emojis: EMOJI_OPTIONS },
  {
    label: "Reactions",
    emojis: ["👍", "👏", "🙌", "✅", "❌", "💯", "🙏", "🤝"],
  },
  { label: "Love", emojis: ["❤️", "💖", "💘", "💕", "🥰", "😍", "😘", "💞"] },
];
const BUILTIN_GIFS = [
  {
    id: "1",
    label: "Happy",
    url: "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif",
  },
  {
    id: "2",
    label: "Thumbs Up",
    url: "https://media.giphy.com/media/XreQmk7ETCak0/giphy.gif",
  },
  {
    id: "3",
    label: "Party",
    url: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif",
  },
  {
    id: "4",
    label: "Clap",
    url: "https://media.giphy.com/media/3o7TKtnuHOHHUjR38Y/giphy.gif",
  },
  {
    id: "5",
    label: "Love",
    url: "https://media.giphy.com/media/26BRv0ThflsHCqDrG/giphy.gif",
  },
  {
    id: "6",
    label: "Wow",
    url: "https://media.giphy.com/media/5VKbvrjxpVJCM/giphy.gif",
  },
];

function formatFileSize(size = 0) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

function renderAttachmentPreview(attachment) {
  if (!attachment) return null;

  if (attachment.kind === "image") {
    return (
      <img
        src={attachment.dataUrl}
        alt={attachment.name}
        style={{
          maxWidth: "100%",
          maxHeight: 220,
          borderRadius: 12,
          display: "block",
        }}
      />
    );
  }

  if (attachment.kind === "video") {
    return (
      <video
        src={attachment.dataUrl}
        controls
        style={{
          width: "100%",
          maxHeight: 240,
          borderRadius: 12,
          display: "block",
          background: "#0f1222",
        }}
      />
    );
  }

  if (attachment.kind === "audio") {
    return (
      <audio
        src={attachment.dataUrl}
        controls
        style={{ width: "100%" }}
      />
    );
  }

  return (
    <a
      href={attachment.dataUrl}
      download={attachment.name}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        textDecoration: "none",
        color: "#e8e8f0",
        background: "rgba(255,255,255,0.04)",
        border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 12,
        padding: "12px 14px",
      }}>
      <span style={{ fontSize: 20 }}>📎</span>
      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
        <span
          style={{
            fontWeight: 600,
            fontSize: 13,
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}>
          {attachment.name}
        </span>
        <span style={{ color: "#9aa4c3", fontSize: 12 }}>
          {formatFileSize(attachment.size)}
        </span>
      </span>
    </a>
  );
}

export default function ChatPanel({ socket, open, onClose }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [showGif, setShowGif] = useState(false);
  const [emojiCat, setEmojiCat] = useState(0);
  const [, setPhaserKeyboard] = useState(true);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  /* ── Socket listeners ──────────────────────────────────── */
  useEffect(() => {
    if (!socket) return;
    socket.emit("chat:history", null, (history) => {
      if (Array.isArray(history)) setMessages(history);
    });
    const handler = (msg) => {
      // Deduplicate: replace optimistic message if IDs match, otherwise append
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === msg.id);
        if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
        return [...prev.slice(-99), msg];
      });
    };
    socket.on("chat:message", handler);
    return () => socket.off("chat:message", handler);
  }, [socket]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
    else {
      setPhaserKeyboard(true);
      setShowEmoji(false);
      setShowGif(false);
    }
  }, [open]);

  /* ── Focus/blur to fix spacebar ────────────────────────── */
  const handleFocus = useCallback(() => setPhaserKeyboard(false), []);
  const handleBlur = useCallback(() => {
    // Delay re-enable so clicking sub-panels doesn't re-enable too early
    setTimeout(() => {
      if (!inputRef.current || document.activeElement !== inputRef.current) {
        setPhaserKeyboard(true);
      }
    }, 100);
  }, []);

  /* ── Send a text message ───────────────────────────────── */
  function send() {
    const t = text.trim();
    if (!t || !socket) return;
    const optimisticId = `opt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const user = useAuthStore.getState().user;
    const userName = user?.name || user?.email?.split("@")[0] || "You";
    const optimistic = {
      id: optimisticId,
      userId: user?.id,
      userName,
      type: "text",
      text: t,
      ts: Date.now(),
    };
    setMessages((prev) => [...prev.slice(-99), optimistic]);
    socket.emit("chat:message", { text: t, type: "text" });
    setText("");
    setShowEmoji(false);
    setShowGif(false);
  }

  /* ── Send a GIF ────────────────────────────────────────── */
  function sendGif(url) {
    if (!socket) return;
    const optimisticId = `opt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const user = useAuthStore.getState().user;
    const userName = user?.name || user?.email?.split("@")[0] || "You";
    const optimistic = {
      id: optimisticId,
      userId: user?.id,
      userName,
      type: "gif",
      url,
      text: "[GIF]",
      ts: Date.now(),
    };
    setMessages((prev) => [...prev.slice(-99), optimistic]);
    socket.emit("chat:message", { type: "gif", url, text: "[GIF]" });
    setShowGif(false);
  }

  /* ── Insert emoji into text ────────────────────────────── */
  function insertEmoji(emoji) {
    setText((prev) => prev + emoji);
    inputRef.current?.focus();
  }

  /* ── File attachment ───────────────────────────────────── */
  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      alert("File is too large. Maximum size is 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (!socket) return;
      const optimisticId = `opt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const user = useAuthStore.getState().user;
      const userName = user?.name || user?.email?.split("@")[0] || "You";
      const payload = {
        type: "file",
        fileName: file.name,
        fileType: file.type,
        dataUrl: reader.result,
        text: `[File: ${file.name}]`,
      };
      const optimistic = {
        id: optimisticId,
        userId: user?.id,
        userName,
        ts: Date.now(),
        ...payload,
      };
      setMessages((prev) => [...prev.slice(-99), optimistic]);
      socket.emit("chat:message", payload);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  if (!open) return null;

  /* ── Render a single message ───────────────────────────── */
  function renderMessageContent(m) {
    if (m.type === "gif" && m.url) {
      return (
        <img
          src={m.url}
          alt="GIF"
          style={{
            maxWidth: 200,
            maxHeight: 180,
            borderRadius: 8,
            marginTop: 4,
            display: "block",
          }}
          loading="lazy"
        />
      );
    }
    if (m.type === "file" && m.dataUrl) {
      if (m.fileType?.startsWith("image/")) {
        return (
          <img
            src={m.dataUrl}
            alt={m.fileName || "Image"}
            style={{
              maxWidth: 220,
              maxHeight: 200,
              borderRadius: 8,
              marginTop: 4,
              display: "block",
              cursor: "pointer",
            }}
            onClick={() => window.open(m.dataUrl, "_blank")}
            loading="lazy"
          />
        );
      }
      if (m.fileType?.startsWith("video/")) {
        return (
          <video
            src={m.dataUrl}
            controls
            style={{
              maxWidth: 240,
              maxHeight: 200,
              borderRadius: 8,
              marginTop: 4,
              display: "block",
            }}
          />
        );
      }
      return (
        <div
          style={{
            marginTop: 4,
            padding: "8px 12px",
            background: "rgba(124,58,237,0.15)",
            border: "1px solid rgba(124,58,237,0.3)",
            borderRadius: 8,
            fontSize: 12,
            color: "#c4b5fd",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}>
          📎 {m.fileName || "File"}
        </div>
      );
    }
    return (
      <div
        style={{
          color: "#d1d5db",
          fontSize: 13,
          lineHeight: 1.5,
          marginTop: 2,
          wordBreak: "break-word",
        }}>
        {m.text}
      </div>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        right: 16,
        bottom: 100,
        width: 370,
        maxHeight: 540,
        background: "rgba(10,10,22,0.96)",
        backdropFilter: "blur(20px)",
        border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 16,
        display: "flex",
        flexDirection: "column",
        zIndex: 200,
        boxShadow:
          "0 12px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(124,58,237,0.1)",
      }}>
      {/* ── Header ─────────────────────────────────────────── */}
      <div
        style={{
          padding: "22px 24px 18px",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}>
        <span
          style={{
            color: "#e8e8f0",
            fontWeight: 600,
            fontSize: 14,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}>
          💬 Chat
        </span>
        <button
          onClick={onClose}
          style={{
            background: "rgba(255,255,255,0.06)",
            border: "none",
            color: "#6b7280",
            cursor: "pointer",
            fontSize: 14,
            width: 28,
            height: 28,
            borderRadius: 8,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "all 0.2s",
          }}>
          ✕
        </button>
      </div>

      {/* ── Messages ───────────────────────────────────────── */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "18px 18px 24px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}>
        {messages.length === 0 && (
          <div
            style={{
              color: "#4b5563",
              fontSize: 12,
              textAlign: "center",
              marginTop: 40,
            }}>
            No messages yet. Say hi! 👋
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: "stretch",
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.05)",
              borderRadius: 14,
              padding: "12px 14px",
            }}>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "baseline",
                marginBottom: 4,
              }}>
              <span style={{ color: "#ffffff", fontWeight: 600, fontSize: 13 }}>
                {m.userName}
              </span>
              <span style={{ color: "#7c859f", fontSize: 11 }}>
                {new Date(m.ts).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
            {renderMessageContent(m)}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* ── Emoji Picker Panel ─────────────────────────────── */}
      {showEmoji && (
        <div
          style={{
            borderTop: "1px solid rgba(255,255,255,0.08)",
            padding: "10px 12px",
            maxHeight: 220,
            overflowY: "auto",
          }}>
          <div
            style={{
              display: "flex",
              gap: 4,
              marginBottom: 8,
              flexWrap: "wrap",
            }}>
            {EMOJI_CATEGORIES.map((cat, i) => (
              <button
                key={cat.label}
                onClick={() => setEmojiCat(i)}
                style={{
                  background:
                    emojiCat === i
                      ? "rgba(124,58,237,0.3)"
                      : "rgba(255,255,255,0.06)",
                  border:
                    emojiCat === i
                      ? "1px solid rgba(124,58,237,0.5)"
                      : "1px solid transparent",
                  borderRadius: 6,
                  padding: "3px 8px",
                  fontSize: 10,
                  color: "#c4c4d4",
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}>
                {cat.label}
              </button>
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(8, 1fr)",
              gap: 2,
            }}>
            {EMOJI_CATEGORIES[emojiCat].emojis.map((emoji) => (
              <button
                key={emoji}
                onClick={() => insertEmoji(emoji)}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: 20,
                  cursor: "pointer",
                  padding: 4,
                  borderRadius: 6,
                  transition: "background 0.15s",
                }}
                onMouseEnter={(e) =>
                  (e.target.style.background = "rgba(255,255,255,0.1)")
                }
                onMouseLeave={(e) => (e.target.style.background = "none")}>
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── GIF Picker Panel ───────────────────────────────── */}
      {showGif && (
        <div
          style={{
            borderTop: "1px solid rgba(255,255,255,0.08)",
            padding: "10px 12px",
            maxHeight: 240,
            overflowY: "auto",
          }}>
          <div
            style={{
              fontSize: 11,
              color: "#6b7280",
              marginBottom: 8,
              fontWeight: 500,
            }}>
            Pick a GIF
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 6,
            }}>
            {BUILTIN_GIFS.map((gif) => (
              <button
                key={gif.id}
                onClick={() => sendGif(gif.url)}
                title={gif.label}
                style={{
                  background: "none",
                  border: "2px solid transparent",
                  borderRadius: 8,
                  cursor: "pointer",
                  padding: 0,
                  overflow: "hidden",
                  transition: "border-color 0.2s",
                  height: 80,
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.borderColor = "#7c3aed")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.borderColor = "transparent")
                }>
                <img
                  src={gif.url}
                  alt={gif.label}
                  loading="lazy"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Input bar ──────────────────────────────────────── */}
      <div
        style={{
          padding: "10px 12px",
          borderTop: "1px solid rgba(255,255,255,0.08)",
          display: "flex",
          gap: 6,
          alignItems: "center",
        }}>
        {/* Attachment button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Send file"
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            fontSize: 18,
            color: "#6b7280",
            padding: "4px",
            borderRadius: 6,
            transition: "color 0.2s",
            flexShrink: 0,
          }}
          onMouseEnter={(e) => (e.target.style.color = "#a78bfa")}
          onMouseLeave={(e) => (e.target.style.color = "#6b7280")}>
          📎
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          style={{ display: "none" }}
          onChange={handleFileSelect}
        />

        {/* GIF button */}
        <button
          onClick={() => {
            setShowGif((v) => !v);
            setShowEmoji(false);
          }}
          title="Send GIF"
          style={{
            background: showGif ? "rgba(124,58,237,0.3)" : "none",
            border: showGif
              ? "1px solid rgba(124,58,237,0.5)"
              : "1px solid transparent",
            cursor: "pointer",
            fontSize: 10,
            fontWeight: 800,
            color: showGif ? "#c4b5fd" : "#6b7280",
            padding: "4px 6px",
            borderRadius: 6,
            transition: "all 0.2s",
            flexShrink: 0,
            letterSpacing: 0.5,
          }}>
          GIF
        </button>

        {/* Emoji button */}
        <button
          onClick={() => {
            setShowEmoji((v) => !v);
            setShowGif(false);
          }}
          title="Emoji"
          style={{
            background: showEmoji ? "rgba(124,58,237,0.3)" : "none",
            border: showEmoji
              ? "1px solid rgba(124,58,237,0.5)"
              : "1px solid transparent",
            cursor: "pointer",
            fontSize: 18,
            color: "#6b7280",
            padding: "2px 4px",
            borderRadius: 6,
            transition: "all 0.2s",
            flexShrink: 0,
          }}>
          😊
        </button>

        {/* Text input */}
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") send();
          }}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder="Type a message..."
          style={{
            flex: 1,
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 10,
            padding: "10px 14px",
            color: "#e8e8f0",
            fontSize: 13,
            outline: "none",
            minWidth: 0,
          }}
        />

        {/* Send button */}
        <button
          onClick={send}
          style={{
            background: text.trim() ? "#7c3aed" : "rgba(124,58,237,0.3)",
            border: "none",
            borderRadius: 10,
            padding: "0 14px",
            height: 38,
            color: "#fff",
            fontWeight: 600,
            cursor: text.trim() ? "pointer" : "default",
            fontSize: 14,
            transition: "background 0.2s",
            flexShrink: 0,
          }}>
          Send
        </button>
      </div>
    </div>
  );
}
