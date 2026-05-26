import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getProfileAvatarSrc, getProfileInitial } from '../lib/profileAvatar';

const TIMEOUT_SECONDS = 30;
const PIXEL = "'Press Start 2P', monospace";

export default function LobbyInvitePopup({ invite, onAccept, onDecline, onBlock }) {
  const [secondsLeft, setSecondsLeft] = useState(TIMEOUT_SECONDS);

  useEffect(() => {
    if (!invite) return;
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
  }, [invite?.roomId]);

  // ── Phaser input isolation (same pattern as LobbyProfileCard) ──────────
  useEffect(() => {
    if (!invite) return;
    window.dispatchEvent(new CustomEvent('inviteModalOpen'));
    return () => {
      window.dispatchEvent(new CustomEvent('inviteModalClose'));
    };
  }, [invite?.roomId]);

  if (!invite) return null;

  const { fromProfile } = invite;
  const photo = getProfileAvatarSrc(fromProfile);
  const initial = getProfileInitial(fromProfile);
  const isUrgent = secondsLeft <= 10;

  // Block ALL pointer/mouse events from reaching the Phaser canvas below
  const blockEvent = (e) => { e.stopPropagation(); e.preventDefault(); };

  return (
    <AnimatePresence>
      {/* Full-screen invisible backdrop — blocks clicks to game world */}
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

      {/* Invite card */}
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
            border: '3px solid #FFD700',
            boxShadow: '0 0 20px rgba(255,215,0,0.25), 0 0 60px rgba(255,215,0,0.08), inset 0 1px 0 rgba(255,215,0,0.15), 0 25px 50px rgba(0,0,0,0.6)',
            borderRadius: '4px',
            position: 'relative',
          }}
        >
          {/* Pixel corner accents */}
          <div style={{ position: 'absolute', top: 0, left: 0, width: '8px', height: '8px', background: '#FFD700', zIndex: 2 }} />
          <div style={{ position: 'absolute', top: 0, right: 0, width: '8px', height: '8px', background: '#FFD700', zIndex: 2 }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, width: '8px', height: '8px', background: '#FFD700', zIndex: 2 }} />
          <div style={{ position: 'absolute', bottom: 0, right: 0, width: '8px', height: '8px', background: '#FFD700', zIndex: 2 }} />

          {/* Timer progress bar */}
          <div style={{ height: '4px', background: 'rgba(255,215,0,0.1)' }}>
            <motion.div
              style={{
                height: '100%',
                background: isUrgent
                  ? 'linear-gradient(90deg, #FF2D78, #ff4d90)'
                  : 'linear-gradient(90deg, #FFD700, #ffe566)',
                boxShadow: isUrgent
                  ? '0 0 8px rgba(255,45,120,0.6)'
                  : '0 0 8px rgba(255,215,0,0.4)',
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
                color: '#FFD700',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                textShadow: '0 0 10px rgba(255,215,0,0.5)',
                animation: 'inviteHeaderGlow 2s ease-in-out infinite alternate',
              }}>
                ★ ROOM INVITE
              </div>
              <div style={{
                fontFamily: PIXEL,
                fontSize: '10px',
                color: isUrgent ? '#FF2D78' : '#FFD700',
                fontWeight: 700,
                letterSpacing: '0.05em',
                textShadow: isUrgent ? '0 0 8px rgba(255,45,120,0.5)' : '0 0 8px rgba(255,215,0,0.4)',
                animation: isUrgent ? 'inviteTimerPulse 0.6s ease-in-out infinite' : 'none',
              }}>
                {secondsLeft}S
              </div>
            </div>

            {/* Profile section — inner dark box */}
            <div style={{
              background: 'rgba(0,0,0,0.35)',
              border: '1px solid rgba(255,215,0,0.12)',
              borderRadius: '2px',
              padding: '12px',
              marginBottom: '12px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {/* Photo */}
                <div style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '2px',
                  overflow: 'hidden',
                  border: '2px solid #FFD700',
                  boxShadow: '0 0 8px rgba(255,215,0,0.2)',
                  flexShrink: 0,
                  background: 'linear-gradient(135deg, #FF2D78, #9b59b6)',
                }}>
                  {photo ? (
                    <img
                      src={photo}
                      alt={fromProfile?.display_name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: '#111',
                      color: '#fff',
                      fontFamily: PIXEL,
                      fontSize: '14px',
                      textTransform: 'uppercase',
                    }}>
                      {initial}
                    </div>
                  )}
                </div>

                {/* Name & bio */}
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
                    {fromProfile?.display_name || 'Someone'}
                  </p>
                  {fromProfile?.bio && (
                    <p style={{
                      fontFamily: 'sans-serif',
                      fontSize: '11px',
                      color: 'rgba(255,255,255,0.4)',
                      fontStyle: 'italic',
                      margin: '4px 0 0',
                      lineHeight: 1.4,
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                    }}>
                      "{fromProfile.bio}"
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Interest tags */}
            {fromProfile?.interests?.length > 0 && (
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                marginBottom: '12px',
              }}>
                {fromProfile.interests.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    style={{
                      fontFamily: PIXEL,
                      fontSize: '6px',
                      color: '#111',
                      background: '#FFD700',
                      borderRadius: '4px',
                      padding: '3px 8px',
                      lineHeight: 1,
                      whiteSpace: 'nowrap',
                      fontWeight: 700,
                      boxShadow: '0 2px 6px rgba(255,215,0,0.25)',
                      letterSpacing: '0.02em',
                    }}
                  >
                    ★ {tag}
                  </span>
                ))}
              </div>
            )}

            {/* CTA text */}
            <p style={{
              fontFamily: PIXEL,
              fontSize: '7px',
              color: 'rgba(255,255,255,0.75)',
              textAlign: 'center',
              margin: '0 0 14px',
              lineHeight: 1.6,
              letterSpacing: '0.03em',
            }}>
              💛 Wants to spend time with you
            </p>

            {/* Buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={(e) => { blockEvent(e); onDecline?.(); }}
                onMouseDown={blockEvent}
                onPointerDown={blockEvent}
                className="invite-btn-decline"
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
                className="invite-btn-accept"
                style={{
                  fontFamily: PIXEL,
                  fontSize: '8px',
                  textTransform: 'uppercase',
                  padding: '10px 0',
                  background: 'linear-gradient(135deg, #FF2D78, #FF6B9D)',
                  color: '#fff',
                  border: '2px solid #000',
                  borderRadius: '2px',
                  cursor: 'pointer',
                  fontWeight: 700,
                  transition: 'all 0.15s ease',
                  letterSpacing: '0.05em',
                  boxShadow: '0 0 15px rgba(255,45,120,0.35), 0 3px 0 #000',
                  textShadow: '0 1px 2px rgba(0,0,0,0.3)',
                  animation: 'inviteAcceptPulse 2s ease-in-out infinite',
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
                  textDecoration: 'none',
                  opacity: 0.9,
                }}
              >
                Block this user
              </button>
            </div>
          </div>
        </div>

        {/* Scoped styles */}
        <style>{`
          @keyframes inviteHeaderGlow {
            from { text-shadow: 0 0 6px rgba(255,215,0,0.3); }
            to   { text-shadow: 0 0 16px rgba(255,215,0,0.7), 0 0 30px rgba(255,215,0,0.2); }
          }
          @keyframes inviteTimerPulse {
            0%, 100% { transform: scale(1); opacity: 1; }
            50%      { transform: scale(1.15); opacity: 0.8; }
          }
          @keyframes inviteAcceptPulse {
            0%, 100% { box-shadow: 0 0 15px rgba(255,45,120,0.35), 0 3px 0 #000; }
            50%      { box-shadow: 0 0 25px rgba(255,45,120,0.55), 0 0 40px rgba(255,45,120,0.15), 0 3px 0 #000; }
          }
          .invite-btn-decline:hover {
            background: #3a3a3a !important;
            color: rgba(255,255,255,0.8) !important;
            border-color: #555 !important;
          }
          .invite-btn-decline:active {
            transform: translateY(2px);
            box-shadow: none !important;
          }
          .invite-btn-accept:hover {
            background: linear-gradient(135deg, #ff4d90, #ff85b3) !important;
            box-shadow: 0 0 25px rgba(255,45,120,0.5), 0 3px 0 #000 !important;
          }
          .invite-btn-accept:active {
            transform: translateY(2px);
            box-shadow: 0 0 10px rgba(255,45,120,0.3) !important;
          }
        `}</style>
      </motion.div>
    </AnimatePresence>
  );
}
