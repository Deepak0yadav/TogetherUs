import { useEffect, useRef, useState, useCallback } from 'react';
import useWebRTC, { PIP_EVENTS } from '../hooks/useWebRTC';

// Top: 56px = below the HUD top bar (48px) + 8px gap
const TOP = 56;

function useDraggable(isRight) {
  const initial = isRight ? { right: 16, top: TOP } : { left: 16, top: TOP };
  const [pos, setPos] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, ...initial });

  const onPointerDown = useCallback((e) => {
    e.preventDefault();
    const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
    startRef.current = {
      x: clientX,
      y: clientY,
      left: pos.left,
      right: pos.right,
      top: pos.top,
    };
    setDragging(true);
  }, [pos.left, pos.right, pos.top]);

  useEffect(() => {
    if (!dragging) return;
    const getCoords = (e) => ({
      x: e.clientX ?? e.touches?.[0]?.clientX ?? 0,
      y: e.clientY ?? e.touches?.[0]?.clientY ?? 0,
    });
    const onMove = (e) => {
      const { x, y } = getCoords(e);
      const dx = x - startRef.current.x;
      const dy = y - startRef.current.y;
      if (isRight) {
        setPos({
          right: Math.max(0, (startRef.current.right ?? 16) - dx),
          top: Math.max(TOP, (startRef.current.top ?? TOP) + dy),
        });
      } else {
        setPos({
          left: Math.max(0, (startRef.current.left ?? 16) + dx),
          top: Math.max(TOP, (startRef.current.top ?? TOP) + dy),
        });
      }
    };
    const onUp = () => setDragging(false);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onUp);
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onUp);
    };
  }, [dragging, isRight]);

  return [pos, onPointerDown];
}

