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
        className="dm-request-popup fixed top-6 left-0 right-0 z-[9999] mx-auto w-full max-w-sm"
        style={{ pointerEvents: 'all' }}
        onClick={blockEvent}
        onMouseDown={blockEvent}
        onPointerDown={blockEvent}
      >
        <div
          className="dm-request-card mx-4 overflow-hidden"
          style={{
            background: 'linear-gradient(180deg, #ffffff 0%, #fffdf4 48%, #fff4bf 100%)',
            boxShadow: '8px 8px 0 #000000, 0 18px 40px rgba(0,0,0,0.32)',
            position: 'relative',
            borderRadius: '24px',
          }}
        >
          {/* Timer progress bar */}
          <div style={{ height: '4px', background: '#ffffff' }}>
            <motion.div
              style={{
                height: '100%',
                background: isUrgent
                  ? 'linear-gradient(90deg, #FF2D78, #ff4d90)'
                  : 'linear-gradient(90deg, #FFD12B, #FFE88A)',
                boxShadow: isUrgent
                  ? '0 0 8px rgba(255,45,120,0.6)'
                  : '0 0 8px rgba(255,209,43,0.45)',
              }}
              initial={{ width: '100%' }}
              animate={{ width: `${(secondsLeft / TIMEOUT_SECONDS) * 100}%` }}
              transition={{ duration: 1, ease: 'linear' }}
            />
          </div>

          <div style={{ padding: '14px 16px 16px' }}>
            {/* Header row */}
            <div className="dm-request-header" style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '14px',
              position: 'relative',
            }}>
              <div style={{
                fontFamily: PIXEL,
                fontSize: '9px',
                color: '#111111',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                textShadow: 'none',
                textAlign: 'center',
              }}>
                ★ ROOM INVITE
              </div>
              <div style={{
                position: 'absolute',
                right: 0,
                fontFamily: PIXEL,
                fontSize: '10px',
                color: isUrgent ? '#FF2D78' : '#111111',
                fontWeight: 700,
                letterSpacing: '0.05em',
                textShadow: isUrgent ? '0 0 8px rgba(255,45,120,0.5)' : 'none',
                animation: isUrgent ? 'inviteTimerPulse 0.6s ease-in-out infinite' : 'none',
              }}>
                {secondsLeft}S
              </div>
            </div>

            {/* Avatar section — Centered */}
            <div style={{ display: 'flex', justifyContent: 'center', margin: '18px 0 10px' }}>
              <div style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                overflow: 'hidden',
                border: '3px solid #111111',
                boxShadow: '3px 3px 0 #000000',
                flexShrink: 0,
                background: 'linear-gradient(135deg, #FF2D78, #9b59b6)',
              }}>
                {photo ? (
                  <img
                    src={photo}
                    alt={fromProfile?.display_name || fromProfile?.name}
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
            </div>

            {/* Name & Bio */}
            <div style={{ textAlign: 'center', margin: '8px 0 14px' }}>
              <span style={{
                fontFamily: PIXEL,
                fontSize: '12px',
                color: '#111111',
                fontWeight: 700,
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                display: 'block',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}>
                {fromProfile?.display_name || fromProfile?.name || 'Someone'}
              </span>
              {fromProfile?.bio && (
                <span style={{
                  fontFamily: 'sans-serif',
                  fontSize: '11px',
                  color: '#4b5563',
                  fontStyle: 'italic',
                  marginTop: '4px',
                  display: 'block',
                  lineHeight: 1.4,
                }}>
                  "{fromProfile.bio}"
                </span>
              )}
            </div>

            {/* Interest tags */}
            {fromProfile?.interests?.length > 0 && (
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '6px',
                marginBottom: '14px',
              }}>
                {fromProfile.interests.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    style={{
                      fontFamily: PIXEL,
                      fontSize: '6px',
                      color: '#111111',
                      background: '#FFD12B',
                      border: '2px solid #111111',
                      boxShadow: '2px 2px 0 #000000',
                      borderRadius: '4px',
                      padding: '3px 8px',
                      lineHeight: 1,
                      whiteSpace: 'nowrap',
                      fontWeight: 700,
                      letterSpacing: '0.02em',
                    }}
                  >
                    ★ {tag}
                  </span>
                ))}
              </div>
            )}

            {/* CTA text */}
            <p className="invite-request-copy" style={{
              fontFamily: PIXEL,
              fontSize: '7px',
              color: '#4b5563',
              textAlign: 'center',
              margin: '0 0 18px',
              lineHeight: 1.6,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}>
              💛 Wants to spend time with you
            </p>

            {/* Buttons */}
            <div className="dm-request-actions" style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={(e) => { blockEvent(e); onDecline?.(); }}
                onMouseDown={blockEvent}
                onPointerDown={blockEvent}
                className="dm-btn-decline"
                style={{
                  fontFamily: PIXEL,
                  fontSize: '6.5px',
                  textTransform: 'uppercase',
                  padding: '4px 0',
                  background: '#ffffff',
                  color: '#111111',
                  border: '2px solid #111111',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  letterSpacing: '0.02em',
                  boxShadow: '3px 3px 0 #000000',
                  width: '90px',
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
                  fontSize: '6.5px',
                  textTransform: 'uppercase',
                  padding: '4px 0',
                  background: '#FFD12B',
                  color: '#111111',
                  border: '2px solid #000',
                  cursor: 'pointer',
                  fontWeight: 700,
                  transition: 'all 0.15s ease',
                  letterSpacing: '0.02em',
                  boxShadow: '3px 3px 0 #000000, 0 0 12px rgba(255,209,43,0.5)',
                  textShadow: '1px 1px 0 rgba(255,255,255,0.65)',
                  animation: 'dmAcceptPulse 2s ease-in-out infinite',
                  width: '90px',
                }}
              >
                ACCEPT
              </button>
            </div>

            <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={(e) => { blockEvent(e); onBlock?.(); }}
                onMouseDown={blockEvent}
                onPointerDown={blockEvent}
                className="dm-btn-block"
                style={{
                  fontFamily: PIXEL,
                  fontSize: '7px',
                  textTransform: 'uppercase',
                  padding: '6px 16px',
                  background: '#EF4444',
                  color: '#ffffff',
                  border: '2px solid #111111',
                  cursor: 'pointer',
                  fontWeight: 700,
                  transition: 'all 0.15s ease',
                  letterSpacing: '0.05em',
                  boxShadow: '3px 3px 0 #000000',
                }}
              >
                BLOCK
              </button>
            </div>
          </div>
        </div>

        {/* Scoped styles */}
        <style>{`
          @keyframes inviteTimerPulse {
            0%, 100% { transform: scale(1); opacity: 1; }
            50%      { transform: scale(1.15); opacity: 0.8; }
          }
          @keyframes dmAcceptPulse {
            0%, 100% { box-shadow: 3px 3px 0 #000000, 0 0 12px rgba(255,209,43,0.5); }
            50%       { box-shadow: 3px 3px 0 #000000, 0 0 20px rgba(255,209,43,0.75); }
          }
          .dm-btn-decline:hover {
            background: #fff7cf !important;
            color: #111111 !important;
          }
          .dm-btn-decline:active { transform: translateY(2px); box-shadow: none !important; }
          .dm-btn-accept:hover {
            background: #ffe070 !important;
            box-shadow: 3px 3px 0 #000000, 0 0 20px rgba(255,209,43,0.75) !important;
          }
          .dm-btn-accept:active { transform: translateY(2px); box-shadow: 0 0 8px rgba(255,209,43,0.25) !important; }
          .dm-btn-block:hover {
            background: #f87171 !important;
            box-shadow: 3px 3px 0 #000000, 0 0 12px rgba(239,68,68,0.4) !important;
          }
          .dm-btn-block:active { transform: translateY(2px); box-shadow: none !important; }
        `}</style>
      </motion.div>
    </AnimatePresence>
  );
}
