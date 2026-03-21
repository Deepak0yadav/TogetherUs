import { useEffect, useRef, useState } from "react";

const DRAWER_TOP = 48;
const DRAWER_BOTTOM = 88;

export default function AIChatPanel({ socket, roomId, open, onClose }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  /* ── Socket listeners for AI chat ──────────────────────────────────── */
  useEffect(() => {
    if (!socket) return;

    socket.emit("ai:history", { roomId }, (res) => {
      if (res?.ok && Array.isArray(res.messages)) {
        setMessages(res.messages);
      }
    });

    const upsertMessage = (msg) => {
      if (!msg?.id) return;
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === msg.id);
        if (exists) return prev.map((m) => (m.id === msg.id ? msg : m));
        return [...prev.slice(-99), msg];
      });
    };

    const handleUserMessage = (msg) => {
      upsertMessage(msg);
    };

    const handleAssistantStart = ({ id, ts }) => {
      upsertMessage({
        id,
        type: "assistant",
        text: "",
        ts: ts || Date.now(),
      });
      setLoading(true);
    };

    const handleAssistantChunk = ({ id, delta }) => {
      if (!id || typeof delta !== "string") return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                type: "assistant",
                text: `${m.text || ""}${delta}`,
              }
            : m,
        ),
      );
    };

    const handleAssistantDone = (msg) => {
      upsertMessage(msg);
      setLoading(false);
    };

    const handleAiError = (error) => {
      setLoading(false);
      if (!error?.message) return;
      upsertMessage({
        id: `ai-error-${Date.now()}`,
        type: "assistant",
        text: `Error: ${error.message}`,
        ts: Date.now(),
      });
    };

    socket.on("ai:user-message", handleUserMessage);
    socket.on("ai:assistant-start", handleAssistantStart);
    socket.on("ai:assistant-chunk", handleAssistantChunk);
    socket.on("ai:assistant-done", handleAssistantDone);
    socket.on("ai:error", handleAiError);

    return () => {
      socket.off("ai:user-message", handleUserMessage);
      socket.off("ai:assistant-start", handleAssistantStart);
      socket.off("ai:assistant-chunk", handleAssistantChunk);
      socket.off("ai:assistant-done", handleAssistantDone);
      socket.off("ai:error", handleAiError);
    };
  }, [socket, roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function send() {
    const trimmedText = text.trim();
    if (!trimmedText || !socket || loading) return;
    setLoading(true);

    socket.emit("ai:prompt", {
      text: trimmedText,
      roomId,
    }, (res) => {
      if (res?.error) {
        setLoading(false);
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-error-${Date.now()}`,
            type: "assistant",
            text: `Error: ${res.error}`,
            ts: Date.now(),
          },
        ]);
      }
    });

    setText("");
  }

  function handleKeyDown(event) {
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
          AI Assistant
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
            Hello! I'm your AI assistant. How can I help?
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.type === "user" ? "flex-end" : "flex-start",
              maxWidth: "85%",
              background:
                m.type === "user"
                  ? "rgba(168, 85, 247, 0.15)"
                  : "rgba(100, 200, 255, 0.15)",
              border:
                m.type === "user"
                  ? "1px solid rgba(168, 85, 247, 0.3)"
                  : "1px solid rgba(100, 200, 255, 0.3)",
              borderRadius: 14,
              padding: "12px 14px",
              wordBreak: "break-word",
              color: "#e8e8f0",
              fontSize: 14,
              lineHeight: 1.5,
            }}>
            {m.text || m.content}
          </div>
        ))}

        {loading && (
          <div
            style={{
              alignSelf: "flex-start",
              background: "rgba(100, 200, 255, 0.15)",
              border: "1px solid rgba(100, 200, 255, 0.3)",
              borderRadius: 14,
              padding: "12px 14px",
              color: "#64c8ff",
              fontSize: 14,
            }}>
            AI is thinking...
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div
        style={{
          padding: "12px 18px",
          borderTop: "1px solid rgba(255,255,255,0.07)",
          display: "flex",
          gap: 8,
        }}>
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask me anything..."
          disabled={loading}
          style={{
            flex: 1,
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 8,
            color: "#e8e8f0",
            padding: "10px 12px",
            fontSize: 13,
            fontFamily: "inherit",
            resize: "none",
            maxHeight: 100,
            outline: "none",
          }}
          rows={1}
        />
        <button
          onClick={send}
          disabled={loading || !text.trim()}
          style={{
            background: "rgba(168, 85, 247, 0.2)",
            border: "1px solid rgba(168, 85, 247, 0.3)",
            borderRadius: 8,
            color: "#e8e8f0",
            cursor: loading || !text.trim() ? "not-allowed" : "pointer",
            padding: "10px 14px",
            fontSize: 13,
            fontWeight: 600,
            opacity: loading || !text.trim() ? 0.5 : 1,
          }}>
          Send
        </button>
      </div>
    </div>
  );
}
