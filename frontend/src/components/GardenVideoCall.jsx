import { useEffect, useRef, useState, useCallback } from 'react';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

// PiP positions the user can snap their mini-video to
const PIP_POSITIONS = [
  { bottom: 90, right: 20, label: 'bottom-right' },
  { bottom: 90, left: 20,  label: 'bottom-left'  },
  { top: 80,   right: 20,  label: 'top-right'    },
  { top: 80,   left: 20,   label: 'top-left'     },
];

export default function GardenVideoCall({
  socket,
  onClose,
  onStreamReady,
  onMicStateChange,
  onCamStateChange,
  micOn: globalMicOn = true,
  camOn: globalCamOn = true,
  myName = 'You',
  partnerName = 'Partner',
}) {
  const localVideoRef  = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef          = useRef(null);
  const streamRef      = useRef(null);
  const remoteStreamRef = useRef(null); // keep remote stream so we can re-attach after mode switch
  const pendingOfferRef = useRef(null);
  const makingOfferRef = useRef(false);
  const debugIdRef = useRef(`gv-${Math.random().toString(36).slice(2, 8)}`);

  const [connected,   setConnected]   = useState(false);
  const [micOn,       setMicOn]       = useState(true);
  const [camOn,       setCamOn]       = useState(true);
  const [error,       setError]       = useState(null);
  const [fullscreen,  setFullscreen]  = useState(false); // partner video fullscreen
  const [pipPos,      setPipPos]      = useState(0);     // index into PIP_POSITIONS
  const [controlsVis, setControlsVis] = useState(true);  // auto-hide controls in fullscreen
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(true);
  const hideTimer = useRef(null);

  const attachRemoteStream = useCallback((stream) => {
    const videoEl = remoteVideoRef.current;
    if (!videoEl || !stream) return;

    videoEl.srcObject = stream;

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

  function logGarden(tag, extra = {}) {
    console.log('[mic-debug][garden]', tag, {
      debugId: debugIdRef.current,
      socketConnected: Boolean(socket?.connected),
      socketId: socket?.id || null,
      ...extra,
    });
  }

  // Re-attach streams whenever we switch between normal ↔ fullscreen
  // (React unmounts/remounts video elements on mode change)
  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      attachRemoteStream(remoteStreamRef.current);
    }
  });

  /* ── Auto-hide controls in fullscreen ── */
  const showControls = useCallback(() => {
    setControlsVis(true);
    clearTimeout(hideTimer.current);
    if (fullscreen) {
      hideTimer.current = setTimeout(() => setControlsVis(false), 3000);
    }
  }, [fullscreen]);

  useEffect(() => {
    if (fullscreen) showControls();
    else { setControlsVis(true); clearTimeout(hideTimer.current); }
    return () => clearTimeout(hideTimer.current);
  }, [fullscreen, showControls]);

  /* ── WebRTC ── */
  const cleanup = useCallback(() => {
    logGarden('cleanup start', {
      hasPc: Boolean(pcRef.current),
      signalingState: pcRef.current?.signalingState,
      hasStream: Boolean(streamRef.current),
      trackCount: streamRef.current?.getTracks?.().length || 0,
    });
    pcRef.current?.close();
    pcRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setConnected(false);
    logGarden('cleanup complete');
  }, []);

  useEffect(() => {
    if (!socket) return;
    let mounted = true;
    logGarden('effect mounted', { micOn: globalMicOn, camOn: globalCamOn });

    const acceptOffer = async (offer) => {
      const pc = pcRef.current;
      if (!pc) {
        pendingOfferRef.current = offer;
        logGarden('offer received before peer ready; queued');
        return;
      }

      const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
      if (offerCollision) {
        logGarden('offer collision detected; rolling back local description', {
          signalingState: pc.signalingState,
        });
        try {
          await pc.setLocalDescription({ type: 'rollback' });
        } catch (_rollbackError) {
          return;
        }
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      logGarden('emitting answer', { hasSdp: Boolean(pc.localDescription?.sdp) });
      socket.emit('webrtc:answer', { answer: pc.localDescription });
    };

    async function initCall() {
      try {
        logGarden('requesting local media');
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!mounted) { stream.getTracks().forEach((t) => t.stop()); return; }
        const initialAudioTrack = stream.getAudioTracks()[0];
        const initialVideoTrack = stream.getVideoTracks()[0];
        if (initialAudioTrack) initialAudioTrack.enabled = Boolean(globalMicOn);
        if (initialVideoTrack) initialVideoTrack.enabled = Boolean(globalCamOn);

        streamRef.current = stream;
        logGarden('local media ready', {
          audioTracks: stream.getAudioTracks().map((t) => ({ id: t.id, enabled: t.enabled, readyState: t.readyState })),
          videoTracks: stream.getVideoTracks().map((t) => ({ id: t.id, enabled: t.enabled, readyState: t.readyState })),
        });
        onStreamReady?.(stream);
        setMicOn(initialAudioTrack?.enabled !== false);
        setCamOn(initialVideoTrack?.enabled !== false);
        onMicStateChange?.(initialAudioTrack?.enabled !== false);
        onCamStateChange?.(initialVideoTrack?.enabled !== false);
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;

        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        pc.onicecandidate = (e) => {
          if (!e.candidate) return;
          logGarden('emitting ice-candidate', {
            candidateType: e.candidate.type || null,
            protocol: e.candidate.protocol || null,
          });
          socket.emit('webrtc:ice-candidate', { candidate: e.candidate });
        };
        pc.ontrack = (e) => {
          if (e.streams[0]) {
            logGarden('remote track received', {
              kinds: e.streams[0].getTracks().map((t) => t.kind),
            });
            remoteStreamRef.current = e.streams[0];
            attachRemoteStream(e.streams[0]);
            setConnected(true);
          }
        };
        pc.onconnectionstatechange = () => {
          logGarden('connection state changed', {
            connectionState: pc.connectionState,
            iceConnectionState: pc.iceConnectionState,
          });
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') setConnected(false);
        };

        if (pendingOfferRef.current) {
          const queuedOffer = pendingOfferRef.current;
          pendingOfferRef.current = null;
          logGarden('processing queued offer instead of creating offer');
          await acceptOffer(queuedOffer);
          return;
        }

        makingOfferRef.current = true;
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          logGarden('emitting offer', { hasSdp: Boolean(pc.localDescription?.sdp) });
          socket.emit('webrtc:offer', { offer: pc.localDescription });
        } finally {
          makingOfferRef.current = false;
        }
      } catch (e) {
        console.error('[mic-debug][garden] init error', {
          debugId: debugIdRef.current,
          message: e?.message,
          name: e?.name,
        });
        if (mounted) setError(e.message || 'Camera/mic access denied');
      }
    }

    const onOffer = async ({ offer }) => {
      try {
        logGarden('offer received', { hasSdp: Boolean(offer?.sdp) });
        await acceptOffer(offer);
      } catch (e) { console.error('[GardenVideoCall] answer', e); }
    };
    const onAnswer = async ({ answer }) => {
      try {
        if (pcRef.current) {
          if (pcRef.current.signalingState !== 'have-local-offer') {
            return;
          }
          logGarden('answer received', { hasSdp: Boolean(answer?.sdp) });
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        }
      }
      catch (e) { console.error('[GardenVideoCall] setRemote', e); }
    };
    const onIce = async ({ candidate }) => {
      try {
        if (pcRef.current && candidate) {
          logGarden('ice-candidate received', {
            candidateType: candidate?.type || null,
            protocol: candidate?.protocol || null,
          });
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      }
      catch (e) { console.error('[GardenVideoCall] ice', e); }
    };
    const onHangup = () => {
      logGarden('hangup received');
      setRemoteMicOn(true);
      setRemoteCamOn(true);
      cleanup();
    };
    const onRemoteMediaState = ({ micOn: rMic, camOn: rCam }) => {
      if (typeof rMic === 'boolean') setRemoteMicOn(rMic);
      if (typeof rCam === 'boolean') setRemoteCamOn(rCam);
    };

    const onSocketConnect = () => logGarden('socket connected event');
    const onSocketDisconnect = (reason) => logGarden('socket disconnected event', { reason });

    socket.on('webrtc:offer',         onOffer);
    socket.on('webrtc:answer',        onAnswer);
    socket.on('webrtc:ice-candidate', onIce);
    socket.on('webrtc:hangup',        onHangup);
    socket.on('media:state',          onRemoteMediaState);
    socket.on('connect', onSocketConnect);
    socket.on('disconnect', onSocketDisconnect);
    initCall();

    return () => {
      mounted = false;
      logGarden('effect cleanup');
      pendingOfferRef.current = null;
      makingOfferRef.current = false;
      socket.off('webrtc:offer',         onOffer);
      socket.off('webrtc:answer',        onAnswer);
      socket.off('webrtc:ice-candidate', onIce);
      socket.off('webrtc:hangup',        onHangup);
      socket.off('media:state',          onRemoteMediaState);
      socket.off('connect', onSocketConnect);
      socket.off('disconnect', onSocketDisconnect);
      socket.emit('webrtc:hangup');
      cleanup();
      onStreamReady?.(null);
    };
  }, [socket, cleanup, onStreamReady, onMicStateChange, onCamStateChange, globalMicOn, globalCamOn, attachRemoteStream]);

  function handleClose() {
    socket?.emit('webrtc:hangup');
    cleanup();
    onStreamReady?.(null);
    onClose?.();
  }
  function toggleMic() {
    const tracks = streamRef.current?.getAudioTracks?.() || [];
    const nextEnabled = !micOn;
    if (tracks.length > 0) {
      tracks.forEach((t) => {
        t.enabled = nextEnabled;
      });
      pcRef.current?.getSenders?.().forEach((sender) => {
        if (sender.track?.kind === 'audio') {
          sender.track.enabled = nextEnabled;
        }
      });
      logGarden('toggle mic', {
        nextEnabled,
        tracks: tracks.map((t) => ({ id: t.id, enabled: t.enabled, readyState: t.readyState })),
      });
      setMicOn(nextEnabled);
      onMicStateChange?.(nextEnabled);
      socket?.emit('media:state', { micOn: nextEnabled, camOn });
    }
  }
  function toggleCam() {
    const t = streamRef.current?.getVideoTracks()[0];
    if (t) {
      t.enabled = !t.enabled;
      setCamOn(t.enabled);
      onCamStateChange?.(t.enabled);
      socket?.emit('media:state', { micOn, camOn: t.enabled });
    }
  }
  function cyclePipPos() {
    setPipPos((p) => (p + 1) % PIP_POSITIONS.length);
  }

  const pip = PIP_POSITIONS[pipPos];

  /* ══════════════════════════════════════════
     FULLSCREEN MODE — partner fills screen,
     local video as draggable PiP mini-player
  ══════════════════════════════════════════ */
  if (fullscreen) {
    return (
      <div
        style={fs.root}
        onMouseMove={showControls}
        onClick={showControls}
      >
        {/* Partner — full screen */}
        <video ref={remoteVideoRef} autoPlay playsInline style={fs.remoteVideo} />

        {!connected && (
          <div style={fs.waitOverlay}>
            <span style={{ fontSize: 48 }}>🌸</span>
            <span style={{ color: '#9ca3af', fontSize: 16, marginTop: 8 }}>Waiting for {partnerName}…</span>
          </div>
        )}

        {/* Partner cam off overlay */}
        {connected && !remoteCamOn && (
          <div style={fs.waitOverlay}>
            <div style={{
              width: 72, height: 72, borderRadius: '50%',
              background: 'linear-gradient(135deg, #7c3aed, #14b8a6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 28, fontWeight: 700, color: '#fff',
            }}>{partnerName[0]?.toUpperCase()}</div>
            <span style={{ color: '#9ca3af', fontSize: 14, marginTop: 8 }}>Camera off</span>
          </div>
        )}

        {/* Partner mic off indicator */}
        {connected && !remoteMicOn && (
          <div style={{
            position: 'absolute', top: 20, left: 20, zIndex: 710,
            background: 'rgba(239,68,68,0.85)', color: '#fff',
            fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 8,
            display: 'flex', alignItems: 'center', gap: 4,
          }}>🔇 Muted</div>
        )}

        {/* Partner name tag */}
        <div style={fs.partnerTag}>{partnerName}</div>

        {/* ── PiP mini local video ── */}
        <div style={{ ...fs.pip, ...pip }}>
          {/* drag-to-corner button */}
          <button onClick={cyclePipPos} style={fs.pipMoveBtn} title="Move to next corner">⤡</button>

          <video ref={localVideoRef} autoPlay playsInline muted style={fs.pipVideo} />

          {!camOn && (
            <div style={fs.pipCamOff}>🚫</div>
          )}

          <div style={fs.pipNameTag}>
            {myName} <span style={{ opacity: 0.6, fontSize: 9 }}>(you)</span>
          </div>

          {/* Expand back to side-by-side */}
          <button
            onClick={() => setFullscreen(false)}
            style={fs.pipExpandBtn}
            title="Exit fullscreen"
          >⊡</button>
        </div>

        {/* ── Floating controls (auto-hide) ── */}
        <div style={{ ...fs.controls, opacity: controlsVis ? 1 : 0, pointerEvents: controlsVis ? 'auto' : 'none' }}>
          <div style={fs.statusDot(connected)} />
          <span style={fs.statusText}>{connected ? 'Connected' : 'Waiting…'}</span>
          <div style={fs.divider} />
          <CtrlBtn active={micOn} offColor onClick={toggleMic}>{micOn ? '🎤' : '🔇'}</CtrlBtn>
          <CtrlBtn active={camOn} offColor onClick={toggleCam}>{camOn ? '📷' : '🚫'}</CtrlBtn>
          <CtrlBtn red onClick={handleClose}>📵 End</CtrlBtn>
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════
     NORMAL MODE — side-by-side
  ══════════════════════════════════════════ */
  return (
    <div style={s.overlay}>
      {/* Header */}
      <div style={s.header}>
        <div style={s.headerLeft}>
          <span style={{ fontSize: 20 }}>🌿</span>
          <span style={s.title}>Garden Video Call</span>
        </div>
        <div style={s.headerRight}>
          <div style={{ ...s.dot, background: connected ? '#4ade80' : '#fbbf24', boxShadow: `0 0 6px ${connected ? '#4ade80' : '#fbbf24'}` }} />
          <span style={s.status}>{error ? 'Error' : connected ? 'Connected' : 'Waiting...'}</span>
        </div>
      </div>

      {error && <div style={s.errorBanner}>{error}</div>}

      {/* Videos */}
      <div style={s.videoRow}>
        {/* Remote — partner */}
        <div style={s.videoBox}>
          <video ref={remoteVideoRef} autoPlay playsInline style={s.video} />
          {!connected && (
            <div style={s.placeholder}>
              <span style={{ fontSize: 32 }}>🌸</span>
              <span style={s.waitingText}>Waiting for {partnerName}…</span>
            </div>
          )}
          {/* Partner cam off placeholder */}
          {connected && !remoteCamOn && (
            <div style={s.placeholder}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%',
                background: 'linear-gradient(135deg, #7c3aed, #14b8a6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20, fontWeight: 700, color: '#fff',
              }}>{partnerName[0]?.toUpperCase()}</div>
              <span style={s.waitingText}>Camera off</span>
            </div>
          )}
          {/* Partner mic off indicator */}
          {connected && !remoteMicOn && (
            <div style={{
              position: 'absolute', top: 8, left: 10,
              background: 'rgba(239,68,68,0.85)', color: '#fff',
              fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 6,
              display: 'flex', alignItems: 'center', gap: 3, zIndex: 2,
            }}>🔇 Muted</div>
          )}
          <div style={s.nameTag}>{partnerName}</div>

          {/* Fullscreen expand button */}
          <button
            onClick={() => setFullscreen(true)}
            style={s.expandBtn}
            title="Fullscreen partner video"
          >
            ⛶
          </button>
        </div>

        {/* Local — you */}
        <div style={s.videoBox}>
          <video ref={localVideoRef} autoPlay playsInline muted style={s.video} />
          {!camOn && (
            <div style={s.placeholder}>
              <span style={{ fontSize: 32 }}>🚫</span>
              <span style={s.waitingText}>Camera off</span>
            </div>
          )}
          <div style={{ ...s.nameTag, background: 'rgba(74,222,128,0.18)', border: '1px solid rgba(74,222,128,0.3)' }}>
            {myName} <span style={{ fontSize: 10, opacity: 0.7 }}>(you)</span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div style={s.controls}>
        <CtrlBtn active={micOn}  onClick={toggleMic}>{micOn ? '🎤' : '🔇'}</CtrlBtn>
        <CtrlBtn active={camOn}  onClick={toggleCam}>{camOn ? '📷' : '🚫'}</CtrlBtn>
        <CtrlBtn red             onClick={handleClose}>📵 End</CtrlBtn>
      </div>
    </div>
  );
}

