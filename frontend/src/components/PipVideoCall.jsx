import { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, MicOff, Video, VideoOff, Minus, X, PhoneOff, Phone } from 'lucide-react';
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
    startRef.current = { x: clientX, y: clientY, left: pos.left, right: pos.right, top: pos.top };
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
        setPos({ right: Math.max(0, (startRef.current.right ?? 16) - dx), top: Math.max(TOP, (startRef.current.top ?? TOP) + dy) });
        return;
      }
      setPos({ left: Math.max(0, (startRef.current.left ?? 16) + dx), top: Math.max(TOP, (startRef.current.top ?? TOP) + dy) });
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

function useMovableMobilePip(initial = { right: 14, bottom: 122 }) {
  const [pos, setPos] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, ...initial });

  const onPointerDown = useCallback((event) => {
    if (event.target.closest('button')) return;
    event.preventDefault();
    const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0;
    const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? 0;
    startRef.current = {
      x: clientX,
      y: clientY,
      right: pos.right ?? initial.right ?? 14,
      bottom: pos.bottom ?? initial.bottom ?? 122,
    };
    setDragging(true);
  }, [initial.bottom, initial.right, pos.bottom, pos.right]);

  useEffect(() => {
    if (!dragging) return undefined;
    const getCoords = (event) => ({
      x: event.clientX ?? event.touches?.[0]?.clientX ?? 0,
      y: event.clientY ?? event.touches?.[0]?.clientY ?? 0,
    });
    const onMove = (event) => {
      event.preventDefault();
      const { x, y } = getCoords(event);
      const dx = x - startRef.current.x;
      const dy = y - startRef.current.y;
      setPos({
        right: Math.max(8, startRef.current.right - dx),
        bottom: Math.max(98, startRef.current.bottom - dy),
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
  }, [dragging]);

  return { pos, dragging, onPointerDown };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mobile Full-Screen Call UI
// ─────────────────────────────────────────────────────────────────────────────
function MobileFullScreenCall({
  localVideoRef,
  remoteVideoRef,
  remoteAudioRef,
  connected,
  micOn,
  camOn,
  remoteMicOn,
  remoteCamOn,
  myName,
  partnerName,
  mediaPlaying,
  onToggleMic,
  onToggleCam,
  onClose,
  minimized,
  onMinimize,
}) {
  const effectiveMicOn = mediaPlaying ? false : micOn;

  if (minimized) {
    return (
      <div
        onClick={onMinimize}
        style={{
          position: 'fixed',
          bottom: 100,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: PIP_Z_INDEX,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: '#000',
          border: '3px solid #4ade80',
          borderRadius: 30,
          padding: '10px 18px',
          cursor: 'pointer',
          boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
          pointerEvents: 'auto',
        }}
      >
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: connected ? '#4ade80' : '#fbbf24', flexShrink: 0, boxShadow: `0 0 8px ${connected ? '#4ade80' : '#fbbf24'}` }} />
        <span style={{ color: '#fff', fontSize: 13, fontWeight: 700 }}>Tap to expand call</span>
        <Phone size={16} color="#4ade80" />
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: PIP_Z_INDEX,
        background: '#0a0a0a',
        display: 'flex',
        flexDirection: 'column',
        pointerEvents: 'auto',
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Remote video — fills most of screen */}
      <div style={{ position: 'relative', flex: 1, background: '#111', overflow: 'hidden' }}>
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          // NOT muted — audio plays through here, exactly like GardenVideoCall on PC
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />

        {/* Real DOM audio element as fallback for browsers that separate video/audio */}
        <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

        {/* Waiting / camera off overlay */}
        {(!connected || !remoteCamOn) && (
          <div style={{
            position: 'absolute', inset: 0, background: '#111',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14,
          }}>
            <div style={{
              width: 72, height: 72, borderRadius: '50%', background: 'linear-gradient(135deg,#7c3aed,#14b8a6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 800, color: '#fff',
            }}>
              {(partnerName?.[0] || '?').toUpperCase()}
            </div>
            <span style={{ color: '#94a3b8', fontSize: 16, fontWeight: 600 }}>
              {!connected ? `Waiting for ${partnerName}…` : `${partnerName}'s camera is off`}
            </span>
          </div>
        )}

        {/* Partner name tag */}
        <div style={{
          position: 'absolute', top: 14, left: 14,
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
          border: '1px solid rgba(255,255,255,0.15)', borderRadius: 8,
          padding: '4px 12px', color: '#fff', fontSize: 13, fontWeight: 700,
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: connected ? '#4ade80' : '#fbbf24', flexShrink: 0 }} />
          {partnerName}
          {!remoteMicOn && connected && (
            <MicOff size={12} color="#f87171" style={{ marginLeft: 4 }} />
          )}
        </div>
      </div>

      {/* Local video — small self-view at bottom */}
      <div style={{ position: 'relative', height: 130, background: '#1a1a1a', borderTop: '2px solid #222', overflow: 'hidden' }}>
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scaleX(-1)' }}
        />
        {!camOn && (
          <div style={{
            position: 'absolute', inset: 0, background: '#1a1a1a',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 6,
          }}>
            <VideoOff size={24} color="#475569" />
            <span style={{ color: '#475569', fontSize: 11 }}>Camera off</span>
          </div>
        )}
        <div style={{
          position: 'absolute', bottom: 6, left: 10,
          background: 'rgba(0,0,0,0.55)', borderRadius: 6, padding: '2px 8px',
          color: '#fff', fontSize: 11, fontWeight: 600,
        }}>
          {myName} (you)
        </div>
        {mediaPlaying && (
          <div style={{
            position: 'absolute', top: 6, right: 8,
            background: 'rgba(245,158,11,0.9)', borderRadius: 6, padding: '2px 8px',
            color: '#111', fontSize: 10, fontWeight: 700,
          }}>
            Mic off – media playing
          </div>
        )}
      </div>

      {/* Controls bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: 20, padding: '16px 20px 28px',
        background: '#0d0d0d', borderTop: '1px solid #1e1e1e',
      }}>
        {/* Mic */}
        <button
          onClick={mediaPlaying ? undefined : onToggleMic}
          onTouchEnd={(e) => { e.preventDefault(); if (!mediaPlaying) onToggleMic(); }}
          style={{
            width: 60, height: 60, borderRadius: '50%', border: 'none', cursor: mediaPlaying ? 'not-allowed' : 'pointer',
            background: effectiveMicOn ? '#22c55e' : '#374151',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: effectiveMicOn ? '0 0 16px rgba(34,197,94,0.4)' : 'none',
            opacity: mediaPlaying ? 0.5 : 1,
          }}
          title={mediaPlaying ? 'Mic muted while media plays' : effectiveMicOn ? 'Mute' : 'Unmute'}
        >
          {effectiveMicOn ? <Mic size={24} color="#fff" /> : <MicOff size={24} color="#fff" />}
        </button>

        {/* End call */}
        <button
          onClick={onClose}
          onTouchEnd={(e) => { e.preventDefault(); onClose(); }}
          style={{
            width: 72, height: 72, borderRadius: '50%', border: 'none', cursor: 'pointer',
            background: '#ef4444',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 20px rgba(239,68,68,0.5)',
          }}
          title="End call"
        >
          <PhoneOff size={28} color="#fff" />
        </button>

        {/* Camera */}
        <button
          onClick={onToggleCam}
          onTouchEnd={(e) => { e.preventDefault(); onToggleCam(); }}
          style={{
            width: 60, height: 60, borderRadius: '50%', border: 'none', cursor: 'pointer',
            background: camOn ? '#3b82f6' : '#374151',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: camOn ? '0 0 16px rgba(59,130,246,0.4)' : 'none',
          }}
          title={camOn ? 'Turn camera off' : 'Turn camera on'}
        >
          {camOn ? <Video size={24} color="#fff" /> : <VideoOff size={24} color="#fff" />}
        </button>
      </div>

      {/* Minimize button */}
      <button
        onClick={onMinimize}
        onTouchEnd={(e) => { e.preventDefault(); onMinimize(); }}
        style={{
          position: 'absolute', top: 14, right: 14, zIndex: 10,
          width: 36, height: 36, borderRadius: '50%', border: 'none', cursor: 'pointer',
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
        title="Minimize"
      >
        <Minus size={18} color="#fff" />
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main PipVideoCall component
// ─────────────────────────────────────────────────────────────────────────────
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
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
  const previousGlobalMicRef = useRef(globalMicOn);

  const {
    localVideoRef,
    remoteVideoRef,
    remoteAudioRef,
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
  const mobilePip = useMovableMobilePip();

  useEffect(() => { camOnRef.current = camOn; }, [camOn]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const updatePortalTarget = () => {
      setPortalTarget(document.fullscreenElement || document.body);
    };
    updatePortalTarget();
    document.addEventListener('fullscreenchange', updatePortalTarget);
    return () => { document.removeEventListener('fullscreenchange', updatePortalTarget); };
  }, []);

  useEffect(() => { roomIdRef.current = String(roomId || ''); }, [roomId]);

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
    socket.emit(PIP_EVENTS.cameraRequestResponse, { requestId, accepted, responderName: myName, roomId: roomIdRef.current });
  }, [myName, socket]);

  const isLocalCameraActive = useCallback(() => {
    const localStream = localVideoRef.current?.srcObject;
    const localTrack = localStream?.getVideoTracks?.()?.[0] || null;
    return Boolean(localTrack && localTrack.readyState !== 'ended' && localTrack.enabled !== false);
  }, []);

  const requestPartnerCamera = useCallback(() => {
    if (!socket || !connected || remoteCamOn) return;
    const requestId = createCameraRequestId();
    setCameraRequestPending({ requestId, requestedName: partnerName });
    setCameraRequestFeedback(null);
    socket.emit(PIP_EVENTS.cameraRequest, { requestId, requesterName: myName, roomId: roomIdRef.current });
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
    if (!isLocalCameraActive()) return;
    requestPartnerCamera();
  }, [isLocalCameraActive, requestPartnerCamera, setCamEnabled]);

  const handleCamToggle = useCallback(async () => {
    // On mobile: simple direct toggle (no consent flow — full-screen UI is clear enough)
    if (isMobile) {
      await setCamEnabled(!camOn);
      return;
    }
    await setCamEnabledWithConsent(!camOn);
  }, [camOn, isMobile, setCamEnabled, setCamEnabledWithConsent]);

  const respondToCameraRequest = useCallback(async (accepted) => {
    if (!incomingCameraRequest) return;
    let finalAccepted = Boolean(accepted);
    if (finalAccepted) {
      await setCamEnabled(true);
      finalAccepted = isLocalCameraActive();
    }
    emitCameraRequestResponse(incomingCameraRequest.requestId, finalAccepted);
    setIncomingCameraRequest(null);
    if (accepted && !finalAccepted) {
      setCameraRequestFeedback({ tone: 'error', message: 'Camera stayed off. Check permissions and try again.' });
    }
  }, [emitCameraRequestResponse, incomingCameraRequest, isLocalCameraActive, setCamEnabled]);

  useEffect(() => {
    onControlsReady?.({ toggleMic, toggleCam: handleCamToggle, setMicEnabled, setCamEnabled: setCamEnabledWithConsent });
    return () => onControlsReady?.(null);
  }, [handleCamToggle, onControlsReady, setCamEnabledWithConsent, setMicEnabled, toggleMic]);

  // Auto-mute mic when media is playing
  useEffect(() => {
    if (!didMountRef.current) return;
    if (mediaPlaying) {
      if (micRestoreAfterMediaRef.current === null) micRestoreAfterMediaRef.current = micOn;
      if (micOn) setMicEnabled(false).catch((err) => console.error('[PipVideoCall] auto-mute failed', err));
      return;
    }
    const shouldRestore = micRestoreAfterMediaRef.current;
    micRestoreAfterMediaRef.current = null;
    if (shouldRestore) setMicEnabled(true).catch((err) => console.error('[PipVideoCall] mic restore failed', err));
  }, [mediaPlaying, micOn, setMicEnabled]);

  // Volume adjustment while media plays
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (el) el.volume = mediaPlaying ? 0.35 : 1;
  }, [mediaPlaying, remoteVideoRef]);

  useEffect(() => {
    if (!didMountRef.current) { prevMediaPlayingRef.current = mediaPlaying; return; }
    const wasPlaying = prevMediaPlayingRef.current;
    if (wasPlaying === mediaPlaying) return;
    prevMediaPlayingRef.current = mediaPlaying;
    if (mediaPlaying) {
      setMediaPlaybackNotice({ tone: 'warn', message: 'Media is playing. Mic muted automatically.' });
      return;
    }
    setMediaPlaybackNotice({ tone: 'info', message: 'Media paused. You can unmute your mic.' });
  }, [mediaPlaying]);

  useEffect(() => {
    if (!mediaPlaybackNotice) return undefined;
    const timer = window.setTimeout(() => { setMediaPlaybackNotice(null); }, 3000);
    return () => window.clearTimeout(timer);
  }, [mediaPlaybackNotice]);

  useEffect(() => {
    if (!cameraRequestFeedback) return undefined;
    const timer = window.setTimeout(() => { setCameraRequestFeedback(null); }, 3200);
    return () => window.clearTimeout(timer);
  }, [cameraRequestFeedback]);

  useEffect(() => {
    if (!socket) return undefined;
    const onCameraRequest = ({ requestId, requesterName }) => {
      if (!requestId) return;
      if (camOnRef.current) {
        emitCameraRequestResponse(requestId, true);
        return;
      }
      setIncomingCameraRequest({ requestId, requesterName: requesterName || partnerName });
      setCameraRequestFeedback(null);
    };
    const onCameraRequestResponse = ({ requestId, accepted, responderName }) => {
      if (!requestId) return;
      setCameraRequestPending((current) => {
        if (!current || current.requestId !== requestId) return current;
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
  }, [camOn, emitCameraRequestResponse, incomingCameraRequest]);

  useEffect(() => {
    if (!remoteCamOn) return;
    setCameraRequestPending(null);
  }, [remoteCamOn]);

  function handleClose() {
    setCameraRequestPending(null);
    setIncomingCameraRequest(null);
    setCameraRequestFeedback(null);
    hangup();
    onClose?.();
  }

  function MobileWhatsAppPipCall() {
    const { pos, dragging, onPointerDown } = useMovableMobilePip();

    if (minimized) {
      return (
        <div
          onClick={() => setMinimized(false)}
          style={{
            position: 'fixed',
            bottom: 100,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: PIP_Z_INDEX,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: '#000',
            border: '3px solid #4ade80',
            borderRadius: 30,
            padding: '10px 18px',
            cursor: 'pointer',
            boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
            pointerEvents: 'auto',
          }}
        >
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: connected ? '#4ade80' : '#fbbf24', flexShrink: 0, boxShadow: `0 0 8px ${connected ? '#4ade80' : '#fbbf24'}` }} />
          <span style={{ color: '#fff', fontSize: 13, fontWeight: 700 }}>Tap to expand call</span>
          <Phone size={16} color="#4ade80" />
        </div>
      );
    }

    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: PIP_Z_INDEX,
          background: '#050816',
          pointerEvents: 'auto',
        }}
        onTouchStart={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: '#020617' }}
        />
        <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

        {(!connected || !remoteCamOn) && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 1, background: 'linear-gradient(180deg, rgba(8,15,34,0.92) 0%, rgba(15,23,42,0.98) 100%)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14,
          }}>
            <div style={{
              width: 84, height: 84, borderRadius: 2, border: '4px solid #000', background: '#FACC15',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 800, color: '#000',
              boxShadow: '4px 4px 0px 0px #000',
            }}>
              {(partnerName?.[0] || '?').toUpperCase()}
            </div>
            <span style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>{partnerName}</span>
            <span style={{ color: '#cbd5e1', fontSize: 13 }}>
              {!connected ? `Waiting for ${partnerName}...` : `${partnerName}'s camera is off`}
            </span>
          </div>
        )}

        <div style={{
          position: 'absolute', top: 18, left: 14, right: 14, zIndex: 2,
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, maxWidth: 'calc(100% - 56px)',
            background: 'rgba(255,253,247,0.92)', border: '4px solid #000', borderRadius: 2, padding: '8px 10px',
            boxShadow: '4px 4px 0px 0px #000',
          }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: connected ? '#4ade80' : '#fbbf24', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ color: '#000', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{partnerName}</div>
              <div style={{ color: '#0f172a', fontSize: 11 }}>{connected ? 'On call' : 'Connecting...'}</div>
            </div>
            {!remoteMicOn && connected && <MicOff size={12} color="#ef4444" />}
          </div>
          <button
            onClick={() => setMinimized(true)}
            onTouchEnd={(e) => { e.preventDefault(); setMinimized(true); }}
            style={{
              width: 40, height: 40, borderRadius: 2, border: '4px solid #000', cursor: 'pointer',
              background: '#FACC15', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '4px 4px 0px 0px #000', padding: 0,
            }}
            title="Minimize"
          >
            <Minus size={18} />
          </button>
        </div>

        <div
          style={{
            position: 'absolute',
            right: pos.right,
            bottom: pos.bottom,
            width: 112,
            height: 150,
            zIndex: 2,
            borderRadius: 2,
            overflow: 'hidden',
            border: '4px solid #000',
            boxShadow: '4px 4px 0px 0px #000',
            background: '#0f172a',
            touchAction: 'none',
            cursor: dragging ? 'grabbing' : 'grab',
          }}
          onPointerDown={onPointerDown}
        >
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scaleX(-1)' }}
          />
          {!camOn && (
            <div style={{
              position: 'absolute', inset: 0, background: '#111827',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 6,
            }}>
              <VideoOff size={22} color="#94a3b8" />
              <span style={{ color: '#cbd5e1', fontSize: 11 }}>Camera off</span>
            </div>
          )}
          <div style={{
            position: 'absolute', bottom: 6, left: 6, right: 6,
            background: 'rgba(0,0,0,0.62)', borderRadius: 8, padding: '3px 7px', color: '#fff', fontSize: 10, fontWeight: 700,
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            {myName} (you)
          </div>
        </div>

        {mediaPlaying && (
          <div style={{
            position: 'absolute', left: 14, bottom: 112, zIndex: 2,
            background: '#FFD12B', border: '4px solid #000', borderRadius: 2, boxShadow: '4px 4px 0px 0px #000',
            padding: '6px 10px', color: '#111827', fontSize: 11, fontWeight: 700,
          }}>
            Mic off while media plays
          </div>
        )}

        <div style={{
          position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 2,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, padding: '14px 18px',
          background: 'rgba(13,13,13,0.88)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 999, backdropFilter: 'blur(8px)',
        }}>
          <button
            onClick={mediaPlaying ? undefined : toggleMic}
            onTouchEnd={(e) => { e.preventDefault(); if (!mediaPlaying) toggleMic(); }}
            style={{
              width: 60, height: 60, borderRadius: '50%', border: 'none', cursor: mediaPlaying ? 'not-allowed' : 'pointer',
              background: effectiveMicOn ? '#22c55e' : '#374151',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: effectiveMicOn ? '0 0 16px rgba(34,197,94,0.4)' : 'none',
              opacity: mediaPlaying ? 0.5 : 1,
            }}
            title={mediaPlaying ? 'Mic muted while media plays' : effectiveMicOn ? 'Mute' : 'Unmute'}
          >
            {effectiveMicOn ? <Mic size={24} color="#fff" /> : <MicOff size={24} color="#fff" />}
          </button>
          <button
            onClick={handleClose}
            onTouchEnd={(e) => { e.preventDefault(); handleClose(); }}
            style={{
              width: 72, height: 72, borderRadius: '50%', border: 'none', cursor: 'pointer',
              background: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 20px rgba(239,68,68,0.5)',
            }}
            title="End call"
          >
            <PhoneOff size={28} color="#fff" />
          </button>
          <button
            onClick={handleCamToggle}
            onTouchEnd={(e) => { e.preventDefault(); handleCamToggle(); }}
            style={{
              width: 60, height: 60, borderRadius: '50%', border: 'none', cursor: 'pointer',
              background: camOn ? '#3b82f6' : '#374151',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: camOn ? '0 0 16px rgba(59,130,246,0.4)' : 'none',
            }}
            title={camOn ? 'Turn camera off' : 'Turn camera on'}
          >
            {camOn ? <Video size={24} color="#fff" /> : <VideoOff size={24} color="#fff" />}
          </button>
        </div>
      </div>
    );
  }

  if (!portalTarget) return null;

  // ── MOBILE: Full-screen UI ───────────────────────────────────────────────
  if (isMobile) {
    return createPortal(
      minimized ? (
        <>
          <div
            onClick={() => setMinimized(false)}
            title="Expand partner video"
            style={{
              position: 'fixed',
              top: 76,
              left: 12,
              zIndex: PIP_Z_INDEX,
              width: 104,
              height: 138,
              borderRadius: 2,
              overflow: 'hidden',
              border: '4px solid #000',
              background: '#0f172a',
              boxShadow: '4px 4px 0px 0px #000',
              cursor: 'pointer',
              pointerEvents: 'auto',
            }}
          >
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: '#020617' }}
            />
            {(!connected || !remoteCamOn) && (
              <div style={{
                position: 'absolute', inset: 0, background: 'rgba(15, 23, 42, 0.96)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 6,
                color: '#fff', fontSize: 10, fontWeight: 700,
              }}>
                <span>{(partnerName?.[0] || '?').toUpperCase()}</span>
                <span style={{ fontSize: 9 }}>{connected ? 'Camera off' : 'Connecting...'}</span>
              </div>
            )}
            <div style={{
              position: 'absolute', left: 4, right: 4, bottom: 4,
              background: 'rgba(0,0,0,0.62)', borderRadius: 8, padding: '2px 6px', color: '#fff', fontSize: 9, fontWeight: 700,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>
              {partnerName}
            </div>
          </div>
          <div
            onClick={() => setMinimized(false)}
            title="Expand your video"
            style={{
              position: 'fixed',
              top: 76,
              right: 12,
              zIndex: PIP_Z_INDEX,
              width: 104,
              height: 138,
              borderRadius: 2,
              overflow: 'hidden',
              border: '4px solid #000',
              background: '#0f172a',
              boxShadow: '4px 4px 0px 0px #000',
              cursor: 'pointer',
              pointerEvents: 'auto',
            }}
          >
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scaleX(-1)', background: '#020617' }}
            />
            {!camOn && (
              <div style={{
                position: 'absolute', inset: 0, background: 'rgba(15, 23, 42, 0.96)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 6,
                color: '#fff', fontSize: 10, fontWeight: 700,
              }}>
                <VideoOff size={18} color="#cbd5e1" />
                <span style={{ fontSize: 9 }}>Camera off</span>
              </div>
            )}
            <div style={{
              position: 'absolute', left: 4, right: 4, bottom: 4,
              background: 'rgba(0,0,0,0.62)', borderRadius: 8, padding: '2px 6px', color: '#fff', fontSize: 9, fontWeight: 700,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>
              {myName} (you)
            </div>
          </div>
          <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
        </>
      ) : (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: PIP_Z_INDEX,
            background: '#050816',
            pointerEvents: 'auto',
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', background: '#020617' }}
          />
          <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

          {(!connected || !remoteCamOn) && (
            <div style={{
              position: 'absolute', inset: 0, zIndex: 1, background: 'linear-gradient(180deg, rgba(8,15,34,0.92) 0%, rgba(15,23,42,0.98) 100%)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14,
            }}>
              <div style={{
                width: 84, height: 84, borderRadius: 2, border: '4px solid #000', background: '#FACC15',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 800, color: '#000',
                boxShadow: '4px 4px 0px 0px #000',
              }}>
                {(partnerName?.[0] || '?').toUpperCase()}
              </div>
              <span style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>{partnerName}</span>
              <span style={{ color: '#cbd5e1', fontSize: 13 }}>
                {!connected ? `Waiting for ${partnerName}...` : `${partnerName}'s camera is off`}
              </span>
            </div>
          )}

          <div style={{
            position: 'absolute', top: 18, left: 14, right: 14, zIndex: 2,
            display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10,
          }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, maxWidth: 'calc(100% - 56px)',
              background: 'rgba(255,253,247,0.92)', border: '4px solid #000', borderRadius: 2, padding: '8px 10px',
              boxShadow: '4px 4px 0px 0px #000',
            }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: connected ? '#4ade80' : '#fbbf24', flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: '#000', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{partnerName}</div>
                <div style={{ color: '#0f172a', fontSize: 11 }}>{connected ? 'On call' : 'Connecting...'}</div>
              </div>
              {!remoteMicOn && connected && <MicOff size={12} color="#ef4444" />}
            </div>
            <button
              onClick={() => setMinimized(true)}
              onTouchEnd={(e) => { e.preventDefault(); setMinimized(true); }}
              style={{
                width: 40, height: 40, borderRadius: 2, border: '4px solid #000', cursor: 'pointer',
                background: '#FACC15', color: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '4px 4px 0px 0px #000', padding: 0,
              }}
              title="Minimize"
            >
              <Minus size={18} />
            </button>
          </div>

          <div
            style={{
              position: 'absolute',
              right: mobilePip.pos.right,
              bottom: mobilePip.pos.bottom,
              width: 112,
              height: 150,
              zIndex: 2,
              borderRadius: 2,
              overflow: 'hidden',
              border: '4px solid #000',
              boxShadow: '4px 4px 0px 0px #000',
              background: '#0f172a',
              touchAction: 'none',
              cursor: mobilePip.dragging ? 'grabbing' : 'grab',
            }}
            onPointerDown={mobilePip.onPointerDown}
          >
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scaleX(-1)' }}
            />
            {!camOn && (
              <div style={{
                position: 'absolute', inset: 0, background: '#111827',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 6,
              }}>
                <VideoOff size={22} color="#94a3b8" />
                <span style={{ color: '#cbd5e1', fontSize: 11 }}>Camera off</span>
              </div>
            )}
            <div style={{
              position: 'absolute', bottom: 6, left: 6, right: 6,
              background: 'rgba(0,0,0,0.62)', borderRadius: 8, padding: '3px 7px', color: '#fff', fontSize: 10, fontWeight: 700,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>
              {myName} (you)
            </div>
          </div>

          {mediaPlaying && (
            <div style={{
              position: 'absolute', left: 14, bottom: 112, zIndex: 2,
              background: '#FFD12B', border: '4px solid #000', borderRadius: 2, boxShadow: '4px 4px 0px 0px #000',
              padding: '6px 10px', color: '#111827', fontSize: 11, fontWeight: 700,
            }}>
              Mic off while media plays
            </div>
          )}

          <div style={{
            position: 'absolute', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 2,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '10px 14px',
            background: 'rgba(255,253,247,0.95)', border: '4px solid #000', borderRadius: 2, boxShadow: '4px 4px 0px 0px #000',
          }}>
            <button
              onClick={mediaPlaying ? undefined : toggleMic}
              onTouchEnd={(e) => { e.preventDefault(); if (!mediaPlaying) toggleMic(); }}
              style={{
                width: 52, height: 52, borderRadius: 2, border: '4px solid #000', cursor: mediaPlaying ? 'not-allowed' : 'pointer',
                background: effectiveMicOn ? '#FACC15' : '#CBD5E1',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '3px 3px 0px 0px #000',
                opacity: mediaPlaying ? 0.5 : 1,
                color: '#000',
              }}
              title={mediaPlaying ? 'Mic muted while media plays' : effectiveMicOn ? 'Mute' : 'Unmute'}
            >
              {effectiveMicOn ? <Mic size={22} color="#000" /> : <MicOff size={22} color="#000" />}
            </button>
            <button
              onClick={handleClose}
              onTouchEnd={(e) => { e.preventDefault(); handleClose(); }}
              style={{
                width: 60, height: 60, borderRadius: 2, border: '4px solid #000', cursor: 'pointer',
                background: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '4px 4px 0px 0px #000',
              }}
              title="End call"
            >
              <PhoneOff size={24} color="#fff" />
            </button>
            <button
              onClick={handleCamToggle}
              onTouchEnd={(e) => { e.preventDefault(); handleCamToggle(); }}
              style={{
                width: 52, height: 52, borderRadius: 2, border: '4px solid #000', cursor: 'pointer',
                background: camOn ? '#DBEAFE' : '#CBD5E1',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '3px 3px 0px 0px #000',
              }}
              title={camOn ? 'Turn camera off' : 'Turn camera on'}
            >
              {camOn ? <Video size={22} color="#000" /> : <VideoOff size={22} color="#000" />}
            </button>
          </div>
        </div>
      ),
      portalTarget,
    );
  }

  // ── DESKTOP: Floating PIP boxes ──────────────────────────────────────────
  const requestBanner = incomingCameraRequest ? (
    <div style={styles.requestBanner}>
      <div style={styles.requestTitle}>Camera request</div>
      <div style={styles.requestText}>
        {incomingCameraRequest.requesterName || partnerName} is requesting you to turn on your camera.
      </div>
      <div style={styles.requestActions}>
        <button onClick={() => respondToCameraRequest(true)} style={styles.acceptBtn}>Accept</button>
        <button onClick={() => respondToCameraRequest(false)} style={styles.declineBtn}>Decline</button>
      </div>
    </div>
  ) : cameraRequestPending ? (
    <div style={{ ...styles.requestBanner, borderColor: 'rgba(56,189,248,0.35)' }}>
      <div style={styles.requestTitle}>Request pending</div>
      <div style={styles.requestText}>Waiting for {cameraRequestPending.requestedName || partnerName} to respond.</div>
    </div>
  ) : cameraRequestFeedback ? (
    <div style={{
      ...styles.requestBanner,
      borderColor: cameraRequestFeedback.tone === 'success'
        ? 'rgba(74,222,128,0.35)' : cameraRequestFeedback.tone === 'error'
          ? 'rgba(248,113,113,0.35)' : 'rgba(148,163,184,0.28)',
    }}>
      <div style={styles.requestText}>{cameraRequestFeedback.message}</div>
    </div>
  ) : null;

  const mediaBanner = mediaPlaybackNotice ? (
    <div style={{
      ...styles.mediaBanner,
      background: mediaPlaybackNotice.tone === 'warn' ? '#FFD12B' : '#DBEAFE',
      color: mediaPlaybackNotice.tone === 'warn' ? '#111827' : '#1e3a8a',
    }}>
      {mediaPlaybackNotice.message}
    </div>
  ) : null;

  if (minimized) {
    return createPortal(
      <>
        {requestBanner}
        {mediaBanner}
        <div onClick={() => setMinimized(false)} title="Expand video" style={{ position: 'fixed', top: TOP, left: 16, zIndex: PIP_Z_INDEX, display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(10,10,22,0.92)', border: '1px solid rgba(74,222,128,0.4)', borderRadius: 20, padding: '5px 12px', cursor: 'pointer', backdropFilter: 'blur(12px)', boxShadow: '0 4px 16px rgba(0,0,0,0.5)' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#e8e8f0' }}>{camOn ? 'CAM' : 'OFF'}</span>
          <span style={{ color: '#e8e8f0', fontSize: 11, fontWeight: 600 }}>{myName}</span>
        </div>
        <div onClick={() => setMinimized(false)} title="Expand video" style={{ position: 'fixed', top: TOP, right: 16, zIndex: PIP_Z_INDEX, display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(10,10,22,0.92)', border: `1px solid ${connected ? 'rgba(139,92,246,0.5)' : 'rgba(251,191,36,0.4)'}`, borderRadius: 20, padding: '5px 12px', cursor: 'pointer', backdropFilter: 'blur(12px)', boxShadow: '0 4px 16px rgba(0,0,0,0.5)' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: connected ? '#4ade80' : '#fbbf24', boxShadow: `0 0 5px ${connected ? '#4ade80' : '#fbbf24'}` }} />
          <span style={{ color: '#e8e8f0', fontSize: 11, fontWeight: 600 }}>{partnerName}</span>
        </div>
      </>,
      portalTarget,
    );
  }

  const boxWidth = 220;
  const boxHeight = Math.round((boxWidth * 9) / 16);
  const boxBase = { position: 'fixed', top: TOP, zIndex: PIP_Z_INDEX, width: boxWidth, borderRadius: 2, overflow: 'hidden', boxShadow: '6px 6px 0px 0px #000', background: '#FFFDF7', border: '4px solid #000' };
  const dragHandleStyle = { height: 18, background: '#DBEAFE', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'grab', borderBottom: '4px solid #000', flexShrink: 0 };

  return createPortal(
    <>
      {requestBanner}
      {mediaBanner}

      {/* Local video box — left */}
      <div style={{ ...boxBase, left: posLeft.left, top: posLeft.top, borderColor: '#000' }}>
        <div style={{ ...dragHandleStyle, userSelect: 'none' }} onMouseDown={onDragLeft} onTouchStart={onDragLeft} title="Drag to move">
          <span style={{ fontSize: 10, color: '#000', fontFamily: "'Press Start 2P', cursive" }}>::</span>
        </div>
        <div style={{ position: 'relative', width: boxWidth, height: boxHeight }}>
          <video ref={localVideoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', borderBottom: '4px solid #000' }} />
          {!camOn && (
            <div style={{ position: 'absolute', inset: 0, background: '#0a0a18', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, color: '#94a3b8', fontSize: 11, fontWeight: 700 }}>
              <span style={{ fontSize: 20 }}>CAM</span>
              <span>Camera off</span>
            </div>
          )}
          <div style={styles.nameTag}>{myName} <span style={{ opacity: 0.6, fontSize: 9 }}>(you)</span></div>
          {mediaPlaying && (
            <div style={{ position: 'absolute', top: 6, left: 8, background: 'rgba(245,158,11,0.9)', color: '#1a1a2e', fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 6 }}>Mic off - media playing</div>
          )}
          {cameraRequestPending && <div style={styles.pendingBadge}>Request pending</div>}
        </div>
        <div style={styles.controls}>
          <button onClick={mediaPlaying ? undefined : toggleMic} className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all" title={mediaPlaying ? 'Mic muted while media is playing' : micOn ? 'Mute' : 'Unmute'} style={{ ...styles.ctrlBtn(effectiveMicOn), ...(mediaPlaying ? { opacity: 0.6, cursor: 'not-allowed' } : {}) }}>
            {effectiveMicOn ? <Mic size={18} /> : <MicOff size={18} />}
          </button>
          <button onClick={handleCamToggle} className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all" title={camOn ? 'Cam off' : 'Cam on'} style={styles.ctrlBtn(camOn)}>
            {camOn ? <Video size={18} /> : <VideoOff size={18} />}
          </button>
          <div style={{ flex: 1 }} />
          <button onClick={() => setMinimized(true)} className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all" title="Minimize" style={styles.iconBtn}>
            <Minus size={16} />
          </button>
          <button onClick={handleClose} className="hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all" title="End call" style={{ ...styles.iconBtn, color: '#000', background: '#FCA5A5' }}>
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Remote video box — right */}
      <div style={{ ...boxBase, right: posRight.right, top: posRight.top, left: 'auto', borderColor: '#000' }}>
        <div style={{ ...dragHandleStyle, userSelect: 'none' }} onMouseDown={onDragRight} onTouchStart={onDragRight} title="Drag to move">
          <span style={{ fontSize: 10, color: '#000', fontFamily: "'Press Start 2P', cursive" }}>::</span>
        </div>
        <div style={{ position: 'relative', width: boxWidth, height: boxHeight }}>
          {/* Desktop remote video — NOT muted, audio plays through it (same as GardenVideoCall on PC) */}
          <video ref={remoteVideoRef} autoPlay playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', borderBottom: '4px solid #000' }} />
          {/* Hidden audio element ref — for browsers that need separate audio node */}
          <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
          {!connected && (
            <div style={{ position: 'absolute', inset: 0, background: '#0a0a18', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <span style={{ color: '#6b7280', fontSize: 11 }}>Waiting...</span>
            </div>
          )}
          {connected && !remoteCamOn && (
            <div style={{ position: 'absolute', inset: 0, background: '#0a0a18', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg,#7c3aed,#14b8a6)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, color: '#fff' }}>
                {partnerName[0]?.toUpperCase()}
              </div>
              <span style={{ color: '#6b7280', fontSize: 10 }}>Camera off</span>
            </div>
          )}
          {connected && !remoteMicOn && (
            <div style={{ position: 'absolute', top: 6, left: 8, background: 'rgba(239,68,68,0.85)', color: '#fff', fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 3 }}>Muted</div>
          )}
          <div style={{ position: 'absolute', top: 7, right: 8, width: 8, height: 8, borderRadius: '50%', background: connected ? '#4ade80' : '#fbbf24', boxShadow: `0 0 6px ${connected ? '#4ade80' : '#fbbf24'}` }} />
          <div style={styles.nameTag}>{partnerName}</div>
        </div>
        <div style={{ ...styles.controls, justifyContent: 'flex-end' }}>
          <span style={{ color: '#000', fontSize: 12, fontFamily: "'VT323', monospace" }}>{connected ? 'Connected' : 'Waiting'}</span>
        </div>
      </div>
    </>,
    portalTarget,
  );
}

const styles = {
  nameTag: { position: 'absolute', bottom: 6, left: 8, background: '#FACC15', border: '3px solid #000', color: '#000', fontSize: 9, fontWeight: 700, padding: '4px 8px', borderRadius: 2, fontFamily: "'Press Start 2P', cursive", boxShadow: '2px 2px 0px 0px #000' },
  requestBanner: { position: 'fixed', top: TOP + 8, left: '50%', transform: 'translateX(-50%)', zIndex: PIP_Z_INDEX + 20, width: 'min(320px, calc(100vw - 32px))', padding: '12px 14px', borderRadius: 14, border: '1px solid rgba(255,255,255,0.14)', background: 'rgba(10,10,22,0.95)', boxShadow: '0 12px 28px rgba(0,0,0,0.45)', backdropFilter: 'blur(14px)' },
  mediaBanner: { position: 'fixed', top: TOP + 62, left: '50%', transform: 'translateX(-50%)', zIndex: PIP_Z_INDEX + 10, width: 'min(520px, calc(100vw - 24px))', padding: '8px 10px', borderRadius: 0, border: '3px solid #000', boxShadow: '4px 4px 0 rgba(0,0,0,0.9)', fontFamily: "'Press Start 2P', monospace", fontSize: 7, fontWeight: 700, lineHeight: 1.2, letterSpacing: 0, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  requestTitle: { color: '#f8fafc', fontSize: 12, fontWeight: 700, marginBottom: 6 },
  requestText: { color: '#cbd5e1', fontSize: 12, lineHeight: 1.45 },
  requestActions: { display: 'flex', gap: 8, marginTop: 10 },
  acceptBtn: { flex: 1, border: '1px solid rgba(74,222,128,0.35)', background: 'rgba(34,197,94,0.16)', color: '#dcfce7', borderRadius: 9, padding: '8px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' },
  declineBtn: { flex: 1, border: '1px solid rgba(248,113,113,0.35)', background: 'rgba(239,68,68,0.14)', color: '#fecaca', borderRadius: 9, padding: '8px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer' },
  pendingBadge: { position: 'absolute', top: 6, right: 8, background: 'rgba(56,189,248,0.88)', color: '#082f49', fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 6 },
  controls: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 8px', borderTop: '4px solid #000', background: '#FFFDF7' },
  ctrlBtn: (active) => ({
    width: 38, height: 38, background: active ? '#FACC15' : '#DBEAFE', border: '4px solid #000', borderRadius: 2, color: '#000', fontSize: 13, padding: 0, cursor: 'pointer', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '3px 3px 0px 0px #000', transition: 'all 120ms ease',
  }),
  iconBtn: { background: '#DBEAFE', border: '4px solid #000', borderRadius: 2, color: '#000', fontSize: 11, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, boxShadow: '3px 3px 0px 0px #000', transition: 'all 120ms ease' },
};
