import React, { useEffect, useRef, useState, useCallback } from 'react';
import useWebRTC, { WEBRTC_EVENTS } from '../hooks/useWebRTC';

const PIP_POSITIONS = [
  { bottom: 90, right: 20 },
  { bottom: 90, left: 20 },
  { top: 80, right: 20 },
  { top: 80, left: 20 },
];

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
  const {
    localVideoRef,
    remoteVideoRef,
    connected,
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
    events: WEBRTC_EVENTS,
    initialMicOn: globalMicOn,
    initialCamOn: globalCamOn,
    onStreamReady,
    onMicStateChange,
    onCamStateChange,
  });

  const [fullscreen, setFullscreen] = useState(false);
  const [pipPos, setPipPos] = useState(0);
  const [controlsVis, setControlsVis] = useState(true);
  const hideTimer = useRef(null);
  const autoEnableCamRef = useRef(false);
  const didMountRef = useRef(false);

  // Skip on initial mount — initCall in useWebRTC handles the first setup.
  // Only sync when the parent toggles mic/cam AFTER mount.
  useEffect(() => {
    if (!didMountRef.current) return;
    setMicEnabled(globalMicOn);
  }, [globalMicOn, setMicEnabled]);

  useEffect(() => {
    if (!didMountRef.current) return;
    setCamEnabled(globalCamOn);
  }, [globalCamOn, setCamEnabled]);

  useEffect(() => { didMountRef.current = true; }, []);

  useEffect(() => {
    if (autoEnableCamRef.current || globalCamOn) return;
    autoEnableCamRef.current = true;
    setCamEnabled(true).catch((error) => {
      console.error('[GardenVideoCall] auto-enable cam failed', error);
    });
  }, [globalCamOn, setCamEnabled]);

  useEffect(() => {
    onControlsReady?.({ toggleMic, toggleCam, setMicEnabled, setCamEnabled });
    return () => onControlsReady?.(null);
  }, [onControlsReady, toggleMic, toggleCam, setMicEnabled, setCamEnabled]);

  const showControls = useCallback(() => {
    setControlsVis(true);
    clearTimeout(hideTimer.current);
    if (fullscreen) {
      hideTimer.current = setTimeout(() => setControlsVis(false), 3000);
    }
  }, [fullscreen]);

  useEffect(() => {
    if (fullscreen) {
      showControls();
    } else {
      setControlsVis(true);
      clearTimeout(hideTimer.current);
    }
    return () => clearTimeout(hideTimer.current);
  }, [fullscreen, showControls]);

  const handleClose = useCallback(() => {
    hangup();
    onClose?.();
  }, [hangup, onClose]);

  const cyclePipPos = useCallback(() => {
    setPipPos((current) => (current + 1) % PIP_POSITIONS.length);
  }, []);

  const renderActionButtons = () => (
    <>
      <CtrlBtn active={globalMicOn} onClick={toggleMic}>
        {globalMicOn ? 'Mic On' : 'Mic Off'}
      </CtrlBtn>
      <CtrlBtn active={camOn} onClick={toggleCam}>
        {camOn ? 'Cam On' : 'Cam Off'}
      </CtrlBtn>
    </>
  );

  const pip = PIP_POSITIONS[pipPos];

  if (fullscreen) {
    return (
      <div style={fs.root} onMouseMove={showControls} onClick={showControls}>
        <video ref={remoteVideoRef} autoPlay playsInline style={fs.remoteVideo} />

        {!connected && (
          <div style={fs.waitOverlay}>
            <span style={{ fontSize: 48 }}>*</span>
            <span style={{ color: '#9ca3af', fontSize: 16, marginTop: 8 }}>
              Waiting for {partnerName}...
            </span>
          </div>
        )}

        {connected && !remoteCamOn && (
          <div style={fs.waitOverlay}>
            <div style={avatarStyle(72, 28)}>{partnerName[0]?.toUpperCase()}</div>
            <span style={{ color: '#9ca3af', fontSize: 14, marginTop: 8 }}>Camera off</span>
          </div>
        )}

        {connected && !remoteMicOn && (
          <div style={mutedBadgeLarge}>Muted</div>
        )}

        <div style={fs.partnerTag}>{partnerName}</div>

        <div style={{ ...fs.pip, ...pip }}>
          <button onClick={cyclePipPos} style={fs.pipMoveBtn} title="Move to next corner">
            []
          </button>
          <video ref={localVideoRef} autoPlay playsInline muted style={fs.pipVideo} />
          {!camOn && <div style={fs.pipCamOff}>Camera off</div>}
          <div style={fs.pipNameTag}>
            {myName} <span style={{ opacity: 0.6, fontSize: 9 }}>(you)</span>
          </div>
          <button onClick={() => setFullscreen(false)} style={fs.pipExpandBtn} title="Exit fullscreen">
            Back
          </button>
        </div>

        <div style={{ ...fs.controls, opacity: controlsVis ? 1 : 0, pointerEvents: controlsVis ? 'auto' : 'none' }}>
          <div style={fs.statusDot(connected)} />
          <span style={fs.statusText}>{connected ? 'Connected' : 'Waiting...'}</span>
          <div style={fs.divider} />
          {renderActionButtons()}
          <CtrlBtn onClick={() => setFullscreen(false)}>Normal</CtrlBtn>
          <CtrlBtn red onClick={handleClose}>End</CtrlBtn>
        </div>
      </div>
    );
  }

  return (
    <div style={s.overlay}>
      <div style={s.header}>
        <div style={s.headerLeft}>
          <span style={{ fontSize: 20 }}>Garden</span>
          <span style={s.title}>Garden Video Call</span>
        </div>
        <div style={s.headerRight}>
          <div
            style={{
              ...s.dot,
              background: connected ? '#4ade80' : '#fbbf24',
              boxShadow: `0 0 6px ${connected ? '#4ade80' : '#fbbf24'}`,
            }}
          />
          <span style={s.status}>{error ? 'Error' : connected ? 'Connected' : 'Waiting...'}</span>
        </div>
      </div>

      {error && <div style={s.errorBanner}>{error}</div>}

      <div style={s.hintBanner}>
        The garden call now enables your camera automatically. You can also toggle mic and camera here anytime.
      </div>

      <div style={s.videoRow}>
        <div style={s.videoBox}>
          <video ref={remoteVideoRef} autoPlay playsInline style={s.video} />
          {!connected && (
            <div style={s.placeholder}>
              <span style={{ fontSize: 32 }}>*</span>
              <span style={s.waitingText}>Waiting for {partnerName}...</span>
            </div>
          )}
          {connected && !remoteCamOn && (
            <div style={s.placeholder}>
              <div style={avatarStyle(48, 20)}>{partnerName[0]?.toUpperCase()}</div>
              <span style={s.waitingText}>Camera off</span>
            </div>
          )}
          {connected && !remoteMicOn && <div style={mutedBadge}>Muted</div>}
          <div style={s.nameTag}>{partnerName}</div>
          <button onClick={() => setFullscreen(true)} style={s.expandBtn} title="Fullscreen partner video">
            Full
          </button>
        </div>

        <div style={s.videoBox}>
          <video ref={localVideoRef} autoPlay playsInline muted style={s.video} />
          {!camOn && (
            <div style={s.placeholder}>
              <span style={{ fontSize: 24 }}>Camera off</span>
              <span style={s.waitingText}>Use Cam On below to start your preview</span>
            </div>
          )}
          <div style={{ ...s.nameTag, background: 'rgba(74,222,128,0.18)', border: '1px solid rgba(74,222,128,0.3)' }}>
            {myName} <span style={{ fontSize: 10, opacity: 0.7 }}>(you)</span>
          </div>
        </div>
      </div>

      <div style={s.controls}>
        {renderActionButtons()}
        <CtrlBtn red onClick={handleClose}>End Call</CtrlBtn>
      </div>
    </div>
  );
}