export default function PipVideoCall({
  socket,
  roomId,
  onClose,
  myName = 'You',
  partnerName = 'Partner',
  mediaPlaying = false,
  micOn: globalMicOn = true,
  camOn: globalCamOn = true,
  onMicStateChange,
  onCamStateChange,
  onControlsReady,
}) {
  const {
    localVideoRef,
    remoteVideoRef,
    connected,
    micOn,
    camOn,
    remoteMicOn,
    remoteCamOn,
    toggleMic,
    toggleCam,
    setMicEnabled,
    setCamEnabled,
    hangup,
  } = useWebRTC({
    socket,
    roomId,
    events: PIP_EVENTS,
    initialMicOn: globalMicOn,
    initialCamOn: globalCamOn,
    onMicStateChange,
    onCamStateChange,
  });

  const [minimized, setMinimized] = useState(false);
  const [posLeft, onDragLeft] = useDraggable(false);
  const [posRight, onDragRight] = useDraggable(true);
  const didMountRef = useRef(false);
  const micRestoreAfterMediaRef = useRef(null);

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
    onControlsReady?.({ toggleMic, toggleCam, setMicEnabled, setCamEnabled });
    return () => onControlsReady?.(null);
  }, [onControlsReady, toggleMic, toggleCam, setMicEnabled, setCamEnabled]);

  // Auto-mute mic when media (movie/music/game) is playing
  const effectiveMicOn = mediaPlaying ? false : micOn;
  useEffect(() => {
    if (!didMountRef.current) return;

    if (mediaPlaying) {
      if (micRestoreAfterMediaRef.current === null) {
        micRestoreAfterMediaRef.current = micOn;
      }
      if (micOn) {
        setMicEnabled(false).catch((error) => {
          console.error('[PipVideoCall] auto-mute failed', error);
        });
      }
      return;
    }

    const shouldRestore = micRestoreAfterMediaRef.current;
    micRestoreAfterMediaRef.current = null;
    if (shouldRestore) {
      setMicEnabled(true).catch((error) => {
        console.error('[PipVideoCall] mic restore failed', error);
      });
    }
  }, [mediaPlaying, micOn, setMicEnabled]);

  // Lower remote volume while media is playing
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (el) el.volume = mediaPlaying ? 0.35 : 1;
  }, [mediaPlaying, remoteVideoRef]);

  function handleClose() {
    hangup();
    onClose?.();
  }

  /* ── Minimized: two tiny pills at top corners ── */
  if (minimized) {
    return (
      <>
        {/* Left pill — you */}
        <div
          onClick={() => setMinimized(false)}
          title="Expand video"
          style={{
            position: 'fixed', top: TOP, left: 16, zIndex: 620,
            display: 'flex', alignItems: 'center', gap: 6,
            background: 'rgba(10,10,22,0.92)',
            border: '1px solid rgba(74,222,128,0.4)',
            borderRadius: 20, padding: '5px 12px',
            cursor: 'pointer', backdropFilter: 'blur(12px)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
          }}
        >
          <span style={{ fontSize: 13 }}>📷</span>
          <span style={{ color: '#e8e8f0', fontSize: 11, fontWeight: 600 }}>{myName}</span>
        </div>

        {/* Right pill — partner */}
        <div
          onClick={() => setMinimized(false)}
          title="Expand video"
          style={{
            position: 'fixed', top: TOP, right: 16, zIndex: 620,
            display: 'flex', alignItems: 'center', gap: 6,
            background: 'rgba(10,10,22,0.92)',
            border: `1px solid ${connected ? 'rgba(139,92,246,0.5)' : 'rgba(251,191,36,0.4)'}`,
            borderRadius: 20, padding: '5px 12px',
            cursor: 'pointer', backdropFilter: 'blur(12px)',
            boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
          }}
        >
          <span style={{
            width: 7, height: 7, borderRadius: '50%', flexShrink: 0,
            background: connected ? '#4ade80' : '#fbbf24',
            boxShadow: `0 0 5px ${connected ? '#4ade80' : '#fbbf24'}`,
          }} />
          <span style={{ color: '#e8e8f0', fontSize: 11, fontWeight: 600 }}>{partnerName}</span>
        </div>
      </>
    );
  }

  /* ── Expanded: two video boxes at top corners ── */
  const BOX_W = 220;
  const BOX_H = Math.round(BOX_W * 9 / 16); // 123px

  const boxBase = {
    position: 'fixed', top: TOP, zIndex: 620, width: BOX_W,
    borderRadius: 14, overflow: 'hidden',
    backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
    boxShadow: '0 8px 32px rgba(0,0,0,0.7)',
    background: '#0a0a18',
  };

  const dragHandleStyle = {
    height: 20,
    background: 'rgba(0,0,0,0.3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'grab',
    borderBottom: '1px solid rgba(255,255,255,0.06)',
    flexShrink: 0,
  };

  return (
    <>
      {/* ── LEFT BOX — You (draggable) ───────────────────── */}
      <div
        style={{
          ...boxBase,
          left: posLeft.left,
          top: posLeft.top,
          border: '1.5px solid rgba(74,222,128,0.45)',
        }}
      >
        <div style={{ ...dragHandleStyle, userSelect: 'none' }} onMouseDown={onDragLeft} onTouchStart={onDragLeft} title="Drag to move">
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)' }}>⋮⋮</span>
        </div>
        {/* Video */}
        <div style={{ position: 'relative', width: BOX_W, height: BOX_H }}>
          <video
            ref={localVideoRef}
            autoPlay playsInline muted
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          {!camOn && (
            <div style={{
              position: 'absolute', inset: 0, background: '#0a0a18',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22,
            }}>🚫</div>
          )}
          {/* Name tag */}
          <div style={styles.nameTag}>{myName} <span style={{ opacity: 0.6, fontSize: 9 }}>(you)</span></div>
          {mediaPlaying && (
            <div style={{
              position: 'absolute', top: 6, left: 8,
              background: 'rgba(245,158,11,0.9)', color: '#1a1a2e',
              fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 6,
            }}>
              Mic off — media playing
            </div>
          )}
        </div>

        {/* Controls row */}
        <div style={styles.controls}>
          <button
            onClick={mediaPlaying ? undefined : toggleMic}
            title={mediaPlaying ? 'Mic muted while media is playing' : (micOn ? 'Mute' : 'Unmute')}
            style={{
              ...styles.ctrlBtn(effectiveMicOn),
              ...(mediaPlaying ? { opacity: 0.6, cursor: 'not-allowed' } : {}),
            }}
          >
            {effectiveMicOn ? '🎤' : '🔇'}
          </button>
          <button onClick={toggleCam} title={camOn ? 'Cam off' : 'Cam on'} style={styles.ctrlBtn(camOn)}>
            {camOn ? '📷' : '🚫'}
          </button>
          <div style={{ flex: 1 }} />
          <button onClick={() => setMinimized(true)} title="Minimize" style={styles.iconBtn}>─</button>
          <button onClick={handleClose} title="End call" style={{ ...styles.iconBtn, color: '#f87171' }}>✕</button>
        </div>
      </div>

      {/* ── RIGHT BOX — Partner (draggable) ─────────────── */}
      <div style={{
        ...boxBase,
        right: posRight.right,
        top: posRight.top,
        left: 'auto',
        border: `1.5px solid ${connected ? 'rgba(139,92,246,0.5)' : 'rgba(251,191,36,0.35)'}`,
      }}>
        <div style={{ ...dragHandleStyle, userSelect: 'none' }} onMouseDown={onDragRight} onTouchStart={onDragRight} title="Drag to move">
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)' }}>⋮⋮</span>
        </div>
        {/* Video */}
        <div style={{ position: 'relative', width: BOX_W, height: BOX_H }}>
          <video
            ref={remoteVideoRef}
            autoPlay playsInline
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          {/* Waiting placeholder */}
          {!connected && (
            <div style={{
              position: 'absolute', inset: 0, background: '#0a0a18',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', gap: 6,
            }}>
              <span style={{ fontSize: 22 }}>🌸</span>
              <span style={{ color: '#6b7280', fontSize: 11 }}>Waiting...</span>
            </div>
          )}
          {/* Partner cam off placeholder */}
          {connected && !remoteCamOn && (
            <div style={{
              position: 'absolute', inset: 0, background: '#0a0a18',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', gap: 4,
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: '50%',
                background: 'linear-gradient(135deg, #7c3aed, #14b8a6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 16, fontWeight: 700, color: '#fff',
              }}>{partnerName[0]?.toUpperCase()}</div>
              <span style={{ color: '#6b7280', fontSize: 10 }}>Camera off</span>
            </div>
          )}
          {/* Partner mic off indicator */}
          {connected && !remoteMicOn && (
            <div style={{
              position: 'absolute', top: 6, left: 8,
              background: 'rgba(239,68,68,0.85)', color: '#fff',
              fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 6,
              display: 'flex', alignItems: 'center', gap: 3,
            }}>🔇 Muted</div>
          )}
          {/* Status dot */}
          <div style={{
            position: 'absolute', top: 7, right: 8,
            width: 8, height: 8, borderRadius: '50%',
            background: connected ? '#4ade80' : '#fbbf24',
            boxShadow: `0 0 6px ${connected ? '#4ade80' : '#fbbf24'}`,
          }} />
          {/* Name tag */}
          <div style={styles.nameTag}>{partnerName}</div>
        </div>

        {/* Empty row just to match height with left box controls */}
        <div style={{ ...styles.controls, justifyContent: 'flex-end' }}>
          <span style={{ color: '#6b7280', fontSize: 10 }}>
            {connected ? '● Connected' : '○ Waiting'}
          </span>
        </div>
      </div>
    </>
  );
}

const styles = {
  nameTag: {
    position: 'absolute', bottom: 6, left: 8,
    background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#e2e8f0', fontSize: 10, fontWeight: 600,
    padding: '2px 8px', borderRadius: 10, backdropFilter: 'blur(4px)',
  },
  controls: {
    display: 'flex', alignItems: 'center', gap: 4,
    padding: '5px 8px',
    borderTop: '1px solid rgba(255,255,255,0.07)',
    background: 'rgba(10,10,22,0.8)',
  },
  ctrlBtn: (active) => ({
    background: active ? 'rgba(255,255,255,0.07)' : 'rgba(239,68,68,0.18)',
    border: `1px solid ${active ? 'rgba(255,255,255,0.1)' : 'rgba(239,68,68,0.3)'}`,
    borderRadius: 7, color: active ? '#e2e8f0' : '#f87171',
    fontSize: 13, padding: '3px 7px', cursor: 'pointer', lineHeight: 1,
  }),
  iconBtn: {
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 7, color: '#9ca3af',
    fontSize: 11, width: 22, height: 22, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
  },
};
