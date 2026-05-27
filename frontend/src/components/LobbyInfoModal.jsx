import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const PIXEL = "'Press Start 2P', monospace";

const SECTIONS = [
  {
    heading: 'GET STARTED',
    items: [
      'Move with arrow keys or WASD',
      'Walk near players to see their profiles',
      'Click a player to open their profile card',
      'Press E near someone to open interaction options',
    ],
  },
  {
    heading: 'LOBBY ACTIONS',
    items: [
      '🎙️ Proximity audio activates when you\'re nearby',
      'Mute yourself from the controls bar anytime',
      'Click your avatar to edit your display name',
      'Leave the lobby from the top-right menu',
    ],
  },
  {
    heading: 'INVITES & REQUESTS',
    items: [
      'Send a date request from any player\'s profile card',
      'The other player gets a popup to accept or decline',
      'Accepted invite opens a shared private room',
      'Declined requests disappear quietly — no awkwardness',
    ],
  },
  {
    heading: 'SAFETY & PRIVACY',
    items: [
      'Block or report any player from their profile card',
      '🛡️ Blocked players can no longer contact you',
      'Your position resets each time you enter the lobby',
    ],
  },
];

export default function LobbyInfoModal({ open, onClose }) {
  const panelRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);

  // Focus management
  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement;
      // Wait for animation frame so the panel is mounted
      requestAnimationFrame(() => closeButtonRef.current?.focus());
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [open]);

  // ESC to close
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  // Dispatch Phaser focus events (same pattern as other lobby modals)
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('inviteModalOpen'));
    return () => window.dispatchEvent(new CustomEvent('inviteModalClose'));
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop — blocks Phaser clicks */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[9998]"
            style={{ background: 'rgba(0,0,0,0.55)', pointerEvents: 'all' }}
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Centering shell — keeps framer-motion y-animation from fighting CSS translate */}
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
            style={{ pointerEvents: 'none' }}
          >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="How to Use the Lobby"
            initial={{ opacity: 0, y: -20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ type: 'spring', damping: 22, stiffness: 320 }}
            className="w-full max-w-sm"
            style={{ pointerEvents: 'all' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="mx-4 overflow-hidden flex flex-col"
              style={{
                background: 'linear-gradient(145deg, #0d0d1a 0%, #1a1a2e 60%, #12122a 100%)',
                border: '3px solid #FFD700',
                boxShadow:
                  '0 0 20px rgba(255,215,0,0.2), 0 0 60px rgba(255,215,0,0.06), inset 0 1px 0 rgba(255,215,0,0.12), 0 25px 50px rgba(0,0,0,0.6)',
                borderRadius: '4px',
                maxHeight: 'calc(100dvh - 80px)',
                position: 'relative',
              }}
            >
              {/* Pixel corner accents */}
              {['top-0 left-0', 'top-0 right-0', 'bottom-0 left-0', 'bottom-0 right-0'].map((pos) => (
                <div
                  key={pos}
                  className={`absolute ${pos}`}
                  style={{ width: 8, height: 8, background: '#FFD700', zIndex: 2 }}
                />
              ))}

              {/* Header */}
              <div
                className="flex items-center justify-between px-4 py-3 flex-shrink-0"
                style={{ borderBottom: '1px solid rgba(255,215,0,0.15)' }}
              >
                <span
                  style={{
                    fontFamily: PIXEL,
                    fontSize: '9px',
                    color: '#FFD700',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    textShadow: '0 0 10px rgba(255,215,0,0.45)',
                  }}
                >
                  ★ HOW TO USE THE LOBBY
                </span>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close info"
                  style={{
                    fontFamily: PIXEL,
                    fontSize: '10px',
                    color: 'rgba(255,255,255,0.5)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px 4px',
                    lineHeight: 1,
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = '#FFD700')}
                  onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.5)')}
                >
                  ✕
                </button>
              </div>

              {/* Scrollable body */}
              <div
                className="overflow-y-auto flex-1 px-4 py-4"
                style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,215,0,0.3) transparent' }}
              >
                {SECTIONS.map((section, si) => (
                  <div key={section.heading} style={{ marginBottom: si < SECTIONS.length - 1 ? 20 : 0 }}>
                    <p
                      style={{
                        fontFamily: PIXEL,
                        fontSize: '7px',
                        color: '#FFD700',
                        letterSpacing: '0.12em',
                        textTransform: 'uppercase',
                        margin: '0 0 8px',
                        textShadow: '0 0 8px rgba(255,215,0,0.35)',
                      }}
                    >
                      {section.heading}
                    </p>
                    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {section.items.map((item) => (
                        <li
                          key={item}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 8,
                          }}
                        >
                          <span style={{ color: '#FFD700', flexShrink: 0, lineHeight: 1.8, fontSize: '8px' }}>▸</span>
                          <span
                            style={{
                              fontFamily: 'sans-serif',
                              fontSize: '11px',
                              color: 'rgba(255,255,255,0.75)',
                              lineHeight: 1.6,
                            }}
                          >
                            {item}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}

                {/* Footer tip */}
                <p
                  style={{
                    fontFamily: 'sans-serif',
                    fontSize: '10px',
                    color: 'rgba(255,255,255,0.35)',
                    textAlign: 'center',
                    marginTop: 20,
                    marginBottom: 0,
                    lineHeight: 1.5,
                    fontStyle: 'italic',
                  }}
                >
                  💬 Need help? Contact support from the main menu.
                </p>
              </div>
            </div>
          </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