export default React.memo(GardenVideoCall);

function CtrlBtn({ children, onClick, active = true, red = false }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: red ? 'rgba(239,68,68,0.22)' : active ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)',
        border: `1px solid ${red ? 'rgba(239,68,68,0.4)' : active ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.08)'}`,
        borderRadius: 10,
        color: red ? '#f87171' : active ? '#e2e8f0' : '#9ca3af',
        padding: '8px 16px',
        fontSize: 14,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontWeight: red ? 600 : 500,
      }}
    >
      {children}
    </button>
  );
}

function avatarStyle(size, fontSize) {
  return {
    width: size,
    height: size,
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #7c3aed, #14b8a6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize,
    fontWeight: 700,
    color: '#fff',
  };
}

const mutedBadge = {
  position: 'absolute',
  top: 8,
  left: 10,
  background: 'rgba(239,68,68,0.85)',
  color: '#fff',
  fontSize: 10,
  fontWeight: 600,
  padding: '2px 8px',
  borderRadius: 6,
  zIndex: 2,
};

const mutedBadgeLarge = {
  position: 'absolute',
  top: 20,
  left: 20,
  zIndex: 710,
  background: 'rgba(239,68,68,0.85)',
  color: '#fff',
  fontSize: 12,
  fontWeight: 600,
  padding: '4px 10px',
  borderRadius: 8,
};

