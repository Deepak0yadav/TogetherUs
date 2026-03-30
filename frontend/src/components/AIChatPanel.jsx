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
      className="bg-cloud border-l-4 border-ink shadow-neo flex flex-col"
      style={{
        position: "fixed",
        top: DRAWER_TOP,
        right: 0,
        bottom: DRAWER_BOTTOM,
        width: "min(380px, calc(100vw - 24px))",
        zIndex: 180,
        transform: open ? "translateX(0)" : "translateX(100%)",
        opacity: open ? 1 : 0,
        pointerEvents: open ? "auto" : "none",
        transition:
          "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
      }}>
      {/* Header */}
      <div className="px-5 py-4 border-b-4 border-ink flex items-center justify-between bg-action">
        <span className="font-pixel text-sm text-cloud">
          AI Assistant
        </span>
        <button
          onClick={onClose}
          className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
          ✕
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 bg-sky/20">
        {messages.length === 0 && (
          <div className="m-auto text-center font-pixel text-[10px] text-ink/50 leading-relaxed px-4">
            Hello! I'm your AI assistant. How can I help?
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`border-4 border-ink shadow-neo-sm px-4 py-3 max-w-[85%] font-sans text-ink text-sm leading-relaxed break-words ${
              m.type === "user"
                ? "bg-sunny self-end"
                : "bg-cloud self-start"
            }`}>
            {m.text || m.content}
          </div>
        ))}

        {loading && (
          <div className="border-4 border-ink shadow-neo-sm px-4 py-3 bg-cloud self-start max-w-[85%]">
            <span className="font-pixel text-[10px] text-action animate-pulse">
              AI is thinking...
            </span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="p-3 border-t-4 border-ink bg-cloud flex gap-2">
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask me anything..."
          disabled={loading}
          className="flex-1 border-4 border-ink bg-cloud text-ink px-3 py-2 text-sm font-sans resize-none outline-none placeholder:text-ink/30 max-h-[100px]"
          rows={1}
        />
        <button
          onClick={send}
          disabled={loading || !text.trim()}
          className={`font-pixel text-[10px] uppercase border-4 border-ink px-4 py-2 transition-none ${
            loading || !text.trim()
              ? "bg-ink/20 text-ink/30 cursor-not-allowed"
              : "bg-action text-cloud cursor-pointer shadow-neo-sm hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none"
          }`}>
          Send
        </button>
      </div>
    </div>
  );
}
