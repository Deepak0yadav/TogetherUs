import { useEffect, useRef, useState, useCallback } from 'react';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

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
  onClose,
  myName = 'You',
  partnerName = 'Partner',
  mediaPlaying = false,
}) {
  const localVideoRef  = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef          = useRef(null);
  const streamRef      = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingOfferRef = useRef(null);
  const makingOfferRef = useRef(false);

  const [connected,  setConnected]  = useState(false);
  const [micOn,      setMicOn]      = useState(true);
  const [camOn,      setCamOn]      = useState(true);
  const [minimized,  setMinimized]  = useState(false);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(true);

  const [posLeft, onDragLeft] = useDraggable(false);
  const [posRight, onDragRight] = useDraggable(true);
  const mediaPlayingRef = useRef(mediaPlaying);
  mediaPlayingRef.current = mediaPlaying;

  const attachRemoteStream = useCallback((stream) => {
    const videoEl = remoteVideoRef.current;
    if (!videoEl || !stream) return;

    videoEl.srcObject = stream;
    videoEl.volume = mediaPlayingRef.current ? 0.35 : 1;

    const tryPlay = () => {
      videoEl.play?.().catch(() => {
      });
    };

    videoEl.onloadedmetadata = tryPlay;
    videoEl.oncanplay = tryPlay;
    requestAnimationFrame(tryPlay);

    stream.getTracks().forEach((track) => {
      track.onunmute = tryPlay;
    });
  }, []);

  // Re-attach streams on every render (handles video element remounts)
  useEffect(() => {
    if (localVideoRef.current && streamRef.current)
      localVideoRef.current.srcObject = streamRef.current;
    if (remoteVideoRef.current && remoteStreamRef.current)
      attachRemoteStream(remoteStreamRef.current);
  });

  const cleanup = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setConnected(false);
  }, []);

  useEffect(() => {
    if (!socket) return;
    let mounted = true;

    const acceptOffer = async (offer) => {
      const pc = pcRef.current;
      if (!pc) {
        pendingOfferRef.current = offer;
        return;
      }

      const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
      if (offerCollision) {
        try {
          await pc.setLocalDescription({ type: 'rollback' });
        } catch (_rollbackError) {
          return;
        }
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('pip:answer', { answer: pc.localDescription });
    };

    async function initCall() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!mounted) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;

        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        pc.onicecandidate = (e) => {
          if (e.candidate) socket.emit('pip:ice', { candidate: e.candidate });
        };
        pc.ontrack = (e) => {
          if (e.streams[0]) {
            remoteStreamRef.current = e.streams[0];
            attachRemoteStream(e.streams[0]);
            setConnected(true);
          }
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')
            setConnected(false);
        };

        if (pendingOfferRef.current) {
          const queuedOffer = pendingOfferRef.current;
          pendingOfferRef.current = null;
          await acceptOffer(queuedOffer);
          return;
        }

        makingOfferRef.current = true;
        try {
          // keep a small delay to reduce simultaneous offers under normal startup
          await new Promise((r) => setTimeout(r, 250));
          if (!mounted || !pcRef.current) return;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('pip:offer', { offer: pc.localDescription });
        } finally {
          makingOfferRef.current = false;
        }
      } catch (e) {
        console.error('[PipVideoCall] initCall', e);
      }
    }

    const onOffer = async ({ offer }) => {
      try {
        await acceptOffer(offer);
      } catch (e) { console.error('[PipVideoCall] answer', e); }
    };
    const onAnswer = async ({ answer }) => {
      try {
        if (pcRef.current && pcRef.current.signalingState === 'have-local-offer') {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        }
      } catch (e) { console.error('[PipVideoCall] setRemote', e); }
    };
    const onIce = async ({ candidate }) => {
      try {
        if (pcRef.current && candidate)
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) { console.error('[PipVideoCall] ice', e); }
    };
    const onHangup = () => { setConnected(false); setRemoteMicOn(true); setRemoteCamOn(true); };
    const onRemoteMediaState = ({ micOn: rMic, camOn: rCam }) => {
      if (typeof rMic === 'boolean') setRemoteMicOn(rMic);
      if (typeof rCam === 'boolean') setRemoteCamOn(rCam);
    };

    socket.on('pip:offer',  onOffer);
    socket.on('pip:answer', onAnswer);
    socket.on('pip:ice',    onIce);
    socket.on('pip:hangup', onHangup);
    socket.on('pip:media-state', onRemoteMediaState);
    initCall();

    return () => {
      mounted = false;
      pendingOfferRef.current = null;
      makingOfferRef.current = false;
      socket.off('pip:offer',  onOffer);
      socket.off('pip:answer', onAnswer);
      socket.off('pip:ice',    onIce);
      socket.off('pip:hangup', onHangup);
      socket.off('pip:media-state', onRemoteMediaState);
      socket.emit('pip:hangup');
      cleanup();
    };
  }, [socket, cleanup, attachRemoteStream]);

  // When media (video/music/game) is playing: mute mic to avoid sending media audio to partner,
  // and lower remote volume so media audio is clear while partner remains audible
  const effectiveMicOn = mediaPlaying ? false : micOn;
  useEffect(() => {
    const t = streamRef.current?.getAudioTracks()[0];
    if (t) t.enabled = effectiveMicOn;
  }, [effectiveMicOn]);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (el) el.volume = mediaPlaying ? 0.35 : 1;
  }, [mediaPlaying]);

  function handleClose() {
    socket?.emit('pip:hangup');
    cleanup();
    onClose?.();
  }
  function toggleMic() {
    const t = streamRef.current?.getAudioTracks()[0];
    if (t) {
      t.enabled = !t.enabled;
      setMicOn(t.enabled);
      socket?.emit('pip:media-state', { micOn: t.enabled, camOn });
    }
  }
  function toggleCam() {
    const t = streamRef.current?.getVideoTracks()[0];
    if (t) {
      t.enabled = !t.enabled;
      setCamOn(t.enabled);
      socket?.emit('pip:media-state', { micOn, camOn: t.enabled });
    }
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
