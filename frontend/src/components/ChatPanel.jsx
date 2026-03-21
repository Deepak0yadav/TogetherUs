import { useEffect, useRef, useState } from "react";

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
  const [attachment, setAttachment] = useState(null);
  const [composerError, setComposerError] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const emojiPickerRef = useRef(null);

  /* ── Socket listeners ──────────────────────────────────── */
  useEffect(() => {
    if (!socket) return;
    socket.emit("chat:history", null, (history) => {
    socket.emit("chat:history", null, (history) => {
      if (Array.isArray(history)) setMessages(history);
    });
    const handler = (msg) => {
      // Deduplicate: replace optimistic message if IDs match, otherwise append
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === msg.id);
        if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
        if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
        return [...prev.slice(-99), msg];
      });
    };
    socket.on("chat:message", handler);
    return () => socket.off("chat:message", handler);
    socket.on("chat:message", handler);
    return () => socket.off("chat:message", handler);
  }, [socket]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!emojiOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!emojiPickerRef.current?.contains(event.target)) {
        setEmojiOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [emojiOpen]);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setComposerError("File must be under 2 MB.");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const mimeType = file.type || "application/octet-stream";
      const kind = mimeType.startsWith("image/")
        ? "image"
        : mimeType.startsWith("video/")
          ? "video"
          : mimeType.startsWith("audio/")
            ? "audio"
            : "file";

      setAttachment({
        name: file.name,
        mimeType,
        size: file.size,
        dataUrl,
        kind,
      });
      setComposerError("");
    } catch (error) {
      setComposerError(error.message || "Failed to attach file.");
    }
  }

  function insertEmoji(emoji) {
    const input = inputRef.current;
    const selectionStart = input?.selectionStart ?? text.length;
    const selectionEnd = input?.selectionEnd ?? text.length;
    const nextText = `${text.slice(0, selectionStart)}${emoji}${text.slice(selectionEnd)}`;

    setText(nextText);
    setComposerError("");
    setEmojiOpen(false);

    requestAnimationFrame(() => {
      input?.focus();
      const nextCaret = selectionStart + emoji.length;
      input?.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function send() {
    const trimmedText = text.trim();
    if ((!trimmedText && !attachment) || !socket) return;

    socket.emit("chat:message", {
      text: text,
      attachment,
    });

    setText("");
    setAttachment(null);
    setComposerError("");
    setEmojiOpen(false);
  }

  function handleComposerKeyDown(event) {
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  }

  return (
    <div
      aria-hidden={!open}
      style={{
        position: "fixed",
        top: DRAWER_TOP,
        right: 0,
        bottom: DRAWER_BOTTOM,
        width: "min(380px, calc(100vw - 24px))",
        background: "rgba(25, 27, 48, 0.97)",
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        borderLeft: "1px solid rgba(255,255,255,0.08)",
        display: "flex",
        flexDirection: "column",
        zIndex: 180,
        boxShadow: "-20px 0 40px rgba(0,0,0,0.28)",
        transform: open ? "translateX(0)" : "translateX(100%)",
        opacity: open ? 1 : 0,
        pointerEvents: open ? "auto" : "none",
        transition:
          "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
      }}>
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
            color: "#ffffff",
            fontWeight: 700,
            fontSize: 18,
            letterSpacing: "0.01em",
          }}>
          Chat
        </span>
        <button
          onClick={onClose}
          style={{
            background: "transparent",
            border: "none",
            color: "#cbd5e1",
            cursor: "pointer",
            fontSize: 18,
            width: 32,
            height: 32,
            borderRadius: 8,
          }}>
          x
        </button>
      </div>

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
              margin: "auto 12px",
              textAlign: "center",
              color: "#7c859f",
              fontSize: 14,
              lineHeight: 1.6,
            }}>
            No messages yet. Say hi!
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
            {m.text ? (
              <div
                style={{
                  color: "#dde3f1",
                  fontSize: 14,
                  lineHeight: 1.55,
                  marginBottom: m.attachment ? 10 : 0,
                  wordBreak: "break-word",
                  whiteSpace: "pre-wrap",
                }}>
                {m.text}
              </div>
            ) : null}
            {m.attachment ? renderAttachmentPreview(m.attachment) : null}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div
        style={{
          padding: "16px",
          borderTop: "1px solid rgba(255,255,255,0.07)",
          background:
            "linear-gradient(180deg, rgba(25,27,48,0) 0%, rgba(25,27,48,0.92) 18%)",
        }}>
        {attachment ? (
          <div
            style={{
              marginBottom: 12,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 14,
              padding: 12,
            }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 10,
              }}>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}>
                  {attachment.name}
                </div>
                <div style={{ color: "#98a3c7", fontSize: 12 }}>
                  {formatFileSize(attachment.size)}
                </div>
              </div>
              <button
                onClick={() => setAttachment(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  cursor: "pointer",
                  fontSize: 16,
                }}>
                x
              </button>
            </div>
            {renderAttachmentPreview(attachment)}
          </div>
        ) : null}

        {composerError ? (
          <div style={{ color: "#fca5a5", fontSize: 12, marginBottom: 10 }}>
            {composerError}
          </div>
        ) : null}

        <div style={{ position: "relative" }}>
          <div
            style={{
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: 18,
              padding: 12,
            }}>
            <textarea
              ref={inputRef}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (composerError) setComposerError("");
              }}
              onKeyDown={handleComposerKeyDown}
              onKeyUp={(e) => e.stopPropagation()}
              onKeyPress={(e) => e.stopPropagation()}
              placeholder="Type a message..."
              rows={2}
              style={{
                width: "100%",
                background: "transparent",
                border: "none",
                color: "#e8e8f0",
                fontSize: 15,
                lineHeight: 1.5,
                outline: "none",
                resize: "none",
                fontFamily: "Inter, system-ui, sans-serif",
              }}
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginTop: 6,
              }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  onChange={handleFileChange}
                  style={{ display: "none" }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    border: "1px solid rgba(255,255,255,0.1)",
                    background: "rgba(255,255,255,0.05)",
                    color: "#fff",
                    cursor: "pointer",
                    fontSize: 18,
                  }}
                  title="Attach file">
                  +
                </button>
                <div
                  ref={emojiPickerRef}
                  style={{ position: "relative" }}>
                  <button
                    onClick={() => setEmojiOpen((prev) => !prev)}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      border: "1px solid rgba(255,255,255,0.1)",
                      background: "rgba(255,255,255,0.05)",
                      color: "#fff",
                      cursor: "pointer",
                      fontSize: 18,
                    }}
                    title="Add emoji">
                    🙂
                  </button>

                  {emojiOpen ? (
                    <div
                      style={{
                        position: "absolute",
                        left: 0,
                        bottom: 46,
                        width: 220,
                        background: "rgba(18, 20, 36, 0.98)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        borderRadius: 16,
                        padding: 12,
                        display: "grid",
                        gridTemplateColumns: "repeat(6, 1fr)",
                        gap: 8,
                        boxShadow: "0 16px 32px rgba(0,0,0,0.35)",
                      }}>
                      {EMOJI_OPTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          onClick={() => insertEmoji(emoji)}
                          style={{
                            width: 28,
                            height: 28,
                            border: "none",
                            background: "transparent",
                            cursor: "pointer",
                            fontSize: 20,
                          }}>
                          {emoji}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <button
                onClick={send}
                disabled={!text.trim() && !attachment}
                style={{
                  background:
                    !text.trim() && !attachment
                      ? "rgba(124,58,237,0.35)"
                      : "linear-gradient(135deg, #7c3aed, #6d28d9)",
                  border: "none",
                  borderRadius: 14,
                  padding: "12px 18px",
                  color: "#fff",
                  fontWeight: 700,
                  cursor:
                    !text.trim() && !attachment ? "not-allowed" : "pointer",
                  fontSize: 14,
                  minWidth: 82,
                }}>
                Send
              </button>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