/* ── Small reusable button ── */
function CtrlBtn({ children, onClick, active = true, red = false }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: red ? 'rgba(239,68,68,0.22)' : active ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.18)',
        border: `1px solid ${red ? 'rgba(239,68,68,0.4)' : active ? 'rgba(255,255,255,0.12)' : 'rgba(239,68,68,0.35)'}`,
        borderRadius: 10,
        color: red || !active ? '#f87171' : '#e2e8f0',
        padding: '8px 16px',
        fontSize: 15,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        fontWeight: red ? 600 : 400,
        transition: 'opacity 0.2s',
      }}
    >
      {children}
    </button>
  );
}

/* ══ Normal-mode styles ══ */
const s = {
  overlay: {
    position: 'fixed', top: 48, left: 0, right: 0, bottom: 0, zIndex: 600,
    background: 'rgba(5,15,10,0.92)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    gap: 20, backdropFilter: 'blur(6px)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    width: '100%', maxWidth: 860, padding: '0 8px',
  },
  headerLeft:  { display: 'flex', alignItems: 'center', gap: 8 },
  title:       { color: '#d1fae5', fontWeight: 700, fontSize: 18, letterSpacing: 0.3 },
  headerRight: { display: 'flex', alignItems: 'center', gap: 8 },
  dot:         { width: 9, height: 9, borderRadius: '50%' },
  status:      { color: '#6b7280', fontSize: 12 },
  errorBanner: {
    background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.35)',
    color: '#f87171', borderRadius: 10, padding: '8px 16px', fontSize: 13,
    maxWidth: 860, width: '100%',
  },
  videoRow: { display: 'flex', gap: 16, width: '100%', maxWidth: 860 },
  videoBox: {
    flex: 1, position: 'relative', aspectRatio: '16 / 9',
    background: '#0a1a12', borderRadius: 14, overflow: 'hidden',
    border: '1px solid rgba(74,222,128,0.2)',
    boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
  },
  video: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  placeholder: {
    position: 'absolute', inset: 0,
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    gap: 10, background: '#0a1a12',
  },
  waitingText: { color: '#6b7280', fontSize: 13 },
  nameTag: {
    position: 'absolute', bottom: 10, left: 10,
    background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#e2e8f0', fontSize: 12, fontWeight: 600,
    padding: '3px 10px', borderRadius: 20, backdropFilter: 'blur(4px)',
  },
  expandBtn: {
    position: 'absolute', top: 8, right: 8,
    background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.15)',
    borderRadius: 8, color: '#e2e8f0', fontSize: 18,
    width: 34, height: 34, cursor: 'pointer', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    backdropFilter: 'blur(4px)', transition: 'background 0.15s',
  },
  controls: { display: 'flex', gap: 12 },
};