const s = {
  overlay: {
    position: 'fixed',
    top: 48,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 600,
    background: 'rgba(5,15,10,0.92)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    backdropFilter: 'blur(6px)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 860,
    padding: '0 8px',
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: 8 },
  title: { color: '#d1fae5', fontWeight: 700, fontSize: 18, letterSpacing: 0.3 },
  headerRight: { display: 'flex', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: '50%' },
  status: { color: '#6b7280', fontSize: 12 },
  errorBanner: {
    background: 'rgba(239,68,68,0.15)',
    border: '1px solid rgba(239,68,68,0.35)',
    color: '#f87171',
    borderRadius: 10,
    padding: '8px 16px',
    fontSize: 13,
    maxWidth: 860,
    width: '100%',
  },
  hintBanner: {
    background: 'rgba(20,184,166,0.12)',
    border: '1px solid rgba(20,184,166,0.28)',
    color: '#c7f9f1',
    borderRadius: 10,
    padding: '10px 16px',
    fontSize: 13,
    maxWidth: 860,
    width: '100%',
  },
  videoRow: { display: 'flex', gap: 16, width: '100%', maxWidth: 860 },
  videoBox: {
    flex: 1,
    position: 'relative',
    aspectRatio: '16 / 9',
    background: '#0a1a12',
    borderRadius: 14,
    overflow: 'hidden',
    border: '1px solid rgba(74,222,128,0.2)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
  },
  video: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  placeholder: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    background: '#0a1a12',
    textAlign: 'center',
    padding: 20,
  },
  waitingText: { color: '#6b7280', fontSize: 13 },
  nameTag: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    background: 'rgba(0,0,0,0.55)',
    border: '1px solid rgba(255,255,255,0.1)',
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: 600,
    padding: '3px 10px',
    borderRadius: 20,
    backdropFilter: 'blur(4px)',
  },
  expandBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    background: 'rgba(0,0,0,0.5)',
    border: '1px solid rgba(255,255,255,0.15)',
    borderRadius: 8,
    color: '#e2e8f0',
    fontSize: 12,
    width: 48,
    height: 34,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backdropFilter: 'blur(4px)',
  },
  controls: { display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' },
};

const fs = {
  root: {
    position: 'fixed',
    inset: 0,
    zIndex: 700,
    background: '#000',
    cursor: 'default',
  },
  remoteVideo: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  waitOverlay: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#050f0a',
  },
  partnerTag: {
    position: 'absolute',
    top: 16,
    left: 16,
    background: 'rgba(0,0,0,0.55)',
    border: '1px solid rgba(255,255,255,0.12)',
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: 600,
    padding: '4px 14px',
    borderRadius: 20,
    backdropFilter: 'blur(4px)',
  },
  pip: {
    position: 'fixed',
    width: 200,
    aspectRatio: '16/9',
    borderRadius: 12,
    overflow: 'hidden',
    border: '2px solid rgba(74,222,128,0.4)',
    boxShadow: '0 4px 20px rgba(0,0,0,0.7)',
    background: '#0a1a12',
    zIndex: 710,
    transition: 'top 0.25s, bottom 0.25s, left 0.25s, right 0.25s',
  },
  pipVideo: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  pipCamOff: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#0a1a12',
    fontSize: 18,
    color: '#cbd5e1',
  },
  pipNameTag: {
    position: 'absolute',
    bottom: 5,
    left: 6,
    background: 'rgba(0,0,0,0.6)',
    color: '#e2e8f0',
    fontSize: 10,
    fontWeight: 600,
    padding: '2px 7px',
    borderRadius: 10,
  },
  pipMoveBtn: {
    position: 'absolute',
    top: 4,
    left: 4,
    zIndex: 720,
    background: 'rgba(0,0,0,0.6)',
    border: 'none',
    borderRadius: 6,
    color: '#e2e8f0',
    fontSize: 11,
    width: 30,
    height: 22,
    cursor: 'pointer',
  },
  pipExpandBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    zIndex: 720,
    background: 'rgba(0,0,0,0.6)',
    border: 'none',
    borderRadius: 6,
    color: '#e2e8f0',
    fontSize: 11,
    width: 40,
    height: 22,
    cursor: 'pointer',
  },
  controls: {
    position: 'fixed',
    bottom: 28,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    background: 'rgba(0,0,0,0.65)',
    backdropFilter: 'blur(10px)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 40,
    padding: '8px 20px',
    transition: 'opacity 0.3s',
    zIndex: 720,
  },
  statusDot: (connected) => ({
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: connected ? '#4ade80' : '#fbbf24',
    boxShadow: `0 0 6px ${connected ? '#4ade80' : '#fbbf24'}`,
    flexShrink: 0,
  }),
  statusText: { color: '#9ca3af', fontSize: 12, marginRight: 4 },
  divider: { width: 1, height: 22, background: 'rgba(255,255,255,0.15)', margin: '0 4px' },
};
