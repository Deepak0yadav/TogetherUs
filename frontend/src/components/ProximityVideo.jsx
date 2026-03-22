import { useEffect, useRef, useState, useCallback } from 'react';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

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

export default function ProximityVideo({
  socket,
  onClose,
  onStreamReady,
  micOn,
  camOn,
  onToggleMic,
  onToggleCam,
  onMicStateChange,
  onCamStateChange,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef = useRef(null);
  const streamRef = useRef(null);
  const pendingOfferRef = useRef(null);
  const makingOfferRef = useRef(false);
  const sessionIdRef = useRef(0);
  const debugIdRef = useRef(`pv-${Math.random().toString(36).slice(2, 8)}`);
  const statsIntervalRef = useRef(null);
  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(true);

  function logAudioState(tag) {
    const stream = streamRef.current;
    const pc = pcRef.current;
    const tracks = stream?.getAudioTracks?.().map((t) => ({
      id: t.id,
      enabled: t.enabled,
      muted: t.muted,
      readyState: t.readyState,
    })) || [];
    const senders = pc?.getSenders?.().map((s) => ({
      kind: s.track?.kind,
      trackId: s.track?.id,
      enabled: s.track?.enabled,
      readyState: s.track?.readyState,
    })) || [];
    console.log("[mic-debug][proximity]", tag, { debugId: debugIdRef.current, tracks, senders });
  }

  function logProximity(tag, extra = {}) {
    console.log('[mic-debug][proximity]', tag, {
      debugId: debugIdRef.current,
      socketConnected: Boolean(socket?.connected),
      socketId: socket?.id || null,
      ...extra,
    });
  }

  function applyMicEnabled(nextEnabled) {
    const stream = streamRef.current;
    const pc = pcRef.current;

    const streamTracks = stream?.getAudioTracks?.() || [];
    streamTracks.forEach((track) => {
      track.enabled = nextEnabled;
    });

    const senderTracks = pc?.getSenders?.()
      ?.filter((sender) => sender.track?.kind === 'audio' && sender.track)
      .map((sender) => sender.track) || [];
    senderTracks.forEach((track) => {
      track.enabled = nextEnabled;
    });

    onMicStateChange?.(nextEnabled);
    socket?.emit('media:state', { micOn: nextEnabled, camOn: camOnRef.current });
    logAudioState(`mic state applied (${nextEnabled ? 'on' : 'off'})`);
  }

  const cleanup = useCallback(() => {
    if (statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
      statsIntervalRef.current = null;
    }
    logProximity('cleanup start', {
      hasPc: Boolean(pcRef.current),
      signalingState: pcRef.current?.signalingState,
      hasStream: Boolean(streamRef.current),
      trackCount: streamRef.current?.getTracks?.().length || 0,
    });
    pcRef.current?.close();
    pcRef.current = null;
    pendingOfferRef.current = null;
    makingOfferRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setConnected(false);
    logProximity('cleanup complete');
  }, []);

  useEffect(() => {
    micOnRef.current = micOn;
  }, [micOn]);

  useEffect(() => {
    camOnRef.current = camOn;
  }, [camOn]);

  useEffect(() => {
    if (!socket) return;
    let mounted = true;
    const sessionId = ++sessionIdRef.current;
    logProximity('effect mounted', { sessionId, micOn: micOnRef.current, camOn: camOnRef.current });

    const isSessionActive = (pc) => {
      if (!mounted) return false;
      if (sessionIdRef.current !== sessionId) return false;
      if (!pc) return false;
      if (pcRef.current !== pc) return false;
      if (pc.signalingState === 'closed') return false;
      return true;
    };

    async function ensureLocalStream(pc) {
      if (!isSessionActive(pc)) return null;
      if (streamRef.current) {
        if (pc.getSenders().length === 0) {
          streamRef.current.getTracks().forEach((track) => pc.addTrack(track, streamRef.current));
          logAudioState("tracks re-attached to peer connection");
        }
        logProximity('using existing local stream', {
          sessionId,
          audioTrackCount: streamRef.current.getAudioTracks().length,
          videoTrackCount: streamRef.current.getVideoTracks().length,
        });
        return streamRef.current;
      }

      logProximity('requesting local media', { sessionId, micOn: micOnRef.current, camOn: camOnRef.current });

      const stream = await navigator.mediaDevices.getUserMedia({
        video: Boolean(camOnRef.current),
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (!mounted) {
        logProximity('stream request resolved after unmount, stopping tracks', { sessionId });
        stream.getTracks().forEach((t) => t.stop());
        return null;
      }

      if (!isSessionActive(pc)) {
        logProximity('stream request resolved for stale session, stopping tracks', { sessionId });
        stream.getTracks().forEach((t) => t.stop());
        return null;
      }

      const initialAudioTrack = stream.getAudioTracks()[0];
      const initialVideoTrack = stream.getVideoTracks()[0];
      if (initialAudioTrack) initialAudioTrack.enabled = Boolean(micOnRef.current);
      if (initialVideoTrack) initialVideoTrack.enabled = Boolean(camOnRef.current);

      streamRef.current = stream;
      onStreamReady?.(stream);
      onMicStateChange?.(initialAudioTrack?.enabled !== false);
      onCamStateChange?.(initialVideoTrack?.enabled !== false);
      logAudioState("init stream acquired");
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      logAudioState("tracks added to peer connection");
      return stream;
    }

    async function acceptOffer(offer) {
      const pc = pcRef.current;
      if (!pc) {
        logProximity('offer received before pc ready, queueing offer', { sessionId });
        pendingOfferRef.current = offer;
        return;
      }
      if (!isSessionActive(pc)) return;

      const offerCollision = makingOfferRef.current || pc.signalingState !== 'stable';
      if (offerCollision) {
        console.log("[mic-debug][proximity] offer collision detected, rolling back local description");
        try {
          await pc.setLocalDescription({ type: 'rollback' });
        } catch (_rollbackError) {
          return;
        }
      }

      console.log("[mic-debug][proximity] offer received");
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      logProximity('remote offer applied', { sessionId, signalingState: pc.signalingState });
      if (!isSessionActive(pc)) return;

      const localStream = await ensureLocalStream(pc);
      if (!localStream || !isSessionActive(pc)) return;

      const answer = await pc.createAnswer();
      if (!isSessionActive(pc)) return;
      await pc.setLocalDescription(answer);
      if (!isSessionActive(pc)) return;
      console.log("[mic-debug][proximity] local answer created");
      logProximity('emitting answer', { sessionId, hasSdp: Boolean(pc.localDescription?.sdp) });
      socket.emit('webrtc:answer', { answer: pc.localDescription });
    }

    async function initCall() {
      try {
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pc;

        pc.onicecandidate = (e) => {
          if (!e.candidate) return;
          logProximity('emitting ice-candidate', {
            sessionId,
            candidateType: e.candidate.type || null,
            protocol: e.candidate.protocol || null,
          });
          socket.emit('webrtc:ice-candidate', { candidate: e.candidate });
        };

        pc.ontrack = (e) => {
          console.log("[mic-debug][proximity] remote track received", {
            kinds: e.streams?.[0]?.getTracks?.().map((t) => t.kind) || [],
            track: {
              id: e.track?.id,
              kind: e.track?.kind,
              enabled: e.track?.enabled,
              muted: e.track?.muted,
              readyState: e.track?.readyState,
            },
          });
          if (remoteVideoRef.current && e.streams[0]) {
            remoteVideoRef.current.srcObject = e.streams[0];
            remoteVideoRef.current.play?.().catch(() => {
              console.warn("[mic-debug][proximity] remote autoplay blocked until user gesture");
            });
            const remoteAudioTracks = e.streams[0].getAudioTracks().map((t) => ({
              id: t.id,
              enabled: t.enabled,
              muted: t.muted,
              readyState: t.readyState,
            }));
            logProximity('remote stream attached', {
              remoteAudioTracks,
              remoteVideoTracks: e.streams[0].getVideoTracks().map((t) => ({
                id: t.id,
                enabled: t.enabled,
                muted: t.muted,
                readyState: t.readyState,
              })),
              remoteElementMuted: remoteVideoRef.current.muted,
              remoteElementVolume: remoteVideoRef.current.volume,
            });
            setConnected(true);
          }
        };

        pc.onconnectionstatechange = () => {
          console.log("[mic-debug][proximity] connection state", {
            connectionState: pc.connectionState,
            iceConnectionState: pc.iceConnectionState,
          });
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            setConnected(false);
          }
        };

        const logPeerStats = async () => {
          if (!pcRef.current || pcRef.current.signalingState === 'closed') return;
          try {
            const report = await pcRef.current.getStats();
            let outboundAudio = null;
            let inboundAudio = null;
            let selectedPair = null;

            report.forEach((stat) => {
              if (stat.type === 'outbound-rtp' && stat.kind === 'audio' && !stat.isRemote) {
                outboundAudio = {
                  packetsSent: stat.packetsSent,
                  bytesSent: stat.bytesSent,
                  retransmittedPacketsSent: stat.retransmittedPacketsSent,
                  targetBitrate: stat.targetBitrate,
                };
              }
              if (stat.type === 'inbound-rtp' && stat.kind === 'audio' && !stat.isRemote) {
                inboundAudio = {
                  packetsReceived: stat.packetsReceived,
                  packetsLost: stat.packetsLost,
                  bytesReceived: stat.bytesReceived,
                  jitter: stat.jitter,
                  audioLevel: stat.audioLevel,
                };
              }
              if (stat.type === 'candidate-pair' && stat.state === 'succeeded' && stat.nominated) {
                selectedPair = {
                  currentRoundTripTime: stat.currentRoundTripTime,
                  availableIncomingBitrate: stat.availableIncomingBitrate,
                  availableOutgoingBitrate: stat.availableOutgoingBitrate,
                };
              }
            });

            logProximity('rtp stats', {
              outboundAudio,
              inboundAudio,
              selectedPair,
              signalingState: pcRef.current.signalingState,
              connectionState: pcRef.current.connectionState,
              iceConnectionState: pcRef.current.iceConnectionState,
            });
          } catch (err) {
            logProximity('rtp stats failed', { message: err?.message || 'unknown' });
          }
        };

        if (!statsIntervalRef.current) {
          statsIntervalRef.current = setInterval(logPeerStats, 3000);
        }
        logPeerStats();

        const localStream = await ensureLocalStream(pc);
        if (!localStream || !isSessionActive(pc)) return;

        if (pendingOfferRef.current) {
          const queuedOffer = pendingOfferRef.current;
          pendingOfferRef.current = null;
          logProximity('processing queued offer instead of creating offer', { sessionId });
          await acceptOffer(queuedOffer);
          return;
        }

        makingOfferRef.current = true;
        if (!isSessionActive(pc)) {
          makingOfferRef.current = false;
          return;
        }
        const offer = await pc.createOffer();
        if (!isSessionActive(pc)) {
          makingOfferRef.current = false;
          return;
        }
        await pc.setLocalDescription(offer);
        if (!isSessionActive(pc)) {
          makingOfferRef.current = false;
          return;
        }
        makingOfferRef.current = false;
        console.log("[mic-debug][proximity] local offer created");
        logProximity('emitting offer', { sessionId, hasSdp: Boolean(pc.localDescription?.sdp) });
        socket.emit('webrtc:offer', { offer: pc.localDescription });
      } catch (e) {
        makingOfferRef.current = false;
        if (String(e?.name || '').includes('InvalidStateError') || String(e?.message || '').includes("signalingState is 'closed'")) {
          console.warn('[mic-debug][proximity] init ignored due to closed/stale peer connection');
          return;
        }
        console.error('[webrtc] init error:', e);
        setError(e.message || 'Camera/mic access denied');
      }
    }

    const onOffer = async ({ offer }) => {
      try {
        logProximity('socket on offer');
        await acceptOffer(offer);
      } catch (e) {
        console.error('[webrtc] answer error:', e);
      }
    };

    const onAnswer = async ({ answer }) => {
      try {
        if (!pcRef.current) return;
        if (pcRef.current.signalingState === 'closed') return;
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        console.log("[mic-debug][proximity] remote answer set");
        logProximity('remote answer applied', { signalingState: pcRef.current.signalingState });
        logAudioState("after remote answer");
      } catch (e) {
        console.error('[webrtc] remote desc error:', e);
      }
    };

    const onIce = async ({ candidate }) => {
      try {
        if (pcRef.current && candidate && pcRef.current.signalingState !== 'closed') {
          logProximity('socket on ice-candidate', {
            signalingState: pcRef.current.signalingState,
            candidateType: candidate?.type || null,
            protocol: candidate?.protocol || null,
          });
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch (e) {
        console.error('[webrtc] ice error:', e);
      }
    };

    const onHangup = () => {
      logProximity('socket on hangup');
      setRemoteMicOn(true);
      setRemoteCamOn(true);
      cleanup();
    };
    const onRemoteMediaState = ({ micOn: rMic, camOn: rCam }) => {
      if (typeof rMic === 'boolean') setRemoteMicOn(rMic);
      if (typeof rCam === 'boolean') setRemoteCamOn(rCam);
    };

    const onSocketConnect = () => {
      logProximity('socket connected event');
    };

    const onSocketDisconnect = (reason) => {
      logProximity('socket disconnected event', { reason });
    };

    socket.on('webrtc:offer', onOffer);
    socket.on('webrtc:answer', onAnswer);
    socket.on('webrtc:ice-candidate', onIce);
    socket.on('webrtc:hangup', onHangup);
    socket.on('media:state', onRemoteMediaState);
    socket.on('connect', onSocketConnect);
    socket.on('disconnect', onSocketDisconnect);

    initCall();

    return () => {
      mounted = false;
      logProximity('effect cleanup', { sessionId });
      socket.off('webrtc:offer', onOffer);
      socket.off('webrtc:answer', onAnswer);
      socket.off('webrtc:ice-candidate', onIce);
      socket.off('webrtc:hangup', onHangup);
      socket.off('media:state', onRemoteMediaState);
      socket.off('connect', onSocketConnect);
      socket.off('disconnect', onSocketDisconnect);
      socket.emit('webrtc:hangup');
      cleanup();
    };
  }, [socket, cleanup, onStreamReady, onMicStateChange, onCamStateChange]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream && !pcRef.current) return;
    applyMicEnabled(Boolean(micOn));
  }, [micOn, onMicStateChange]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = Boolean(camOn);
      onCamStateChange?.(videoTrack.enabled);
      socket?.emit('media:state', { micOn: micOnRef.current, camOn: Boolean(camOn) });
    }
  }, [camOn, onCamStateChange, socket]);

  useEffect(() => {
    let cancelled = false;
    async function ensureVideoTrack() {
      if (!pcRef.current || !streamRef.current || !camOn) return;
      const existing = streamRef.current.getVideoTracks()[0];
      if (existing) return;

      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (cancelled) {
          videoStream.getTracks().forEach((t) => t.stop());
          return;
        }

        const newVideoTrack = videoStream.getVideoTracks()[0];
        if (!newVideoTrack) return;
        streamRef.current.addTrack(newVideoTrack);
        pcRef.current.addTrack(newVideoTrack, streamRef.current);
        logProximity('video track recovered', { trackId: newVideoTrack.id });
        onCamStateChange?.(true);
        logAudioState("missing video track recovered and added");
      } catch (_e) {
        console.warn("[mic-debug][proximity] failed to recover missing video track");
      }
    }
    ensureVideoTrack();
    return () => {
      cancelled = true;
    };
  }, [camOn, onCamStateChange]);

  useEffect(() => {
    let cancelled = false;
    async function ensureAudioTrack() {
      if (!pcRef.current || !streamRef.current || !micOn) return;
      const existing = streamRef.current.getAudioTracks()[0];
      if (existing) return;

      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          audioStream.getTracks().forEach((t) => t.stop());
          return;
        }

        const newAudioTrack = audioStream.getAudioTracks()[0];
        if (!newAudioTrack) return;
        streamRef.current.addTrack(newAudioTrack);
        pcRef.current.addTrack(newAudioTrack, streamRef.current);
        logProximity('audio track recovered', { trackId: newAudioTrack.id });
        logAudioState("missing audio track recovered and added");
        onMicStateChange?.(true);
      } catch (_e) {
        console.warn("[mic-debug][proximity] failed to recover missing audio track");
        onMicStateChange?.(false);
      }
    }
    ensureAudioTrack();
    return () => {
      cancelled = true;
    };
  }, [micOn, onMicStateChange]);

  function handleClose() {
    socket?.emit('webrtc:hangup');
    cleanup();
    onStreamReady?.(null);
    onClose?.();
  }

  const smallBtn = {
    background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 8,
    width: 36, height: 36, cursor: 'pointer', fontSize: 16, color: '#e8e8f0',
  };

  return (
    <div style={overlayStyle}>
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
        <video ref={remoteVideoRef} autoPlay playsInline style={{ ...videoStyle, height: 170 }} />
        {/* Partner cam off */}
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
        {/* Partner mic off */}
        {connected && !remoteMicOn && (
          <div style={{
            position: 'absolute', top: 6, left: 8,
            background: 'rgba(239,68,68,0.85)', color: '#fff',
            fontSize: 9, fontWeight: 600, padding: '2px 6px', borderRadius: 6,
          }}>🔇 Muted</div>
        )}
      </div>
      <video ref={localVideoRef} autoPlay playsInline muted style={{ ...videoStyle, height: 90, opacity: 0.85 }} />

      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 4 }}>
        <button onClick={onToggleMic} style={{
          ...smallBtn,
          background: micOn ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.2)',
          color: micOn ? '#e8e8f0' : '#f87171',
        }}>{micOn ? '🎤' : '🔇'}</button>
        <button onClick={onToggleCam} style={{
          ...smallBtn,
          background: camOn ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.2)',
          color: camOn ? '#e8e8f0' : '#f87171',
        }}>{camOn ? '📷' : '🚫'}</button>
        <button onClick={handleClose} style={{
          ...smallBtn, background: 'rgba(239,68,68,0.2)', color: '#f87171',
        }}>✕</button>
      </div>
    </div>
  );
}
