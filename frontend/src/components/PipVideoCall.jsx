import { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, MicOff, Video, VideoOff, Minus, X } from 'lucide-react';
import useWebRTC, { PIP_EVENTS } from '../hooks/useWebRTC';

// Top: 56px = below the HUD top bar (48px) + 8px gap
const TOP = 80;
const PIP_Z_INDEX = 22000;
const PIP_BANNER_Z_INDEX = 22020;

function createCameraRequestId() {
  return `camreq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function useDraggable(isRight) {
  const initial = isRight ? { right: 16, top: TOP } : { left: 16, top: TOP };
  const [pos, setPos] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, ...initial });

  const onPointerDown = useCallback((event) => {
    if (event.target?.closest?.('button')) return;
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
  camOn: globalCamOn = true,
  restoreMediaNonce = 0,
  restoreMediaState = null,
  onMicStateChange,
  onCamStateChange,
  onControlsReady,
  onRestoreMediaApplied,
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
    mediaReady,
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
  const [isMobileViewport, setIsMobileViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [posLeft, onDragLeft] = useDraggable(false);
  const [posRight, onDragRight] = useDraggable(true);
  const [cameraRequestPending, setCameraRequestPending] = useState(null);
  const [incomingCameraRequest, setIncomingCameraRequest] = useState(null);
  const [cameraRequestFeedback, setCameraRequestFeedback] = useState(null);
  const didMountRef = useRef(false);
  const lastRestoreNonceRef = useRef(0);
  const micRestoreAfterMediaRef = useRef(null);
  const camOnRef = useRef(camOn);
  const roomIdRef = useRef(String(roomId || ''));

  useEffect(() => {
    camOnRef.current = camOn;
  }, [camOn]);

  useEffect(() => {
    roomIdRef.current = String(roomId || '');
  }, [roomId]);

  useEffect(() => {
    const updateViewport = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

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

  useEffect(() => {
    if (!mediaReady) return;
    if (!restoreMediaNonce) return;
    if (lastRestoreNonceRef.current === restoreMediaNonce) return;

    lastRestoreNonceRef.current = restoreMediaNonce;
    const targetMicOn =
      typeof restoreMediaState?.micOn === 'boolean'
        ? restoreMediaState.micOn
        : globalMicOn;
    const targetCamOn =
      typeof restoreMediaState?.camOn === 'boolean'
        ? restoreMediaState.camOn
        : globalCamOn;

    (async () => {
      const micResult = await setMicEnabled(targetMicOn)
        .then(() => ({ status: 'fulfilled' }))
        .catch((reason) => ({ status: 'rejected', reason }));
      const camResult = await setCamEnabled(targetCamOn)
        .then(() => ({ status: 'fulfilled' }))
        .catch((reason) => ({ status: 'rejected', reason }));

      if (micResult.status === 'rejected') {
        console.error('[PipVideoCall] mic restore failed', micResult.reason);
      }
      if (camResult.status === 'rejected') {
        console.error('[PipVideoCall] camera restore failed', camResult.reason);
      }
      onRestoreMediaApplied?.();
    })();
  }, [
    globalCamOn,
    globalMicOn,
    mediaReady,
    onRestoreMediaApplied,
    restoreMediaNonce,
    restoreMediaState,
    setCamEnabled,
    setMicEnabled,
  ]);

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

  function handleClose() {
    setCameraRequestPending(null);
    setIncomingCameraRequest(null);
    setCameraRequestFeedback(null);
    void setMicEnabled(false);
    void setCamEnabled(false);
    onMicStateChange?.(false);
    onCamStateChange?.(false);
    hangup();
    onClose?.();
  }

  if (minimized) {
    return (
      <>
        {requestBanner}
        <div
          className="border-4 border-ink rounded-sm shadow-neo bg-cloud"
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
            padding: '6px 10px',
            cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 9, fontWeight: 700, color: '#000', fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
            {camOn ? 'CAM' : 'OFF'}
          </span>
          <span style={{ color: '#000', fontSize: 9, fontWeight: 700, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
            {myName}
          </span>
        </div>

        <div
          className="border-4 border-ink rounded-sm shadow-neo bg-sky"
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
            padding: '6px 10px',
            cursor: 'pointer',
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 0,
              flexShrink: 0,
              background: connected ? '#4ade80' : '#fbbf24',
              boxShadow: '1px 1px 0 #000',
            }}
          />
          <span style={{ color: '#000', fontSize: 9, fontWeight: 700, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
            {partnerName}
          </span>
        </div>
      </>
    );
  }

  const boxWidth = isMobileViewport ? 152 : 220;
  const boxHeight = Math.round((boxWidth * 9) / 16);
  const ctrlBtnStyle = isMobileViewport
    ? {
        width: 28,
        height: 28,
        borderWidth: '3px',
        boxShadow: '0 5px 16px #30162522',
      }
    : null;
  const iconBtnStyle = isMobileViewport
    ? {
        width: 22,
        height: 22,
        borderWidth: '3px',
        boxShadow: '0 5px 16px #30162522',
      }
    : null;
  const primaryIconSize = isMobileViewport ? 13 : 18;
  const secondaryIconSize = isMobileViewport ? 11 : 16;

  const boxBase = {
    position: 'fixed',
    top: TOP,
    zIndex: PIP_Z_INDEX,
    width: boxWidth,
    borderRadius: 18,
    overflow: 'hidden',
    boxShadow: '0 5px 16px #30162522',
    background: '#FFFDF7',
    border: '1px solid #eadde1',
  };

  return (
    <>
      {requestBanner}
      <div
        style={{
          ...boxBase,
          left: posLeft.left,
          top: posLeft.top,
          borderColor: '#eadde1',
          cursor: 'grab',
        }}
        onMouseDown={onDragLeft}
        onTouchStart={onDragLeft}
      >
        <div style={{ position: 'relative', width: boxWidth, height: boxHeight }}>
          <div style={styles.videoTag}>You</div>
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
              borderBottom: '1px solid #eadde1',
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
          {(!camOn || !effectiveMicOn) && (
            <div style={styles.statusBadges}>
              {!camOn && (
                <div style={styles.camOffBadge}>
                  <VideoOff size={14} />
                </div>
              )}
              {!effectiveMicOn && (
                <div style={styles.mutedBadge}>
                  <MicOff size={14} />
                </div>
              )}
            </div>
          )}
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
              ...ctrlBtnStyle,
              ...(mediaPlaying ? { opacity: 0.6, cursor: 'not-allowed' } : {}),
            }}
          >
            {effectiveMicOn ? <Mic size={primaryIconSize} /> : <MicOff size={primaryIconSize} />}
          </button>
          <button
            onClick={handleCamToggle}
            className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
            title={camOn ? 'Cam off' : 'Cam on'}
            style={{ ...styles.ctrlBtn(camOn), ...ctrlBtnStyle }}
          >
            {camOn ? <Video size={primaryIconSize} /> : <VideoOff size={primaryIconSize} />}
          </button>
          <div style={{ flex: 1 }} />
          <button
            onClick={() => setMinimized(true)}
            className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
            title="Minimize"
            style={{ ...styles.iconBtn, ...iconBtnStyle }}
          >
            <Minus size={secondaryIconSize} />
          </button>
          <button
            onClick={handleClose}
            className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
            title="End call"
            style={{ ...styles.iconBtn, ...iconBtnStyle, color: '#000', background: '#FCA5A5' }}
          >
            <X size={secondaryIconSize} />
          </button>
        </div>
      </div>

      <div
        style={{
          ...boxBase,
          right: posRight.right,
          top: posRight.top,
          left: 'auto',
          borderColor: '#eadde1',
          cursor: 'grab',
        }}
        onMouseDown={onDragRight}
        onTouchStart={onDragRight}
      >
        <div style={{ position: 'relative', width: boxWidth, height: boxHeight }}>
          <div style={styles.videoTag}>Partner</div>
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              borderBottom: '1px solid #eadde1',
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
                  borderRadius: 2,
                  border: '1px solid #eadde1',
                  background: '#ffb4c6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 16,
                  fontWeight: 700,
                  color: '#000',
                }}
              >
                {partnerName[0]?.toUpperCase()}
              </div>
              <span style={{ color: '#6b7280', fontSize: 10 }}>Camera off</span>
            </div>
          )}
          <div
            style={{
              position: 'absolute',
              top: 7,
              right: 8,
              width: 8,
              height: 8,
              borderRadius: 0,
              background: connected ? '#4ade80' : '#fbbf24',
              boxShadow: '1px 1px 0 #000',
            }}
          />
          {connected && (!remoteCamOn || !remoteMicOn) && (
            <div style={styles.statusBadges}>
              {!remoteCamOn && (
                <div style={styles.camOffBadge}>
                  <VideoOff size={14} />
                </div>
              )}
              {!remoteMicOn && (
                <div style={styles.mutedBadge}>
                  <MicOff size={14} />
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ ...styles.controls, justifyContent: 'flex-end' }}>
          <span style={{ color: '#000', fontSize: 12, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
            {connected ? 'Connected' : 'Waiting'}
          </span>
        </div>
      </div>
    </>
  );
}

const styles = {
  videoTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    zIndex: 2,
    background: 'rgba(15, 23, 42, 0.82)',
    border: '1px solid #eadde1',
    color: '#fff',
    fontSize: 8,
    fontWeight: 700,
    padding: '2px 6px',
    borderRadius: 2,
    fontFamily: "'Space Grotesk', system-ui, sans-serif",
    boxShadow: '0 5px 16px #30162522',
  },
  statusBadges: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    zIndex: 2,
  },
  camOffBadge: {
    width: 24,
    height: 24,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(15, 23, 42, 0.82)',
    border: '1px solid #eadde1',
    color: '#fff',
    borderRadius: 2,
    boxShadow: '0 5px 16px #30162522',
  },
  mutedBadge: {
    width: 24,
    height: 24,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(185, 28, 28, 0.88)',
    border: '1px solid #eadde1',
    color: '#fff',
    borderRadius: 2,
    boxShadow: '0 5px 16px #30162522',
  },
  requestBanner: {
    position: 'fixed',
    top: TOP + 8,
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: PIP_BANNER_Z_INDEX,
    width: 'min(320px, calc(100vw - 32px))',
    padding: '10px 12px',
    borderRadius: 2,
    border: '1px solid #eadde1',
    background: '#FFFDF7',
    boxShadow: '0 5px 16px #30162522',
  },
  requestTitle: {
    color: '#000',
    fontSize: 10,
    fontWeight: 700,
    marginBottom: 6,
    fontFamily: "'Space Grotesk', system-ui, sans-serif",
  },
  requestText: {
    color: '#000',
    fontSize: 11,
    lineHeight: 1.45,
    fontFamily: "'Space Grotesk', system-ui, sans-serif",
  },
  requestActions: {
    display: 'flex',
    gap: 8,
    marginTop: 10,
  },
  acceptBtn: {
    flex: 1,
    border: '1px solid #eadde1',
    background: '#ffb4c6',
    color: '#000',
    borderRadius: 2,
    padding: '8px 10px',
    fontSize: 9,
    fontWeight: 700,
    cursor: 'pointer',
    fontFamily: "'Space Grotesk', system-ui, sans-serif",
    boxShadow: '0 5px 16px #30162522',
  },
  declineBtn: {
    flex: 1,
    border: '1px solid #eadde1',
    background: '#FCA5A5',
    color: '#000',
    borderRadius: 2,
    padding: '8px 10px',
    fontSize: 9,
    fontWeight: 700,
    cursor: 'pointer',
    fontFamily: "'Space Grotesk', system-ui, sans-serif",
    boxShadow: '0 5px 16px #30162522',
  },
  pendingBadge: {
    position: 'absolute',
    top: 6,
    right: 8,
    background: '#ffe5eb',
    color: '#000',
    fontSize: 8,
    fontWeight: 700,
    padding: '3px 6px',
    borderRadius: 2,
    border: '1px solid #eadde1',
    fontFamily: "'Space Grotesk', system-ui, sans-serif",
  },
  controls: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '8px 8px',
    borderTop: '1px solid #eadde1',
    background: '#FFFDF7',
  },
  ctrlBtn: (active) => ({
    width: 38,
    height: 38,
    background: active ? '#ffb4c6' : '#ffe5eb',
    border: '1px solid #eadde1',
    borderRadius: 2,
    color: '#000',
    fontSize: 13,
    padding: 0,
    cursor: 'pointer',
    lineHeight: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 5px 16px #30162522',
    transition: 'all 120ms ease',
  }),
  iconBtn: {
    background: '#ffe5eb',
    border: '1px solid #eadde1',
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
    boxShadow: '0 5px 16px #30162522',
    transition: 'all 120ms ease',
  },
};

