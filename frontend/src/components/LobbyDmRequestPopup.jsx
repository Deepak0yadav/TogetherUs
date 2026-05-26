import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const TIMEOUT_SECONDS = 30;
const PIXEL = "'Press Start 2P', monospace";

export default function LobbyDmRequestPopup({ request, onAccept, onDecline, onBlock }) {
  const [secondsLeft, setSecondsLeft] = useState(TIMEOUT_SECONDS);

  useEffect(() => {
    if (!request) return;
    setSecondsLeft(TIMEOUT_SECONDS);

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onDecline?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [request?.requesterId]);

  useEffect(() => {
    if (!request) return;
    window.dispatchEvent(new CustomEvent('inviteModalOpen'));
    return () => {
      window.dispatchEvent(new CustomEvent('inviteModalClose'));
    };
  }, [request?.requesterId]);

  if (!request) return null;

  const isUrgent = secondsLeft <= 10;
  const blockEvent = (e) => { e.stopPropagation(); e.preventDefault(); };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[9998]"
        style={{ background: 'rgba(0,0,0,0.25)', pointerEvents: 'all' }}
        onClick={blockEvent}
        onMouseDown={blockEvent}
        onPointerDown={blockEvent}
      />

      <motion.div
        initial={{ opacity: 0, y: -100, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -80, scale: 0.95 }}
        transition={{ type: 'spring', damping: 18, stiffness: 300 }}
        className="fixed top-6 left-1/2 z-[9999] w-full max-w-sm"
        style={{ transform: 'translateX(-50%)', pointerEvents: 'all' }}
        onClick={blockEvent}
        onMouseDown={blockEvent}
        onPointerDown={blockEvent}
      >
        <div
          className="mx-4 overflow-hidden"
          style={{
            background: 'linear-gradient(145deg, #0d0d1a 0%, #1a1a2e 60%, #12122a 100%)',
            border: '3px solid #4FC3F7',
            boxShadow: '0 0 20px rgba(79,195,247,0.25), 0 0 60px rgba(79,195,247,0.08), inset 0 1px 0 rgba(79,195,247,0.15), 0 25px 50px rgba(0,0,0,0.6)',
            borderRadius: '4px',
            position: 'relative',
          }}
        >
          {/* Pixel corner accents */}
          <div style={{ position: 'absolute', top: 0, left: 0, width: '8px', height: '8px', background: '#4FC3F7', zIndex: 2 }} />
          <div style={{ position: 'absolute', top: 0, right: 0, width: '8px', height: '8px', background: '#4FC3F7', zIndex: 2 }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, width: '8px', height: '8px', background: '#4FC3F7', zIndex: 2 }} />
          <div style={{ position: 'absolute', bottom: 0, right: 0, width: '8px', height: '8px', background: '#4FC3F7', zIndex: 2 }} />

          {/* Timer progress bar */}
          <div style={{ height: '4px', background: 'rgba(79,195,247,0.1)' }}>
            <motion.div
              style={{
                height: '100%',
                background: isUrgent
                  ? 'linear-gradient(90deg, #FF2D78, #ff4d90)'
                  : 'linear-gradient(90deg, #4FC3F7, #81D4FA)',
                boxShadow: isUrgent
                  ? '0 0 8px rgba(255,45,120,0.6)'
                  : '0 0 8px rgba(79,195,247,0.4)',
              }}
              initial={{ width: '100%' }}
              animate={{ width: `${(secondsLeft / TIMEOUT_SECONDS) * 100}%` }}
              transition={{ duration: 1, ease: 'linear' }}
            />
          </div>

          <div style={{ padding: '14px 16px 16px' }}>
            {/* Header row */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '14px',
            }}>
              <div style={{
                fontFamily: PIXEL,
                fontSize: '9px',
                color: '#4FC3F7',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                textShadow: '0 0 10px rgba(79,195,247,0.5)',
              }}>
                ✉ CHAT REQUEST
              </div>
              <div style={{
                fontFamily: PIXEL,
                fontSize: '10px',
                color: isUrgent ? '#FF2D78' : '#4FC3F7',
                fontWeight: 700,
                letterSpacing: '0.05em',
                textShadow: isUrgent ? '0 0 8px rgba(255,45,120,0.5)' : '0 0 8px rgba(79,195,247,0.4)',
                animation: isUrgent ? 'dmTimerPulse 0.6s ease-in-out infinite' : 'none',
              }}>
                {secondsLeft}S
              </div>
            </div>

            {/* Name box */}
            <div style={{
              background: 'rgba(0,0,0,0.35)',
              border: '1px solid rgba(79,195,247,0.12)',
              borderRadius: '2px',
              padding: '12px',
              marginBottom: '12px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '2px',
                  border: '2px solid #4FC3F7',
                  boxShadow: '0 0 8px rgba(79,195,247,0.2)',
                  flexShrink: 0,
                  background: 'linear-gradient(135deg, #1565C0, #0D47A1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '20px',
                }}>
                  💬
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <p style={{
                    fontFamily: PIXEL,
                    fontSize: '10px',
                    color: '#fff',
                    fontWeight: 700,
                    margin: 0,
                    lineHeight: 1.3,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}>
                    {request.fromDisplayName || 'Someone'}
                  </p>
                  <p style={{
                    fontFamily: 'sans-serif',
                    fontSize: '11px',
                    color: 'rgba(255,255,255,0.45)',
                    margin: '4px 0 0',
                    lineHeight: 1.3,
                  }}>
                    wants to chat privately
                  </p>
                </div>
              </div>
            </div>

            {/* CTA */}
            <p style={{
              fontFamily: PIXEL,
              fontSize: '7px',
              color: 'rgba(255,255,255,0.65)',
              textAlign: 'center',
              margin: '0 0 14px',
              lineHeight: 1.6,
              letterSpacing: '0.03em',
            }}>
              💬 Wants to have a private conversation
            </p>

            {/* Buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={(e) => { blockEvent(e); onDecline?.(); }}
                onMouseDown={blockEvent}
                onPointerDown={blockEvent}
                className="dm-btn-decline"
                style={{
                  fontFamily: PIXEL,
                  fontSize: '8px',
                  textTransform: 'uppercase',
                  padding: '10px 0',
                  background: '#2a2a2a',
                  color: 'rgba(255,255,255,0.55)',
                  border: '2px solid #444',
                  borderRadius: '2px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  letterSpacing: '0.05em',
                  boxShadow: '0 3px 0 #000',
                }}
              >
                NOT NOW
              </button>
              <button
                type="button"
                onClick={(e) => { blockEvent(e); onAccept?.(); }}
                onMouseDown={blockEvent}
                onPointerDown={blockEvent}
                className="dm-btn-accept"
                style={{
                  fontFamily: PIXEL,
                  fontSize: '8px',
                  textTransform: 'uppercase',
                  padding: '10px 0',
                  background: 'linear-gradient(135deg, #0288D1, #0277BD)',
                  color: '#fff',
                  border: '2px solid #000',
                  borderRadius: '2px',
                  cursor: 'pointer',
                  fontWeight: 700,
                  transition: 'all 0.15s ease',
                  letterSpacing: '0.05em',
                  boxShadow: '0 0 15px rgba(2,136,209,0.35), 0 3px 0 #000',
                  textShadow: '0 1px 2px rgba(0,0,0,0.3)',
                  animation: 'dmAcceptPulse 2s ease-in-out infinite',
                }}
              >
                ACCEPT ✨
              </button>
            </div>

            <div style={{ marginTop: '10px', textAlign: 'center' }}>
              <button
                type="button"
                onClick={(e) => { blockEvent(e); onBlock?.(); }}
                onMouseDown={blockEvent}
                onPointerDown={blockEvent}
                style={{
                  fontFamily: 'sans-serif',
                  fontSize: '11px',
                  color: '#FF4444',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  opacity: 0.9,
                }}
              >
                Block this user
              </button>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes dmTimerPulse {
            0%, 100% { transform: scale(1); opacity: 1; }
            50%       { transform: scale(1.15); opacity: 0.8; }
          }
          @keyframes dmAcceptPulse {
            0%, 100% { box-shadow: 0 0 15px rgba(2,136,209,0.35), 0 3px 0 #000; }
            50%       { box-shadow: 0 0 25px rgba(2,136,209,0.55), 0 0 40px rgba(2,136,209,0.15), 0 3px 0 #000; }
          }
          .dm-btn-decline:hover {
            background: #3a3a3a !important;
            color: rgba(255,255,255,0.8) !important;
            border-color: #555 !important;
          }
          .dm-btn-decline:active { transform: translateY(2px); box-shadow: none !important; }
          .dm-btn-accept:hover {
            background: linear-gradient(135deg, #039BE5, #0288D1) !important;
            box-shadow: 0 0 25px rgba(2,136,209,0.5), 0 3px 0 #000 !important;
          }
          .dm-btn-accept:active { transform: translateY(2px); box-shadow: 0 0 10px rgba(2,136,209,0.3) !important; }
        `}</style>
      </motion.div>
    </AnimatePresence>
  );
}
