import React, { useEffect, useRef, useState } from 'react';
import useWebRTC, { GARDEN_EVENTS } from '../hooks/useWebRTC';

function GardenVideoCall({
  socket,
  roomId,
  onClose,
  onStreamReady,
  onMicStateChange,
  onCamStateChange,
  micOn: globalMicOn = true,
  camOn: globalCamOn = true,
  onControlsReady,
  myName = 'You',
  partnerName = 'Partner',
}) {
  const [partnerFocusMode, setPartnerFocusMode] = useState(false);
  const [callStartTime, setCallStartTime] = useState(null);
  const [callDuration, setCallDuration] = useState('00:00');
  const [showKeyboardHints, setShowKeyboardHints] = useState(false);
  const previousGlobalMicRef = useRef(globalMicOn);
  const previousGlobalCamRef = useRef(globalCamOn);
  const {
    localVideoRef,
    remoteVideoRef,
    connected,
    micOn,
    camOn,
    remoteMicOn,
    remoteCamOn,
    error,
    toggleMic,
    toggleCam,
    setMicEnabled,
    setCamEnabled,
    hangup,
  } = useWebRTC({
    socket,
    roomId,
    events: GARDEN_EVENTS,
    initialMicOn: true,
    initialCamOn: globalCamOn,
    onStreamReady,
    onMicStateChange,
    onCamStateChange,
  });

  const didMountRef = useRef(false);

  useEffect(() => {
    if (!connected) {
      setCallStartTime(null);
      setCallDuration('00:00');
      return;
    }
    if (callStartTime === null) {
      setCallStartTime(Date.now());
    }
  }, [connected, callStartTime]);

  useEffect(() => {
    if (!callStartTime) return;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
      const mins = Math.floor(elapsed / 60);
      const secs = elapsed % 60;
      setCallDuration(
        `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
      );
    }, 250);
    return () => clearInterval(timer);
  }, [callStartTime]);

  useEffect(() => {
    if (!didMountRef.current) return;
    if (previousGlobalMicRef.current === globalMicOn) return;
    previousGlobalMicRef.current = globalMicOn;
    setMicEnabled(globalMicOn);
  }, [globalMicOn, setMicEnabled]);

  useEffect(() => {
    if (!didMountRef.current) return;
    if (previousGlobalCamRef.current === globalCamOn) return;
    previousGlobalCamRef.current = globalCamOn;
    setCamEnabled(globalCamOn);
  }, [globalCamOn, setCamEnabled]);

  useEffect(() => {
    previousGlobalMicRef.current = globalMicOn;
    previousGlobalCamRef.current = globalCamOn;
    didMountRef.current = true;
  }, [globalCamOn, globalMicOn]);

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e) {
      // Only handle shortcuts when not typing in an input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      
      if (e.code === 'KeyM' && e.ctrlKey) {
        e.preventDefault();
        toggleMic();
      } else if (e.code === 'KeyC' && e.ctrlKey) {
        e.preventDefault();
        toggleCam();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.code === 'Slash' && e.shiftKey) {
        // Ctrl+? to show hints
        e.preventDefault();
        setShowKeyboardHints(!showKeyboardHints);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleMic, toggleCam]);

  useEffect(() => {
    onControlsReady?.({ toggleMic, toggleCam, setMicEnabled, setCamEnabled });
    return () => onControlsReady?.(null);
  }, [onControlsReady, setCamEnabled, setMicEnabled, toggleCam, toggleMic]);

  function handleClose() {
    hangup();
    onClose?.();
  }

  return (
    <>
      <style>
        {`@keyframes gardenCallPanelIn {
            0% { opacity: 0; transform: translateY(20px) scale(0.985); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          @keyframes gardenOrbDrift {
            0%, 100% { transform: translateY(0) scale(1); }
            50% { transform: translateY(-18px) scale(1.06); }
          }
          @keyframes gardenRingPulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.16); }
            50% { box-shadow: 0 0 0 9px rgba(34, 197, 94, 0.02); }
          }
          @keyframes gardenTimerDot {
            0%, 100% { opacity: 0.8; transform: scale(1); }
            50% { opacity: 1; transform: scale(1.2); }
          }
          @keyframes gardenControlSlideIn {
            0% { opacity: 0; transform: translateY(12px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          @keyframes gardenHeaderGlow {
            0%, 100% { text-shadow: 0 0 18px rgba(34, 197, 94, 0.14); }
            50% { text-shadow: 0 0 28px rgba(34, 197, 94, 0.24); }
          }
          @keyframes keyboardHintFade {
            0% { opacity: 0; transform: translateX(-50%) translateY(4px); }
            100% { opacity: 1; transform: translateX(-50%) translateY(0); }
          }
          @keyframes videoPulseGlow {
            0%, 100% { box-shadow: 0 10px 26px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255, 255, 255, 0.06); }
            50% { box-shadow: 0 10px 40px rgba(34, 197, 94, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.12); }
          }
          @keyframes shimmer {
            0% { background-position: -1000px 0; }
            100% { background-position: 1000px 0; }
          }
          @keyframes fadeInScale {
            0% { opacity: 0; transform: scale(0.92); }
            100% { opacity: 1; transform: scale(1); }
          }
          @keyframes cardFloat {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-2px); }
          }
          @keyframes buttonBounce {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(0.98); }
          }
          kbd {
            background: linear-gradient(135deg, rgba(34, 197, 94, 0.2), rgba(34, 197, 94, 0.1));
            border: 1px solid rgba(34, 197, 94, 0.4);
            border-radius: 4px;
            padding: 2px 6px;
            font-family: monospace;
            font-size: 10px;
            color: #86efac;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
          }
          @media (max-width: 768px) {
            @keyframes gardenCallPanelIn {
              0% { opacity: 0; transform: translateY(10px) scale(0.95); }
              100% { opacity: 1; transform: translateY(0) scale(1); }
            }
          }`}
      </style>
      <div style={styles.overlay}>
        <div style={styles.ambientOrbLeft} />
        <div style={styles.ambientOrbRight} />
        <div style={styles.grainLayer} />
        <div style={{...styles.panel, ...(partnerFocusMode ? styles.panelFullscreen : {})}} role="dialog" aria-label="Video call" aria-modal="true">
        <div style={{...styles.header, ...(partnerFocusMode ? {display: 'none'} : {})}}>
          <div style={styles.headerContent}>
            <div style={styles.eyebrow}>🌿 Garden area</div>
            <h2 style={styles.title}>Video call</h2>
            <p style={styles.subtitle}>Dedicated channel for private video moments</p>
          </div>
          <div style={styles.headerRight}>
            <div style={styles.headerRightTop}>
              <StatusChip
                active={connected}
                label={connected ? '● Connected' : '⏳ Waiting for partner to connect...'}
              />
              <button 
                onClick={handleClose} 
                style={styles.closeButton}
                aria-label="Close video call (ESC)"
                title="Close video call (ESC)"
              >
                ✕
              </button>
            </div>
            {connected && (
              <div style={styles.callTimer}>
                <span style={styles.timerDot} />
                <span style={{fontSize: 12, fontWeight: 600, letterSpacing: 0.3}}>Duration</span>
                <span style={{fontWeight: 700, letterSpacing: 0.5}}>{callDuration}</span>
              </div>
            )}
          </div>
        </div>

        {error && <div style={{...styles.errorBanner, ...(partnerFocusMode ? {display: 'none'} : {})}} role="alert">{error}</div>}

        {showKeyboardHints && !partnerFocusMode && (
          <div style={styles.keyboardHints}>
            <div style={styles.hintsTitle}>Keyboard Shortcuts</div>
            <div style={styles.hintsList}>
              <div style={styles.hint}><kbd>Ctrl + M</kbd> Toggle Microphone</div>
              <div style={styles.hint}><kbd>Ctrl + C</kbd> Toggle Camera</div>
              <div style={styles.hint}><kbd>ESC</kbd> Close Call</div>
              <div style={styles.hint}><kbd>Ctrl + ?</kbd> Toggle Help</div>
            </div>
          </div>
        )}

        {partnerFocusMode ? (
          <div style={{...styles.stage, ...styles.stageFullscreen}}>
            <div style={styles.stageGlow} />
            <button
              onClick={() => setPartnerFocusMode(false)}
              style={styles.fullscreenCloseButton}
              aria-label="Exit fullscreen"
              title="Exit fullscreen (ESC)"
            >
              ✕
            </button>
            <VideoCard
              videoRef={remoteVideoRef}
              label={partnerName}
              waiting={!connected}
              cameraOn={remoteCamOn}
              muted={!remoteMicOn}
              waitingText={`Waiting for ${partnerName} to join...`}
              accent='rgba(74, 222, 128, 0.35)'
              cardStyle={styles.heroCard}
              onExpand={() => setPartnerFocusMode(false)}
              ariaLabel={`${partnerName}'s video feed`}
            />
            <div style={styles.localPreviewWrap}>
              <VideoCard
                videoRef={localVideoRef}
                label={`${myName} (you)`}
                cameraOn={camOn}
                muted={!micOn}
                waiting={false}
                waitingText='Start your camera to preview yourself here.'
                accent='rgba(56, 189, 248, 0.45)'
                mutedVideo
                cardStyle={styles.localPreviewCard}
                compact
                onExpand={() => setPartnerFocusMode(false)}
                ariaLabel="Your video feed"
              />
            </div>
            <div style={styles.focusPill} aria-live="polite">
              {partnerName}'s view
            </div>
          </div>
        ) : (
          <div style={styles.videoGrid}>
            <div style={styles.videoGridItem}>
              <VideoCard
                videoRef={remoteVideoRef}
                label={partnerName}
                waiting={!connected}
                cameraOn={remoteCamOn}
                muted={!remoteMicOn}
                waitingText={`Waiting for ${partnerName} to join...`}
                accent='rgba(74, 222, 128, 0.35)'
                onExpand={() => setPartnerFocusMode(true)}
                ariaLabel={`${partnerName}'s video feed`}
              />
            </div>
            <div style={styles.videoGridItem}>
              <VideoCard
                videoRef={localVideoRef}
                label={`${myName} (you)`}
                cameraOn={camOn}
                muted={!micOn}
                waiting={false}
                waitingText='Start your camera to preview yourself here.'
                accent='rgba(56, 189, 248, 0.35)'
                mutedVideo
                ariaLabel="Your video feed"
              />
            </div>
          </div>
        )}

        <div style={{...styles.controlsDivider, ...(partnerFocusMode ? {display: 'none'} : {})}} />
        <div style={{...styles.controlsContainer, ...(partnerFocusMode ? {position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)', background: 'rgba(5, 18, 29, 0.92)', backdropFilter: 'blur(16px)', padding: '12px 20px', borderRadius: 999, zIndex: 10, maxHeight: 'none', paddingBottom: 12, display: 'flex'} : {})}}>
          <div style={styles.controlsCenter}>
            <ActionButton 
              active={micOn} 
              onClick={toggleMic} 
              title={micOn ? 'Mute (Ctrl+M)' : 'Unmute (Ctrl+M)'} 
              size='large'
              aria-label={micOn ? 'Mute microphone (Ctrl+M)' : 'Unmute microphone (Ctrl+M)'}
              keyboardHint="Ctrl+M"
            >
              {micOn ? '🎤' : '🔇'}
            </ActionButton>
            <ActionButton 
              active={camOn} 
              onClick={toggleCam} 
              title={camOn ? 'Turn Off Camera (Ctrl+C)' : 'Turn On Camera (Ctrl+C)'} 
              size='large'
              aria-label={camOn ? 'Turn off camera (Ctrl+C)' : 'Turn on camera (Ctrl+C)'}
              keyboardHint="Ctrl+C"
            >
              {camOn ? '📹' : '🚫'}
            </ActionButton>
            <ActionButton 
              danger 
              onClick={handleClose} 
              title='End Call (ESC)' 
              size='large'
              aria-label="End call (ESC)"
              keyboardHint="ESC"
            >
              ☎️
            </ActionButton>
            <button
              onClick={() => setShowKeyboardHints(!showKeyboardHints)}
              style={styles.helpButton}
              title="Show keyboard shortcuts (Ctrl+?)"
              aria-label="Show keyboard shortcuts"
            >
              ?
            </button>
          </div>
        </div>
        </div>
      </div>
    </>
  );
}

function VideoCard({
  videoRef,
  label,
  waiting,
  cameraOn,
  muted,
  waitingText,
  accent,
  mutedVideo = false,
  cardStyle,
  compact = false,
  onExpand,
  ariaLabel,
}) {
  const [isHovered, setIsHovered] = useState(false);
  const initial = (label || '?').trim()[0]?.toUpperCase() || '?';

  return (
    <div
      style={{
        ...styles.videoCard,
        ...cardStyle,
        borderColor: accent,
        transform: isHovered && onExpand ? 'scale(1.02)' : 'scale(1)',
        boxShadow: isHovered && onExpand
          ? `0 20px 40px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 0 28px ${accent}`
          : '0 10px 26px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      role="region"
      aria-label={ariaLabel || label}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={mutedVideo}
        style={{
          ...styles.video,
          objectFit: compact ? 'cover' : styles.video.objectFit,
        }}
      />

      {(waiting || !cameraOn) && (
        <div style={{
          ...styles.placeholder,
          padding: compact ? 16 : styles.placeholder.padding,
          gap: compact ? 8 : styles.placeholder.gap,
        }}>
          <div style={{
            ...styles.avatar,
            width: compact ? 48 : styles.avatar.width,
            height: compact ? 48 : styles.avatar.height,
            fontSize: compact ? 20 : styles.avatar.fontSize,
          }}>{initial}</div>
          <div style={styles.placeholderTitle}>
            {waiting ? 'Waiting for video' : 'Camera is off'}
          </div>
          <div style={{
            ...styles.placeholderText,
            fontSize: compact ? 11 : styles.placeholderText.fontSize,
            maxWidth: compact ? 160 : styles.placeholderText.maxWidth,
          }}>{waitingText}</div>
        </div>
      )}

      <div style={{
        ...styles.nameTag,
        left: compact ? 10 : styles.nameTag.left,
        bottom: compact ? 10 : styles.nameTag.bottom,
        padding: compact ? '5px 8px' : styles.nameTag.padding,
        fontSize: compact ? 11 : styles.nameTag.fontSize,
      }}>{label}</div>
      {onExpand && (
        <button
          type='button'
          onClick={onExpand}
          title='Toggle fullscreen view'
          aria-label='Toggle fullscreen view'
          style={{
            ...styles.expandButton,
            right: compact ? 10 : styles.expandButton.right,
            bottom: compact ? 10 : styles.expandButton.bottom,
            opacity: isHovered ? 1 : 0.6,
            transform: isHovered ? 'scale(1.12)' : 'scale(1)',
            borderColor: isHovered ? accent : 'rgba(148, 163, 184, 0.16)',
            background: isHovered
              ? `linear-gradient(180deg, rgba(34, 197, 94, 0.24), rgba(34, 197, 94, 0.12))`
              : 'linear-gradient(180deg, rgba(15, 23, 42, 0.88), rgba(2, 6, 23, 0.84))',
          }}
        >
          <span style={styles.expandCornerTopLeft} />
          <span style={styles.expandCornerTopRight} />
          <span style={styles.expandCornerBottomLeft} />
          <span style={styles.expandCornerBottomRight} />
        </button>
      )}
      {muted && <div style={styles.mutedBadge}>Muted</div>}
    </div>
  );
}

function StatusChip({ active, label }) {
  return (
    <div
      style={{
        ...styles.statusChip,
        borderColor: active ? 'rgba(74, 222, 128, 0.4)' : 'rgba(148, 163, 184, 0.18)',
        color: active ? '#dcfce7' : '#cbd5e1',
      }}
    >
      <span
        style={{
          ...styles.statusDot,
          background: active ? '#4ade80' : '#f59e0b',
          boxShadow: `0 0 10px ${active ? 'rgba(74, 222, 128, 0.75)' : 'rgba(245, 158, 11, 0.7)'}`,
        }}
      />
      {label}
    </div>
  );
}

function ActionButton({ children, onClick, active = true, danger = false, title, size = 'normal', ariaLabel, keyboardHint }) {
  const [isHovered, setIsHovered] = useState(false);
  const isLarge = size === 'large';
  return (
    <div style={styles.actionButtonWrapper}>
      <button
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title={title}
        aria-label={ariaLabel || title}
        style={{
          ...styles.actionButton,
          ...(isLarge && styles.actionButtonLarge),
          background: danger
            ? isHovered ? 'rgba(239, 68, 68, 0.4)' : 'rgba(239, 68, 68, 0.25)'
            : active
              ? isHovered ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.1)'
              : 'rgba(255, 255, 255, 0.04)',
          color: danger ? '#fecaca' : active ? '#f8fafc' : '#a8b8c8',
          transform: isHovered ? 'scale(1.1)' : 'scale(1)',
          boxShadow: isHovered
            ? danger
              ? '0 12px 32px rgba(239, 68, 68, 0.28)'
              : '0 12px 32px rgba(0, 0, 0, 0.28)'
            : danger
              ? '0 8px 20px rgba(239, 68, 68, 0.12)'
              : '0 8px 20px rgba(0,0,0,0.12)',
        }}
      >
        {children}
      </button>
      {keyboardHint && isHovered && (
        <div style={styles.keyboardHint}>{keyboardHint}</div>
      )}
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed',
    top: 48,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 600,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 'clamp(14px, 3vw, 28px)',
    background:
      'radial-gradient(circle at 12% 8%, rgba(16, 185, 129, 0.22), rgba(3, 7, 18, 0.95) 52%), radial-gradient(circle at 88% 14%, rgba(34, 197, 94, 0.22), rgba(3, 7, 18, 0.2) 35%)',
    backdropFilter: 'blur(10px)',
    animation: 'fadeInScale 400ms ease-out',
  },
  ambientOrbLeft: {
    position: 'absolute',
    width: 'min(34vw, 420px)',
    aspectRatio: '1 / 1',
    borderRadius: '50%',
    top: '6%',
    left: '-8%',
    pointerEvents: 'none',
    filter: 'blur(8px)',
    background: 'radial-gradient(circle at center, rgba(34, 197, 94, 0.36), rgba(34, 197, 94, 0.04) 68%, rgba(34, 197, 94, 0) 78%)',
    animation: 'gardenOrbDrift 8.8s ease-in-out infinite',
  },
  ambientOrbRight: {
    position: 'absolute',
    width: 'min(30vw, 360px)',
    aspectRatio: '1 / 1',
    borderRadius: '50%',
    bottom: '4%',
    right: '-7%',
    pointerEvents: 'none',
    filter: 'blur(8px)',
    background: 'radial-gradient(circle at center, rgba(56, 189, 248, 0.28), rgba(56, 189, 248, 0.02) 72%, rgba(56, 189, 248, 0) 82%)',
    animation: 'gardenOrbDrift 9.6s ease-in-out infinite reverse',
  },
  grainLayer: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    opacity: 0.16,
    backgroundImage:
      'radial-gradient(rgba(255,255,255,0.2) 0.8px, transparent 0.8px)',
    backgroundSize: '3px 3px',
  },
  panel: {
    position: 'relative',
    width: 'min(600px, 100%)',
    maxHeight: 'calc(100vh - 100px)',
    overflow: 'hidden',
    borderRadius: 24,
    border: '1px solid rgba(148, 163, 184, 0.2)',
    background: 'linear-gradient(170deg, rgba(8, 20, 26, 0.97), rgba(4, 13, 22, 0.99) 56%, rgba(2, 10, 18, 0.99))',
    boxShadow: '0 32px 108px rgba(0, 0, 0, 0.64), 0 0 0 1px rgba(255,255,ffffff,0.04) inset, 0 0 1px rgba(34, 197, 94, 0.1)',
    padding: '14px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    animation: 'gardenCallPanelIn 320ms cubic-bezier(0.22, 1, 0.36, 1)',
    transition: 'box-shadow 300ms ease-out',
    '@media (max-width: 768px)': {
      padding: '12px 14px',
      gap: 8,
    },
  },
  panelFullscreen: {
    position: 'fixed',
    inset: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100vw',
    height: '100vh',
    maxHeight: 'none',
    overflow: 'visible',
    borderRadius: 0,
    padding: 0,
    zIndex: 999,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    paddingBottom: 6,
    minHeight: 'auto',
  },
  headerContent: {
    flex: 1,
  },
  headerRight: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 10,
  },
  headerRightTop: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  callTimer: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    borderRadius: 999,
    padding: '10px 16px',
    background: 'linear-gradient(180deg, rgba(22, 101, 52, 0.5), rgba(5, 46, 22, 0.6))',
    border: '1px solid rgba(34, 197, 94, 0.45)',
    color: '#bbf7d0',
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: 0.4,
    fontFamily: 'monospace',
    boxShadow: '0 10px 28px rgba(34, 197, 94, 0.18), inset 0 1px 0 rgba(255,255,255,0.1)',
    backdropFilter: 'blur(14px)',
    whiteSpace: 'nowrap',
    transition: 'all 300ms ease',
    animation: 'fadeInScale 400ms ease-out',
  },
  timerDot: {
    display: 'inline-block',
    width: 6,
    height: 6,
    borderRadius: '50%',
    background: '#22c55e',
    boxShadow: '0 0 8px rgba(34, 197, 94, 0.8)',
    animation: 'gardenTimerDot 1.4s ease-in-out infinite',
  },
  eyebrow: {
    color: '#86efac',
    fontSize: 9,
    fontWeight: 800,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 4,
    opacity: 0.96,
    display: 'flex',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    margin: 0,
    color: '#f0fdf4',
    fontSize: 'clamp(16px, 2.4vw, 22px)',
    lineHeight: 1.1,
    fontWeight: 800,
    animation: 'gardenHeaderGlow 4s ease-in-out infinite',
  },
  subtitle: {
    margin: '2px 0 0',
    color: '#d1fae5',
    fontSize: 'clamp(10px, 1vw, 11px)',
    maxWidth: 400,
    lineHeight: 1.3,
    opacity: 0.72,
    fontWeight: 400,
  },
  closeButton: {
    border: '1px solid rgba(248, 113, 113, 0.4)',
    background: 'linear-gradient(180deg, rgba(127, 29, 29, 0.35), rgba(69, 10, 10, 0.45))',
    color: '#fda4af',
    borderRadius: 999,
    padding: '6px 10px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: 16,
    width: 36,
    height: 36,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 16px rgba(127, 29, 29, 0.24), inset 0 1px 0 rgba(255,255,255,0.1)',
    transition: 'all 200ms cubic-bezier(0.25, 0.46, 0.45, 0.94)',
    outline: 'none',
    '&:hover': {
      background: 'linear-gradient(180deg, rgba(159, 18, 57, 0.5), rgba(127, 29, 29, 0.6))',
      boxShadow: '0 12px 24px rgba(239, 68, 68, 0.3), inset 0 1px 0 rgba(255,255,255,0.12)',
    },
    '&:focus': {
      outline: '2px solid rgba(248, 113, 113, 0.6)',
      outlineOffset: '2px',
    },
  },
  fullscreenCloseButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
    border: '1px solid rgba(248, 113, 113, 0.6)',
    background: 'rgba(0, 0, 0, 0.7)',
    color: '#fda4af',
    borderRadius: 999,
    padding: '8px 12px',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 20,
    width: 44,
    height: 44,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6)',
    transition: 'all 200ms ease',
    outline: 'none',
  },
  errorBanner: {
    borderRadius: 16,
    padding: '12px 14px',
    background: 'rgba(127, 29, 29, 0.34)',
    border: '1px solid rgba(248, 113, 113, 0.35)',
    color: '#fecaca',
    fontSize: 14,
  },
  statusChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    padding: '6px 11px',
    border: '1px solid transparent',
    background: 'linear-gradient(180deg, rgba(10, 25, 34, 0.88), rgba(6, 18, 30, 0.94))',
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: 0.2,
    animation: 'gardenRingPulse 2.3s ease-in-out infinite',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255,255,255,0.08)',
    backdropFilter: 'blur(8px)',
    transition: 'all 300ms ease',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    flexShrink: 0,
  },
  videoGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 8,
    maxWidth: '100%',
    flex: 1,
    minHeight: 0,
  },
  videoGridItem: {
    aspectRatio: '1 / 1',
    minHeight: 180,
    maxHeight: 260,
  },
  stage: {
    position: 'relative',
    flex: 1,
    minHeight: 0,
    borderRadius: 20,
    overflow: 'hidden',
    border: '1px solid rgba(74, 222, 128, 0.18)',
    background:
      'radial-gradient(circle at top, rgba(22, 101, 52, 0.34), rgba(2, 6, 23, 0.96) 65%)',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.06)',
    width: '100%',
    height: '100%',
  },
  stageFullscreen: {
    position: 'absolute',
    inset: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    borderRadius: 0,
    border: 'none',
    boxShadow: 'none',
    background: '#020617',
    overflow: 'visible',
    flex: 'unset',
  },
  stageGlow: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    background:
      'linear-gradient(180deg, rgba(15, 23, 42, 0.12) 0%, rgba(15, 23, 42, 0) 18%, rgba(2, 6, 23, 0.08) 100%)',
    zIndex: 1,
  },
  localPreviewWrap: {
    position: 'absolute',
    right: 22,
    bottom: 22,
    width: 'min(22vw, 234px)',
    minWidth: 150,
    maxWidth: '34%',
    zIndex: 3,
  },
  videoCard: {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    borderRadius: 22,
    border: '1px solid',
    background: '#020617',
    boxShadow: '0 10px 26px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
    transition: 'transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 180ms ease, border-color 180ms ease, filter 180ms ease',
    animation: 'fadeInScale 400ms ease-out',
  },
  heroCard: {
    position: 'absolute',
    inset: 0,
    borderRadius: 0,
    border: 'none',
  },
  localPreviewCard: {
    aspectRatio: '1 / 1',
    minHeight: 150,
    borderRadius: 26,
    borderWidth: 1.5,
    background:
      'linear-gradient(180deg, rgba(15, 23, 42, 0.96), rgba(2, 6, 23, 0.98))',
    boxShadow:
      '0 22px 48px rgba(0, 0, 0, 0.48), 0 0 0 1px rgba(255,255,255,0.06), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
    animation: 'cardFloat 3s ease-in-out infinite, fadeInScale 400ms ease-out',
  },
  focusPill: {
    position: 'absolute',
    top: 18,
    left: 18,
    zIndex: 3,
    borderRadius: 999,
    padding: '9px 14px',
    background: 'rgba(5, 18, 29, 0.7)',
    border: '1px solid rgba(74, 222, 128, 0.28)',
    color: '#ecfdf5',
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 0.2,
    backdropFilter: 'blur(14px)',
    boxShadow: '0 10px 30px rgba(0,0,0,0.22)',
  },
  video: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
    background: '#020617',
  },
  placeholder: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
    textAlign: 'center',
    background:
      'radial-gradient(circle at top, rgba(30, 41, 59, 0.78), rgba(2, 6, 23, 0.95) 75%)',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(145deg, #22c55e, #2dd4bf)',
    color: '#f8fafc',
    fontSize: 28,
    fontWeight: 800,
  },
  placeholderTitle: {
    color: '#f8fafc',
    fontWeight: 700,
    fontSize: 16,
  },
  placeholderText: {
    color: '#cbd5e1',
    fontSize: 13,
    lineHeight: 1.5,
    maxWidth: 260,
  },
  nameTag: {
    position: 'absolute',
    left: 14,
    bottom: 14,
    borderRadius: 999,
    padding: '6px 10px',
    background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.86), rgba(2, 6, 23, 0.9))',
    border: '1px solid rgba(74, 222, 128, 0.2)',
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: 700,
    backdropFilter: 'blur(12px)',
    boxShadow: '0 10px 24px rgba(0,0,0,0.18)',
  },
  mutedBadge: {
    position: 'absolute',
    top: 14,
    left: 14,
    borderRadius: 999,
    padding: '6px 10px',
    background: 'linear-gradient(135deg, rgba(248, 113, 113, 0.98), rgba(239, 68, 68, 0.92))',
    color: '#fff',
    fontSize: 11,
    fontWeight: 700,
    boxShadow: '0 10px 22px rgba(239, 68, 68, 0.28)',
  },
  expandButton: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 40,
    height: 40,
    borderRadius: 14,
    border: '1px solid rgba(148, 163, 184, 0.16)',
    background:
      'linear-gradient(180deg, rgba(15, 23, 42, 0.88), rgba(2, 6, 23, 0.84))',
    color: '#f8fafc',
    cursor: 'pointer',
    backdropFilter: 'blur(14px)',
    boxShadow:
      '0 14px 28px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.08)',
    padding: 0,
    transition: 'transform 160ms ease, border-color 160ms ease, background 160ms ease',
  },
  expandCornerTopLeft: {
    position: 'absolute',
    top: 10,
    left: 10,
    width: 8,
    height: 8,
    borderLeft: '2px solid #f8fafc',
    borderTop: '2px solid #f8fafc',
    borderTopLeftRadius: 2,
  },
  expandCornerTopRight: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRight: '2px solid #f8fafc',
    borderTop: '2px solid #f8fafc',
    borderTopRightRadius: 2,
  },
  expandCornerBottomLeft: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    width: 8,
    height: 8,
    borderLeft: '2px solid #f8fafc',
    borderBottom: '2px solid #f8fafc',
    borderBottomLeftRadius: 2,
  },
  expandCornerBottomRight: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRight: '2px solid #f8fafc',
    borderBottom: '2px solid #f8fafc',
    borderBottomRightRadius: 2,
  },
  controlsDivider: {
    height: '1px',
    background: 'linear-gradient(90deg, transparent, rgba(34, 197, 94, 0.14), transparent)',
    margin: '8px 0',
    flexShrink: 0,
  },
  controls: {
    display: 'flex',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    animation: 'gardenControlSlideIn 400ms ease 300ms backwards',
    paddingTop: 1,
    flexShrink: 0,
  },
  controlsContainer: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
    zIndex: 10,
  },
  controlsFullscreenBar: {
    position: 'fixed',
    bottom: 28,
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(5, 18, 29, 0.92)',
    backdropFilter: 'blur(16px)',
    padding: '12px 20px',
    borderRadius: 999,
    border: '1px solid rgba(34, 197, 94, 0.22)',
    zIndex: 100,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlsCenter: {
    display: 'flex',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
    animation: 'gardenControlSlideIn 400ms ease 300ms backwards',
  },
  actionButton: {
    borderRadius: 8,
    border: 'none',
    padding: '8px 12px',
    fontSize: 18,
    fontWeight: 600,
    cursor: 'pointer',
    backdropFilter: 'blur(8px)',
    transition: 'all 120ms ease',
    whiteSpace: 'nowrap',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
    letterSpacing: 0,
    minWidth: 44,
    height: 44,
  },
  actionButtonLarge: {
    padding: '14px 18px',
    fontSize: 28,
    minWidth: 64,
    height: 64,
    borderRadius: 12,
    boxShadow: '0 12px 32px rgba(0,0,0,0.2)',
  },
  actionButtonWrapper: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyboardHint: {
    position: 'absolute',
    bottom: 'calc(100% + 8px)',
    left: '50%',
    transform: 'translateX(-50%)',
    borderRadius: 6,
    padding: '4px 8px',
    background: 'rgba(15, 23, 42, 0.95)',
    border: '1px solid rgba(34, 197, 94, 0.3)',
    color: '#86efac',
    fontSize: 10,
    fontWeight: 600,
    fontFamily: 'monospace',
    whiteSpace: 'nowrap',
    zIndex: 10,
    animation: 'keyboardHintFade 200ms ease',
    boxShadow: '0 8px 20px rgba(0,0,0,0.3)',
    backdropFilter: 'blur(8px)',
  },
  keyboardHints: {
    borderRadius: 16,
    padding: '12px 16px',
    background: 'linear-gradient(180deg, rgba(22, 101, 52, 0.25), rgba(5, 46, 22, 0.35))',
    border: '1px solid rgba(34, 197, 94, 0.3)',
    color: '#bbf7d0',
    fontSize: 12,
    animation: 'gardenControlSlideIn 200ms ease',
  },
  hintsTitle: {
    fontWeight: 700,
    marginBottom: 8,
    fontSize: 13,
    color: '#86efac',
  },
  hintsList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 8,
  },
  hint: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 11,
  },
  helpButton: {
    borderRadius: 8,
    border: '1px solid rgba(34, 197, 94, 0.3)',
    background: 'linear-gradient(180deg, rgba(22, 101, 52, 0.3), rgba(5, 46, 22, 0.4))',
    color: '#86efac',
    padding: '8px 12px',
    fontSize: 16,
    fontWeight: 600,
    cursor: 'pointer',
    backdropFilter: 'blur(8px)',
    transition: 'all 120ms ease',
    width: 44,
    height: 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
  },
};

export default React.memo(GardenVideoCall);
