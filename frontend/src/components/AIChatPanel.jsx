import { useEffect, useRef, useState } from 'react';

export default function AIChatPanel({ socket, roomId, open, onClose }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!open || !socket || !roomId) return;

    socket.emit('ai:history', { roomId }, (res) => {
      if (res?.ok && Array.isArray(res.messages)) {
        setMessages(res.messages);
      }
    });

    const onUserMessage = (message) => {
      setMessages((prev) => [...prev, message]);
      setSending(false);
    };

    const onAssistantStart = ({ id, ts }) => {
      setMessages((prev) => [...prev, { id, type: 'assistant', text: '', ts, streaming: true }]);
    };

    const onAssistantChunk = ({ id, delta }) => {
      setMessages((prev) => prev.map((item) => {
        if (item.id !== id) return item;
        return { ...item, text: `${item.text || ''}${delta || ''}`, streaming: true };
      }));
    };

    const onAssistantDone = (message) => {
      setMessages((prev) => prev.map((item) => {
        if (item.id !== message.id) return item;
        return { ...item, ...message, streaming: false };
      }));
      setSending(false);
    };

    const onError = (payload = {}) => {
      setError(payload.message || 'Failed to get ChatGPT response.');
      setSending(false);
    };

    socket.on('ai:user-message', onUserMessage);
    socket.on('ai:assistant-start', onAssistantStart);
    socket.on('ai:assistant-chunk', onAssistantChunk);
    socket.on('ai:assistant-done', onAssistantDone);
    socket.on('ai:error', onError);

    return () => {
      socket.off('ai:user-message', onUserMessage);
      socket.off('ai:assistant-start', onAssistantStart);
      socket.off('ai:assistant-chunk', onAssistantChunk);
      socket.off('ai:assistant-done', onAssistantDone);
      socket.off('ai:error', onError);
    };
  }, [open, socket, roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  function sendPrompt() {
    const prompt = text.trim();
    if (!prompt || !socket || !roomId || sending) return;

    setError('');
    setSending(true);
    setText('');

    socket.emit('ai:prompt', { roomId, text: prompt }, (res) => {
      if (res?.error) {
        setSending(false);
        setError(res.error);
      }
    });
  }

  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        right: 16,
        bottom: 100,
        width: 390,
        maxHeight: 560,
        background: 'rgba(10,10,22,0.96)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 16,
        display: 'flex',
        flexDirection: 'column',
        zIndex: 220,
        boxShadow: '0 12px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(16,185,129,0.16)',
      }}
    >
      <div
        style={{
          padding: '18px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span style={{ color: '#e8e8f0', fontWeight: 600, fontSize: 14 }}>
          ChatGPT
        </span>
        <button
          onClick={onClose}
          style={{
            background: 'rgba(255,255,255,0.06)',
            border: 'none',
            color: '#6b7280',
            cursor: 'pointer',
            fontSize: 14,
            width: 28,
            height: 28,
            borderRadius: 8,
          }}
        >
          ✕
        </button>
      </div>

      {error && (
        <div
          style={{
            margin: '10px 12px 0',
            padding: '8px 10px',
            borderRadius: 8,
            background: 'rgba(239,68,68,0.12)',
            border: '1px solid rgba(239,68,68,0.35)',
            color: '#fca5a5',
            fontSize: 12,
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '14px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {messages.length === 0 && (
          <div style={{ color: '#64748b', fontSize: 12, textAlign: 'center', marginTop: 28 }}>
            Ask anything and get a live response in this shared room.
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            style={{
              alignSelf: message.type === 'user' ? 'flex-end' : 'stretch',
              maxWidth: message.type === 'user' ? '88%' : '100%',
              background: message.type === 'user' ? 'rgba(124,58,237,0.24)' : 'rgba(255,255,255,0.04)',
              border: message.type === 'user'
                ? '1px solid rgba(124,58,237,0.45)'
                : '1px solid rgba(255,255,255,0.08)',
              borderRadius: 12,
              padding: '10px 12px',
            }}
          >
            <div style={{ color: '#e5e7eb', fontSize: 13, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
              {message.text}
              {message.streaming && <span style={{ color: '#34d399' }}>▍</span>}
            </div>
            <div style={{ marginTop: 6, color: '#7c859f', fontSize: 11 }}>
              {message.type === 'user' ? (message.userName || 'You') : 'ChatGPT'}
            </div>
          </div>
        ))}

        {sending && (
          <div style={{ color: '#6ee7b7', fontSize: 12 }}>
            Sending prompt...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div
        style={{
          padding: '10px 12px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          gap: 8,
          alignItems: 'center',
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') sendPrompt();
          }}
          placeholder='Ask ChatGPT...'
          style={{
            flex: 1,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 10,
            padding: '10px 12px',
            color: '#e8e8f0',
            fontSize: 13,
            outline: 'none',
          }}
        />
        <button
          onClick={sendPrompt}
          disabled={!text.trim() || sending}
          style={{
            background: text.trim() && !sending ? '#10b981' : 'rgba(16,185,129,0.35)',
            border: 'none',
            borderRadius: 10,
            padding: '0 14px',
            height: 38,
            color: '#fff',
            fontWeight: 600,
            cursor: text.trim() && !sending ? 'pointer' : 'default',
            fontSize: 13,
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
