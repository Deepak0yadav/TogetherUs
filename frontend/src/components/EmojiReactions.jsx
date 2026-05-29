import { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const REACTIONS = ['👋', '❤️', '😂', '🎉', '👍', '🔥', '😮', '💜'];

function FloatingEmoji({ emoji, onDone }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const timer = setTimeout(onDone, 2000);
    return () => clearTimeout(timer);
  }, [onDone]);

  const left = 30 + Math.random() * 40;
  return (
    <div ref={ref} style={{
      position: 'fixed', bottom: 120, left: `${left}%`,
      fontSize: 32, pointerEvents: 'none', zIndex: 300,
      animation: 'emoji-float 2s ease-out forwards',
    }}>
      {emoji}
    </div>
  );
}

export default function EmojiReactions({ socket, open, onClose }) {
  const [floats, setFloats] = useState([]);

  useEffect(() => {
    if (!socket) return;
    const handler = ({ emoji }) => {
      const id = Date.now() + Math.random();
      setFloats((prev) => [...prev, { id, emoji }]);
    };
    socket.on('chat:reaction', handler);
    return () => socket.off('chat:reaction', handler);
  }, [socket]);

  function removeFloat(id) {
    setFloats((prev) => prev.filter((f) => f.id !== id));
  }

  function sendReaction(emoji) {
    if (!socket) return;
    socket.emit('chat:reaction', { emoji });
    onClose?.();
  }

  return (
    <>
      {/* Floating emojis */}
      {floats.map((f) => (
        <FloatingEmoji key={f.id} emoji={f.emoji} onDone={() => removeFloat(f.id)} />
      ))}

      {/* Picker popup — 8-bit pixel art style */}
      {open && (
        <div
          className="bg-cloud border-4 border-ink shadow-neo"
          style={{
            position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)',
            padding: '10px 14px', display: 'flex', gap: 4, zIndex: 250,
          }}>
          {REACTIONS.map((e) => (
            <button
              key={e}
              onClick={() => sendReaction(e)}
              className="bg-transparent border-2 border-transparent text-2xl cursor-pointer p-1 hover:bg-sunny hover:border-ink transition-none"
            >
              {e}
            </button>
          ))}
          <button
            onClick={onClose}
            className="bg-cloud border-2 border-ink text-ink cursor-pointer text-xs w-7 h-7 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none ml-1"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* CSS animation (kept in index.css but preserved here as fallback) */}
      <style>{`
        @keyframes emoji-float {
          0% { opacity: 1; transform: translateY(0) scale(1); }
          100% { opacity: 0; transform: translateY(-200px) scale(1.5); }
        }
      `}</style>
    </>
  );
}
