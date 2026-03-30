import React, { useEffect, useRef, useState } from 'react';
import useWebRTC, { WEBRTC_EVENTS } from '../hooks/useWebRTC';

const overlayStyle = {
  position: 'fixed', bottom: 100, right: 20, zIndex: 500,
  display: 'flex', flexDirection: 'column', gap: 8,
  background: '#16162a', borderRadius: 16, padding: 16,
  boxShadow: '0 8px 40px rgba(0,0,0,0.6)', border: '1px solid rgba(34,197,94,0.3)',
  width: 300,
};

const videoStyle = {
  borderRadius: 10, background: '#000', width: '100%', objectFit: 'cover',
};

function ProximityVideo({
  socket,
  roomId,
  onClose,
  onStreamReady,
  micOn,
  camOn,
  onMicStateChange,
  onCamStateChange,
  onControlsReady,
}) {
  const [isMobile, setIsMobile] = useState(false);
  const previousMicRef = useRef(micOn);
  const previousCamRef = useRef(camOn);
  const {
    localVideoRef,
    remoteVideoRef,
    connected,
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
    initialMicOn: true,
    initialCamOn: camOn,
    onStreamReady,
    onMicStateChange,
    onCamStateChange,
    debugLabel: 'proximity-call',
    restartOnRemoteHangup: false,
  });

  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) return;
    if (previousMicRef.current === micOn) return;
    previousMicRef.current = micOn;
    setMicEnabled(micOn);
  }, [micOn, setMicEnabled]);

  useEffect(() => {
    if (!didMountRef.current) return;
    if (previousCamRef.current === camOn) return;
    previousCamRef.current = camOn;
    setCamEnabled(camOn);
  }, [camOn, setCamEnabled]);

  useEffect(() => {
    previousMicRef.current = micOn;
    previousCamRef.current = camOn;
    didMountRef.current = true;
  }, [camOn, micOn]);

  useEffect(() => {
    onControlsReady?.({ toggleMic, toggleCam, setMicEnabled, setCamEnabled });
    return () => onControlsReady?.(null);
  }, [onControlsReady, toggleMic, toggleCam, setMicEnabled, setCamEnabled]);

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth <= 768);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  function handleClose() {
    hangup();
    onClose?.();
  }

  const smallBtn = {
    background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 8,
    width: 36, height: 36, cursor: 'pointer', fontSize: 16, color: '#e8e8f0',
  };

  return (
    <div
      style={{
        ...overlayStyle,
        bottom: isMobile ? 'calc(max(env(safe-area-inset-bottom), 10px) + 82px)' : overlayStyle.bottom,
        right: isMobile ? '50%' : overlayStyle.right,
        left: isMobile ? '50%' : 'auto',
        transform: isMobile ? 'translateX(-50%)' : 'none',
        width: isMobile ? 'min(calc(100vw - 20px), 360px)' : overlayStyle.width,
        padding: isMobile ? 12 : overlayStyle.padding,
      }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
        <span style={{ color: '#e8e8f0', fontWeight: 600, fontSize: 14 }}>Video Chat</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div style={{
            width: 8, height: 8, borderRadius: '50%',
            background: connected ? '#22c55e' : '#f59e0b',
            boxShadow: connected ? '0 0 6px #22c55e' : '0 0 6px #f59e0b',
          }} />
          <span style={{ color: '#6b7280', fontSize: 11 }}>
            {error ? 'Error' : connected ? 'Connected' : 'Connecting...'}
          </span>
        </div>
      </div>

      {error && (
        <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', borderRadius: 8, padding: '8px 10px', fontSize: 12 }}>
          {error}
        </div>
      )}

      <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden' }}>
        <video ref={remoteVideoRef} autoPlay playsInline style={{ ...videoStyle, height: isMobile ? 152 : 170 }} />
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
            }}>P</div>
            <span style={{ color: '#6b7280', fontSize: 10 }}>Camera off</span>
          </div>
        )}
        {connected && !remoteMicOn && (
          <div style={{
            position: 'absolute', top: 6, left: 8,
            background: 'rgba(239,68,68,0.85)', color: '#fff',
            fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 6,
          }}>Muted</div>
        )}
      </div>

      <video ref={localVideoRef} autoPlay playsInline muted style={{ ...videoStyle, height: isMobile ? 82 : 90, opacity: 0.85 }} />

      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 4, flexWrap: 'wrap' }}>
        <button onClick={toggleMic} style={{
          ...smallBtn,
          background: micOn ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.2)',
          color: micOn ? '#e8e8f0' : '#f87171',
        }}>{micOn ? 'Mic' : 'Mute'}</button>
        <button onClick={toggleCam} style={{
          ...smallBtn,
          background: camOn ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.2)',
          color: camOn ? '#e8e8f0' : '#f87171',
        }}>{camOn ? 'Cam' : 'Off'}</button>
        <button onClick={handleClose} style={{
          ...smallBtn, background: 'rgba(239,68,68,0.2)', color: '#f87171',
        }}>End</button>
      </div>
    </div>
  );
}

export default React.memo(ProximityVideo);
