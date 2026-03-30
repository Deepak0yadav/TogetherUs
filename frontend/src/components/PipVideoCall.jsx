import { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, MicOff, Video, VideoOff, Minus, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import useWebRTC, { PIP_EVENTS } from '../hooks/useWebRTC';

// Top: 56px = below the HUD top bar (48px) + 8px gap
const TOP = 56;
const PIP_Z_INDEX = 1200;

function createCameraRequestId() {
  return `camreq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function useDraggable(isRight) {
  const initial = isRight ? { right: 16, top: TOP } : { left: 16, top: TOP };
  const [pos, setPos] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, ...initial });

  const onPointerDown = useCallback((event) => {
    event.preventDefault();
    const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0;
    const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? 0;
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
    if (!dragging) return undefined;

    const getCoords = (event) => ({
      x: event.clientX ?? event.touches?.[0]?.clientX ?? 0,
      y: event.clientY ?? event.touches?.[0]?.clientY ?? 0,
    });

    const onMove = (event) => {
      const { x, y } = getCoords(event);
      const dx = x - startRef.current.x;
      const dy = y - startRef.current.y;

      if (isRight) {
        setPos({
          right: Math.max(0, (startRef.current.right ?? 16) - dx),
          top: Math.max(TOP, (startRef.current.top ?? TOP) + dy),
        });
        return;
      }

      setPos({
        left: Math.max(0, (startRef.current.left ?? 16) + dx),
        top: Math.max(TOP, (startRef.current.top ?? TOP) + dy),
      });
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
  camOn: _globalCamOn = true,
  onMicStateChange,
  onCamStateChange,
  onControlsReady,
}) {
  const previousGlobalMicRef = useRef(globalMicOn);
  const {
    localVideoRef,
    remoteVideoRef,
    connected,
    micOn,
    camOn,
    remoteMicOn,
    remoteCamOn,
    toggleMic,
    setMicEnabled,
    setCamEnabled,
    hangup,
  } = useWebRTC({
    socket,
    roomId,
    events: PIP_EVENTS,
    initialMicOn: true,
    // Mini-screen calls should never auto-activate camera from stale app state.
    initialCamOn: false,
    onMicStateChange,
    onCamStateChange,
    debugLabel: 'pip-call',
    restartOnRemoteHangup: false,
  });

  const [minimized, setMinimized] = useState(false);
  const [posLeft, onDragLeft] = useDraggable(false);
  const [posRight, onDragRight] = useDraggable(true);
  const [cameraRequestPending, setCameraRequestPending] = useState(null);
  const [incomingCameraRequest, setIncomingCameraRequest] = useState(null);
  const [cameraRequestFeedback, setCameraRequestFeedback] = useState(null);
  const [mediaPlaybackNotice, setMediaPlaybackNotice] = useState(null);
  const [portalTarget, setPortalTarget] = useState(() => {
    if (typeof document === 'undefined') return null;
    return document.body;
  });
  const didMountRef = useRef(false);
  const micRestoreAfterMediaRef = useRef(null);
  const prevMediaPlayingRef = useRef(mediaPlaying);
  const camOnRef = useRef(camOn);
  const roomIdRef = useRef(String(roomId || ''));

  useEffect(() => {
    camOnRef.current = camOn;
  }, [camOn]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const updatePortalTarget = () => {
      setPortalTarget(document.fullscreenElement || document.body);
    };

    updatePortalTarget();
    document.addEventListener('fullscreenchange', updatePortalTarget);
    return () => {
      document.removeEventListener('fullscreenchange', updatePortalTarget);
    };
  }, []);

  useEffect(() => {
    roomIdRef.current = String(roomId || '');
  }, [roomId]);

  useEffect(() => {
    if (!didMountRef.current) return;
    if (previousGlobalMicRef.current === globalMicOn) return;
    previousGlobalMicRef.current = globalMicOn;
    setMicEnabled(globalMicOn);
  }, [globalMicOn, setMicEnabled]);

  useEffect(() => {
    previousGlobalMicRef.current = globalMicOn;
    didMountRef.current = true;
  }, [globalMicOn]);

  const effectiveMicOn = mediaPlaying ? false : micOn;

  const emitCameraRequestResponse = useCallback((requestId, accepted) => {
    if (!socket || !requestId) return;

    socket.emit(PIP_EVENTS.cameraRequestResponse, {
      requestId,
      accepted,
      responderName: myName,
      roomId: roomIdRef.current,
    });
  }, [myName, socket]);

  const isLocalCameraActive = useCallback(() => {
    const localStream = localVideoRef.current?.srcObject;
    const localTrack = localStream?.getVideoTracks?.()?.[0] || null;

    return Boolean(
      localTrack &&
      localTrack.readyState !== 'ended' &&
      localTrack.enabled !== false
    );
  }, []);

  const requestPartnerCamera = useCallback(() => {
    if (!socket || !connected || remoteCamOn) return;

    const requestId = createCameraRequestId();
    setCameraRequestPending({
      requestId,
      requestedName: partnerName,
    });
    setCameraRequestFeedback(null);
    socket.emit(PIP_EVENTS.cameraRequest, {
      requestId,
      requesterName: myName,
      roomId: roomIdRef.current,
    });

    console.log('[pip-call][camera-request] sent', {
      requestId,
      requesterName: myName,
      roomId: roomIdRef.current,
    });
  }, [connected, myName, partnerName, remoteCamOn, socket]);

  const setCamEnabledWithConsent = useCallback(async (enabled) => {
    const shouldEnable = Boolean(enabled);

    if (!shouldEnable) {
      setCameraRequestPending(null);
      setCameraRequestFeedback(null);
      await setCamEnabled(false);
      return;
    }

    await setCamEnabled(true);
    if (!isLocalCameraActive()) {
      console.warn('[pip-call][camera-request] local camera did not start after enable');
      return;
    }

    requestPartnerCamera();
  }, [isLocalCameraActive, requestPartnerCamera, setCamEnabled]);

  const handleCamToggle = useCallback(async () => {
    await setCamEnabledWithConsent(!camOn);
  }, [camOn, setCamEnabledWithConsent]);

  const respondToCameraRequest = useCallback(async (accepted) => {
    if (!incomingCameraRequest) return;

    let finalAccepted = Boolean(accepted);
    if (finalAccepted) {
      await setCamEnabled(true);
      finalAccepted = isLocalCameraActive();
    }

    emitCameraRequestResponse(incomingCameraRequest.requestId, finalAccepted);
    setIncomingCameraRequest(null);

    console.log('[pip-call][camera-request] responded', {
      requestId: incomingCameraRequest.requestId,
      accepted: finalAccepted,
      requesterName: incomingCameraRequest.requesterName,
    });

    if (accepted && !finalAccepted) {
      setCameraRequestFeedback({
        tone: 'error',
        message: 'Camera stayed off. Check permissions and try again.',
      });
    }
  }, [
    emitCameraRequestResponse,
    incomingCameraRequest,
    isLocalCameraActive,
    setCamEnabled,
  ]);

  useEffect(() => {
    onControlsReady?.({
      toggleMic,
      toggleCam: handleCamToggle,
      setMicEnabled,
      setCamEnabled: setCamEnabledWithConsent,
    });
    return () => onControlsReady?.(null);
  }, [
    handleCamToggle,
    onControlsReady,
    setCamEnabledWithConsent,
    setMicEnabled,
    toggleMic,
  ]);

  // Auto-mute mic when media (movie/music/game) is playing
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
    const element = remoteVideoRef.current;
    if (element) element.volume = mediaPlaying ? 0.35 : 1;
  }, [mediaPlaying, remoteVideoRef]);

  useEffect(() => {
    if (!didMountRef.current) {
      prevMediaPlayingRef.current = mediaPlaying;
      return;
    }

    const wasPlaying = prevMediaPlayingRef.current;
    if (wasPlaying === mediaPlaying) return;
    prevMediaPlayingRef.current = mediaPlaying;

    if (mediaPlaying) {
      setMediaPlaybackNotice({
        tone: 'warn',
        message: 'Media is playing. Mic muted automatically.',
      });
      return;
    }

    setMediaPlaybackNotice({
      tone: 'info',
      message: 'Media paused. You can unmute your mic.',
    });
  }, [mediaPlaying]);

  useEffect(() => {
    if (!mediaPlaybackNotice) return undefined;
    const timer = window.setTimeout(() => {
      setMediaPlaybackNotice(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [mediaPlaybackNotice]);

  useEffect(() => {
    if (!cameraRequestFeedback) return undefined;

    const timer = window.setTimeout(() => {
      setCameraRequestFeedback(null);
    }, 3200);

    return () => window.clearTimeout(timer);
  }, [cameraRequestFeedback]);

  useEffect(() => {
    if (!socket) return undefined;

    const onCameraRequest = ({ requestId, requesterName }) => {
      if (!requestId) return;

      if (camOnRef.current) {
        emitCameraRequestResponse(requestId, true);
        console.log('[pip-call][camera-request] auto-accepted because camera is already on', {
          requestId,
          requesterName,
        });
        return;
      }

      console.log('[pip-call][camera-request] received', {
        requestId,
        requesterName,
      });

      setIncomingCameraRequest({
        requestId,
        requesterName: requesterName || partnerName,
      });
      setCameraRequestFeedback(null);
    };

    const onCameraRequestResponse = ({
      requestId,
      accepted,
      responderName,
    }) => {
      if (!requestId) return;

      console.log('[pip-call][camera-request] response received', {
        requestId,
        accepted,
        responderName,
      });

      setCameraRequestPending((current) => {
        if (!current || current.requestId !== requestId) {
          return current;
        }
        return null;
      });

      setCameraRequestFeedback({
        tone: accepted ? 'success' : 'neutral',
        message: accepted
          ? `${responderName || partnerName} turned on their camera.`
          : `${responderName || partnerName} kept their camera off.`,
      });
    };

    socket.on(PIP_EVENTS.cameraRequest, onCameraRequest);
    socket.on(PIP_EVENTS.cameraRequestResponse, onCameraRequestResponse);

    return () => {
      socket.off(PIP_EVENTS.cameraRequest, onCameraRequest);
      socket.off(PIP_EVENTS.cameraRequestResponse, onCameraRequestResponse);
    };
  }, [emitCameraRequestResponse, partnerName, socket]);

  useEffect(() => {
    if (!incomingCameraRequest || !camOn) return;

    emitCameraRequestResponse(incomingCameraRequest.requestId, true);
    setIncomingCameraRequest(null);

    console.log('[pip-call][camera-request] accepted after local camera turned on', {
      requestId: incomingCameraRequest.requestId,
    });
  }, [camOn, emitCameraRequestResponse, incomingCameraRequest]);

  useEffect(() => {
    if (!remoteCamOn) return;
    setCameraRequestPending(null);
  }, [remoteCamOn]);

  const requestBanner = incomingCameraRequest ? (
    <div style={styles.requestBanner}>
      <div style={styles.requestTitle}>Camera request</div>
      <div style={styles.requestText}>
        {incomingCameraRequest.requesterName || partnerName} is requesting you
        to turn on your camera.
      </div>
      <div style={styles.requestActions}>
        <button
          onClick={() => respondToCameraRequest(true)}
          style={styles.acceptBtn}
        >
          Accept
        </button>
        <button
          onClick={() => respondToCameraRequest(false)}
          style={styles.declineBtn}
        >
          Decline
        </button>
      </div>
    </div>
  ) : cameraRequestPending ? (
    <div
      style={{
        ...styles.requestBanner,
        borderColor: 'rgba(56,189,248,0.35)',
      }}
    >
      <div style={styles.requestTitle}>Request pending</div>
      <div style={styles.requestText}>
        Waiting for {cameraRequestPending.requestedName || partnerName} to
        respond.
      </div>
    </div>
  ) : cameraRequestFeedback ? (
    <div
      style={{
        ...styles.requestBanner,
        borderColor:
          cameraRequestFeedback.tone === 'success'
            ? 'rgba(74,222,128,0.35)'
            : cameraRequestFeedback.tone === 'error'
              ? 'rgba(248,113,113,0.35)'
              : 'rgba(148,163,184,0.28)',
      }}
    >
      <div style={styles.requestText}>{cameraRequestFeedback.message}</div>
    </div>
  ) : null;

    const mediaBanner = mediaPlaybackNotice ? (
      <div
        style={{
          ...styles.mediaBanner,
          background:
            mediaPlaybackNotice.tone === 'warn' ? '#FFD12B' : '#DBEAFE',
          color:
            mediaPlaybackNotice.tone === 'warn'
              ? '#111827'
              : '#1e3a8a',
        }}
      >
        {mediaPlaybackNotice.message}
      </div>
    ) : null;

  function handleClose() {
    setCameraRequestPending(null);
    setIncomingCameraRequest(null);
    setCameraRequestFeedback(null);
    hangup();
    onClose?.();
  }

  if (minimized) {
    return (
      <>
        {requestBanner}
        <div
          onClick={() => setMinimized(false)}
          title="Expand video"
          style={{
            position: 'fixed',
            top: TOP,
            left: 16,
            zIndex: 620,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: '#FFFDF7',
            border: '4px solid #000',
            borderRadius: 2,
            padding: '6px 10px',
            cursor: 'pointer',
            boxShadow: '4px 4px 0px 0px #000',
          }}
        >
          <span style={{ fontSize: 9, fontWeight: 700, color: '#000', fontFamily: "'Press Start 2P', cursive" }}>
            {camOn ? 'CAM' : 'OFF'}
          </span>
          <span style={{ color: '#000', fontSize: 9, fontWeight: 700, fontFamily: "'Press Start 2P', cursive" }}>
            {myName}
          </span>
        </div>

        <div
          onClick={() => setMinimized(false)}
          title="Expand video"
          style={{
            position: 'fixed',
            top: TOP,
            right: 16,
            zIndex: 620,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: '#DBEAFE',
            border: '4px solid #000',
            borderRadius: 2,
            padding: '6px 10px',
            cursor: 'pointer',
            boxShadow: '4px 4px 0px 0px #000',
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 0,
              flexShrink: 0,
              background: connected ? '#4ade80' : '#fbbf24',
              boxShadow: '1px 1px 0px #000',
            }}
          />
          <span style={{ color: '#000', fontSize: 9, fontWeight: 700, fontFamily: "'Press Start 2P', cursive" }}>
            {partnerName}
          </span>
        </div>
      </>
    );
  }

  const boxWidth = 220;
  const boxHeight = Math.round((boxWidth * 9) / 16);

  const boxBase = {
    position: 'fixed',
    top: TOP,
    zIndex: PIP_Z_INDEX,
    width: boxWidth,
    borderRadius: 2,
    overflow: 'hidden',
    boxShadow: '6px 6px 0px 0px #000',
    background: '#FFFDF7',
    border: '4px solid #000',
  };

  const dragHandleStyle = {
    height: 18,
    background: '#DBEAFE',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'grab',
    borderBottom: '4px solid #000',
    flexShrink: 0,
  };

  const pipContent = minimized ? (
    <>
      {requestBanner}
      {mediaBanner}
      <div
        onClick={() => setMinimized(false)}
        title="Expand video"
        style={{
          position: 'fixed',
          top: TOP,
          left: 16,
          zIndex: PIP_Z_INDEX,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(10,10,22,0.92)',
          border: '1px solid rgba(74,222,128,0.4)',
          borderRadius: 20,
          padding: '5px 12px',
          cursor: 'pointer',
          backdropFilter: 'blur(12px)',
          boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 700, color: '#e8e8f0' }}>
          {camOn ? 'CAM' : 'OFF'}
        </span>
        <span style={{ color: '#e8e8f0', fontSize: 11, fontWeight: 600 }}>
          {myName}
        </span>
      </div>

      <div
        onClick={() => setMinimized(false)}
        title="Expand video"
        style={{
          position: 'fixed',
          top: TOP,
          right: 16,
          zIndex: PIP_Z_INDEX,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(10,10,22,0.92)',
          border: `1px solid ${connected ? 'rgba(139,92,246,0.5)' : 'rgba(251,191,36,0.4)'}`,
          borderRadius: 20,
          padding: '5px 12px',
          cursor: 'pointer',
          backdropFilter: 'blur(12px)',
          boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            flexShrink: 0,
            background: connected ? '#4ade80' : '#fbbf24',
            boxShadow: `0 0 5px ${connected ? '#4ade80' : '#fbbf24'}`,
          }}
        />
        <span style={{ color: '#e8e8f0', fontSize: 11, fontWeight: 600 }}>
          {partnerName}
        </span>
      </div>
    </>
  ) : (
    <>
      {requestBanner}
      {mediaBanner}
      <div
        style={{
          ...boxBase,
          left: posLeft.left,
          top: posLeft.top,
          borderColor: '#000',
        }}
      >
        <div
          style={{ ...dragHandleStyle, userSelect: 'none' }}
          onMouseDown={onDragLeft}
          onTouchStart={onDragLeft}
          title="Drag to move"
        >
          <span style={{ fontSize: 10, color: '#000', fontFamily: "'Press Start 2P', cursive" }}>
            ::
          </span>
        </div>

        <div style={{ position: 'relative', width: boxWidth, height: boxHeight }}>
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              borderBottom: '4px solid #000',
            }}
          />
          {!camOn && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: '#0a0a18',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                color: '#94a3b8',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              <span style={{ fontSize: 20 }}>CAM</span>
              <span>Camera off</span>
            </div>
          )}
          <div style={styles.nameTag}>
            {myName} <span style={{ opacity: 0.6, fontSize: 9 }}>(you)</span>
          </div>
          {mediaPlaying && (
            <div
              style={{
                position: 'absolute',
                top: 6,
                left: 8,
                background: 'rgba(245,158,11,0.9)',
                color: '#1a1a2e',
                fontSize: 9,
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 6,
              }}
            >
              Mic off - media playing
            </div>
          )}
          {cameraRequestPending && (
            <div style={styles.pendingBadge}>Request pending</div>
          )}
        </div>

        <div style={styles.controls}>
          <button
            onClick={mediaPlaying ? undefined : toggleMic}
            className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
            title={
              mediaPlaying
                ? 'Mic muted while media is playing'
                : micOn
                  ? 'Mute'
                  : 'Unmute'
            }
            style={{
              ...styles.ctrlBtn(effectiveMicOn),
              ...(mediaPlaying ? { opacity: 0.6, cursor: 'not-allowed' } : {}),
            }}
          >
            {effectiveMicOn ? <Mic size={18} /> : <MicOff size={18} />}
          </button>
          <button
            onClick={handleCamToggle}
            className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
            title={camOn ? 'Cam off' : 'Cam on'}
            style={styles.ctrlBtn(camOn)}
          >
            {camOn ? <Video size={18} /> : <VideoOff size={18} />}
          </button>
          <div style={{ flex: 1 }} />
          <button
            onClick={() => setMinimized(true)}
            className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
            title="Minimize"
            style={styles.iconBtn}
          >
            <Minus size={16} />
          </button>
          <button
            onClick={handleClose}
            className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
            title="End call"
            style={{ ...styles.iconBtn, color: '#000', background: '#FCA5A5' }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div
        style={{
          ...boxBase,
          right: posRight.right,
          top: posRight.top,
          left: 'auto',
          borderColor: '#000',
        }}
      >
        <div
          style={{ ...dragHandleStyle, userSelect: 'none' }}
          onMouseDown={onDragRight}
          onTouchStart={onDragRight}
          title="Drag to move"
        >
          <span style={{ fontSize: 10, color: '#000', fontFamily: "'Press Start 2P', cursive" }}>
            ::
          </span>
        </div>

        <div style={{ position: 'relative', width: boxWidth, height: boxHeight }}>
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              borderBottom: '4px solid #000',
            }}
          />
          {!connected && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: '#0a0a18',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <span style={{ color: '#6b7280', fontSize: 11 }}>Waiting...</span>
            </div>
          )}
          {connected && !remoteCamOn && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: '#0a0a18',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #7c3aed, #14b8a6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 16,
                  fontWeight: 700,
                  color: '#fff',
                }}
              >
                {partnerName[0]?.toUpperCase()}
              </div>
              <span style={{ color: '#6b7280', fontSize: 10 }}>Camera off</span>
            </div>
          )}
          {connected && !remoteMicOn && (
            <div
              style={{
                position: 'absolute',
                top: 6,
                left: 8,
                background: 'rgba(239,68,68,0.85)',
                color: '#fff',
                fontSize: 9,
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                gap: 3,
              }}
            >
              Muted
            </div>
          )}
          <div
            style={{
              position: 'absolute',
              top: 7,
              right: 8,
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: connected ? '#4ade80' : '#fbbf24',
              boxShadow: `0 0 6px ${connected ? '#4ade80' : '#fbbf24'}`,
            }}
          />
          <div style={styles.nameTag}>{partnerName}</div>
        </div>

        <div style={{ ...styles.controls, justifyContent: 'flex-end' }}>
          <span style={{ color: '#000', fontSize: 12, fontFamily: "'VT323', monospace" }}>
            {connected ? 'Connected' : 'Waiting'}
          </span>
        </div>
      </div>
    </>
  );

  if (!portalTarget) return null;
  return createPortal(pipContent, portalTarget);
}

const styles = {
  nameTag: {
    position: 'absolute',
    bottom: 6,
    left: 8,
    background: '#FACC15',
    border: '3px solid #000',
    color: '#000',
    fontSize: 9,
    fontWeight: 700,
    padding: '4px 8px',
    borderRadius: 2,
    fontFamily: "'Press Start 2P', cursive",
    boxShadow: '2px 2px 0px 0px #000',
  },
  requestBanner: {
    position: 'fixed',
    top: TOP + 8,
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: PIP_Z_INDEX + 20,
    width: 'min(320px, calc(100vw - 32px))',
    padding: '12px 14px',
    borderRadius: 14,
    border: '1px solid rgba(255,255,255,0.14)',
    background: 'rgba(10,10,22,0.95)',
    boxShadow: '0 12px 28px rgba(0,0,0,0.45)',
    backdropFilter: 'blur(14px)',
  },
  mediaBanner: {
    position: 'fixed',
    top: TOP + 62,
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: PIP_Z_INDEX + 10,
    width: 'min(520px, calc(100vw - 24px))',
    padding: '8px 10px',
    borderRadius: 0,
    border: '3px solid #000',
    boxShadow: '4px 4px 0 rgba(0,0,0,0.9)',
    fontFamily: "'Press Start 2P', monospace",
    fontSize: 7,
    fontWeight: 700,
    lineHeight: 1.2,
    letterSpacing: 0,
    textAlign: 'center',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  requestTitle: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: 700,
    marginBottom: 6,
  },
  requestText: {
    color: '#cbd5e1',
    fontSize: 12,
    lineHeight: 1.45,
  },
  requestActions: {
    display: 'flex',
    gap: 8,
    marginTop: 10,
  },
  acceptBtn: {
    flex: 1,
    border: '1px solid rgba(74,222,128,0.35)',
    background: 'rgba(34,197,94,0.16)',
    color: '#dcfce7',
    borderRadius: 9,
    padding: '8px 10px',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  declineBtn: {
    flex: 1,
    border: '1px solid rgba(248,113,113,0.35)',
    background: 'rgba(239,68,68,0.14)',
    color: '#fecaca',
    borderRadius: 9,
    padding: '8px 10px',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  },
  pendingBadge: {
    position: 'absolute',
    top: 6,
    right: 8,
    background: 'rgba(56,189,248,0.88)',
    color: '#082f49',
    fontSize: 9,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 6,
  },
  controls: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 8px',
    borderTop: '4px solid #000',
    background: '#FFFDF7',
  },
  ctrlBtn: (active) => ({
    width: 38,
    height: 38,
    background: active ? '#FACC15' : '#DBEAFE',
    border: '4px solid #000',
    borderRadius: 2,
    color: '#000',
    fontSize: 13,
    padding: 0,
    cursor: 'pointer',
    lineHeight: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '3px 3px 0px 0px #000',
    transition: 'all 120ms ease',
  }),
  iconBtn: {
    background: '#DBEAFE',
    border: '4px solid #000',
    borderRadius: 2,
    color: '#000',
    fontSize: 11,
    width: 32,
    height: 32,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    boxShadow: '3px 3px 0px 0px #000',
    transition: 'all 120ms ease',
  },
};