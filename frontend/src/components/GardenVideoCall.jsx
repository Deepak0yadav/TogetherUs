import React, { useEffect, useRef } from 'react';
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

  useEffect(() => {
    onControlsReady?.({ toggleMic, toggleCam, setMicEnabled, setCamEnabled });
    return () => onControlsReady?.(null);
  }, [onControlsReady, setCamEnabled, setMicEnabled, toggleCam, toggleMic]);

  function handleClose() {
    hangup();
    onClose?.();
  }

  return (
    <div style={styles.overlay}>
      <div style={styles.panel}>
        <div style={styles.header}>
          <div>
            <div style={styles.eyebrow}>Garden area</div>
            <h2 style={styles.title}>Video call</h2>
            <p style={styles.subtitle}>
              This version uses a dedicated call channel so it stays isolated from the other video features.
            </p>
          </div>
          <button onClick={handleClose} style={styles.closeButton}>
            Close
          </button>
        </div>

        {error && <div style={styles.errorBanner}>{error}</div>}

        <div style={styles.statusRow}>
          <StatusChip
            active={connected}
            label={connected ? 'Connected' : 'Waiting for partner'}
          />
          <StatusChip
            active={micOn}
            label={micOn ? 'Mic on' : 'Mic off'}
          />
          <StatusChip
            active={camOn}
            label={camOn ? 'Camera on' : 'Camera off'}
          />
        </div>

        <div style={styles.stage}>
          <VideoCard
            videoRef={remoteVideoRef}
            label={partnerName}
            waiting={!connected}
            cameraOn={remoteCamOn}
            muted={!remoteMicOn}
            waitingText={`Waiting for ${partnerName} to join...`}
            accent='rgba(74, 222, 128, 0.35)'
            cardStyle={styles.heroCard}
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
            />
          </div>
        </div>

        <div style={styles.controls}>
          <ActionButton active={micOn} onClick={toggleMic}>
            {micOn ? 'Mute mic' : 'Unmute mic'}
          </ActionButton>
          <ActionButton active={camOn} onClick={toggleCam}>
            {camOn ? 'Turn camera off' : 'Turn camera on'}
          </ActionButton>
          <ActionButton danger onClick={handleClose}>
            End call
          </ActionButton>
        </div>
      </div>
    </div>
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
}) {
  const initial = (label || '?').trim()[0]?.toUpperCase() || '?';

  return (
    <div style={{ ...styles.videoCard, ...cardStyle, borderColor: accent }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={mutedVideo}
        style={styles.video}
      />

      {(waiting || !cameraOn) && (
        <div style={styles.placeholder}>
          <div style={styles.avatar}>{initial}</div>
          <div style={styles.placeholderTitle}>
            {waiting ? 'Waiting for video' : 'Camera is off'}
          </div>
          <div style={styles.placeholderText}>{waitingText}</div>
        </div>
      )}

      <div style={styles.nameTag}>{label}</div>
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

function ActionButton({ children, onClick, active = true, danger = false }) {
  return (
    <button
      onClick={onClick}
      style={{
        ...styles.actionButton,
        background: danger
          ? 'rgba(239, 68, 68, 0.18)'
          : active
            ? 'rgba(255, 255, 255, 0.08)'
            : 'rgba(255, 255, 255, 0.04)',
        borderColor: danger
          ? 'rgba(239, 68, 68, 0.35)'
          : active
            ? 'rgba(255, 255, 255, 0.12)'
            : 'rgba(255, 255, 255, 0.08)',
        color: danger ? '#fda4af' : active ? '#f8fafc' : '#cbd5e1',
      }}
    >
      {children}
    </button>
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
    padding: 24,
    background:
      'radial-gradient(circle at top, rgba(22, 101, 52, 0.28), rgba(3, 7, 18, 0.95) 55%)',
    backdropFilter: 'blur(8px)',
  },
  panel: {
    width: 'min(980px, 100%)',
    maxHeight: '100%',
    overflow: 'auto',
    borderRadius: 24,
    border: '1px solid rgba(148, 163, 184, 0.16)',
    background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.96), rgba(2, 6, 23, 0.98))',
    boxShadow: '0 24px 80px rgba(0, 0, 0, 0.5)',
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
  },
  eyebrow: {
    color: '#86efac',
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  title: {
    margin: 0,
    color: '#f8fafc',
    fontSize: 'clamp(24px, 4vw, 34px)',
    lineHeight: 1.1,
  },
  subtitle: {
    margin: '10px 0 0',
    color: '#cbd5e1',
    fontSize: 14,
    maxWidth: 560,
    lineHeight: 1.5,
  },
  closeButton: {
    border: '1px solid rgba(148, 163, 184, 0.18)',
    background: 'rgba(15, 23, 42, 0.7)',
    color: '#e2e8f0',
    borderRadius: 999,
    padding: '10px 16px',
    cursor: 'pointer',
    fontWeight: 600,
  },
  errorBanner: {
    borderRadius: 16,
    padding: '12px 14px',
    background: 'rgba(127, 29, 29, 0.34)',
    border: '1px solid rgba(248, 113, 113, 0.35)',
    color: '#fecaca',
    fontSize: 14,
  },
  statusRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
  },
  statusChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    padding: '8px 12px',
    border: '1px solid transparent',
    background: 'rgba(15, 23, 42, 0.7)',
    fontSize: 13,
    fontWeight: 600,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    flexShrink: 0,
  },
  stage: {
    position: 'relative',
    minHeight: 'min(72vh, 720px)',
    borderRadius: 28,
    overflow: 'hidden',
    border: '1px solid rgba(148, 163, 184, 0.16)',
    background:
      'radial-gradient(circle at top, rgba(30, 41, 59, 0.5), rgba(2, 6, 23, 0.96) 70%)',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.04)',
  },
  localPreviewWrap: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 'min(28vw, 280px)',
    minWidth: 180,
    maxWidth: '42%',
    zIndex: 2,
  },
  videoCard: {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    borderRadius: 20,
    border: '1px solid',
    background: '#020617',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.04)',
  },
  heroCard: {
    position: 'absolute',
    inset: 0,
    borderRadius: 0,
    border: 'none',
  },
  localPreviewCard: {
    aspectRatio: '16 / 10',
    minHeight: 140,
    borderRadius: 18,
    borderWidth: 1.5,
    boxShadow:
      '0 18px 40px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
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
    background: 'linear-gradient(135deg, #22c55e, #38bdf8)',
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
    background: 'rgba(2, 6, 23, 0.72)',
    border: '1px solid rgba(148, 163, 184, 0.16)',
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: 700,
    backdropFilter: 'blur(8px)',
  },
  mutedBadge: {
    position: 'absolute',
    top: 14,
    left: 14,
    borderRadius: 999,
    padding: '6px 10px',
    background: 'rgba(239, 68, 68, 0.9)',
    color: '#fff',
    fontSize: 11,
    fontWeight: 700,
  },
  controls: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 12,
  },
  actionButton: {
    borderRadius: 14,
    border: '1px solid transparent',
    padding: '12px 16px',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
  },
};

export default React.memo(GardenVideoCall);