/* ══ Fullscreen-mode styles ══ */
const fs = {
  root: {
    position: 'fixed', inset: 0, zIndex: 700,
    background: '#000', cursor: 'default',
  },
  remoteVideo: {
    width: '100%', height: '100%', objectFit: 'cover', display: 'block',
  },
  waitOverlay: {
    position: 'absolute', inset: 0,
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    background: '#050f0a',
  },
  partnerTag: {
    position: 'absolute', top: 16, left: 16,
    background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.12)',
    color: '#e2e8f0', fontSize: 13, fontWeight: 600,
    padding: '4px 14px', borderRadius: 20, backdropFilter: 'blur(4px)',
  },
  /* PiP container — position comes from PIP_POSITIONS[pipPos] */
  pip: {
    position: 'fixed',
    width: 200, aspectRatio: '16/9',
    borderRadius: 12, overflow: 'hidden',
    border: '2px solid rgba(74,222,128,0.4)',
    boxShadow: '0 4px 20px rgba(0,0,0,0.7)',
    background: '#0a1a12',
    zIndex: 710,
    transition: 'top 0.25s, bottom 0.25s, left 0.25s, right 0.25s',
  },
  pipVideo: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
  pipCamOff: {
    position: 'absolute', inset: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: '#0a1a12', fontSize: 24,
  },
  pipNameTag: {
    position: 'absolute', bottom: 5, left: 6,
    background: 'rgba(0,0,0,0.6)', color: '#e2e8f0',
    fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 10,
  },
  pipMoveBtn: {
    position: 'absolute', top: 4, left: 4, zIndex: 720,
    background: 'rgba(0,0,0,0.6)', border: 'none',
    borderRadius: 6, color: '#e2e8f0', fontSize: 13,
    width: 22, height: 22, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  pipExpandBtn: {
    position: 'absolute', top: 4, right: 4, zIndex: 720,
    background: 'rgba(0,0,0,0.6)', border: 'none',
    borderRadius: 6, color: '#e2e8f0', fontSize: 13,
    width: 22, height: 22, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  controls: {
    position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)',
    display: 'flex', alignItems: 'center', gap: 10,
    background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(10px)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 40, padding: '8px 20px',
    transition: 'opacity 0.3s',
    zIndex: 720,
  },
  statusDot: (connected) => ({
    width: 8, height: 8, borderRadius: '50%',
    background: connected ? '#4ade80' : '#fbbf24',
    boxShadow: `0 0 6px ${connected ? '#4ade80' : '#fbbf24'}`,
    flexShrink: 0,
  }),
  statusText: { color: '#9ca3af', fontSize: 12, marginRight: 4 },
  divider: { width: 1, height: 22, background: 'rgba(255,255,255,0.15)', margin: '0 4px' },
};
