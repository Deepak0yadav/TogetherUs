import { useEffect, useRef, useState, useCallback } from 'react';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

/** Socket event name presets */
export const WEBRTC_EVENTS = {
  offer: 'webrtc:offer',
  answer: 'webrtc:answer',
  ice: 'webrtc:ice-candidate',
  hangup: 'webrtc:hangup',
  mediaState: 'media:state',
};

export const PIP_EVENTS = {
  offer: 'pip:offer',
  answer: 'pip:answer',
  ice: 'pip:ice',
  hangup: 'pip:hangup',
  mediaState: 'pip:media-state',
};

/**
 * Shared WebRTC hook used by PipVideoCall, GardenVideoCall, and ProximityVideo.
 *
 * Handles: peer connection lifecycle, offer/answer/ICE signaling via Socket.IO,
 * offer-collision rollback, mid-call renegotiation (onnegotiationneeded),
 * local media acquisition, track enable/disable, and remote media-state signaling.
 */
export default function useWebRTC({
  socket,
  events = WEBRTC_EVENTS,
  initialMicOn = true,
  initialCamOn = true,
  onStreamReady,
  onMicStateChange,
  onCamStateChange,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef = useRef(null);
  const streamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingOfferRef = useRef(null);
  const makingOfferRef = useRef(false);
  const negotiationDoneRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [micOn, setMicOn] = useState(initialMicOn);
  const [camOn, setCamOn] = useState(initialCamOn);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(true);
  const [error, setError] = useState(null);

  // Stable refs so the main effect doesn't re-run when these change
  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);
  const eventsRef = useRef(events);
  const socketRef = useRef(socket);
  const initialMicRef = useRef(initialMicOn);
  const initialCamRef = useRef(initialCamOn);
  const cbRefs = useRef({ onStreamReady, onMicStateChange, onCamStateChange });

  useEffect(() => { micOnRef.current = micOn; }, [micOn]);
  useEffect(() => { camOnRef.current = camOn; }, [camOn]);
  useEffect(() => { eventsRef.current = events; });
  useEffect(() => { socketRef.current = socket; }, [socket]);
  useEffect(() => {
    cbRefs.current = { onStreamReady, onMicStateChange, onCamStateChange };
  }, [onStreamReady, onMicStateChange, onCamStateChange]);

  const attachRemoteStream = useCallback((stream) => {
    const el = remoteVideoRef.current;
    if (!el || !stream) return;
    el.srcObject = stream;
    const tryPlay = () => { el.play?.().catch(() => {}); };
    el.onloadedmetadata = tryPlay;
    el.oncanplay = tryPlay;
    requestAnimationFrame(tryPlay);
    stream.getTracks().forEach((t) => { t.onunmute = tryPlay; });
  }, []);

  // Re-attach streams on every render (handles React video element remounts)
  useEffect(() => {
    if (localVideoRef.current && streamRef.current)
      localVideoRef.current.srcObject = streamRef.current;
    if (remoteVideoRef.current && remoteStreamRef.current)
      attachRemoteStream(remoteStreamRef.current);
  });

  const cleanup = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    pendingOfferRef.current = null;
    makingOfferRef.current = false;
    negotiationDoneRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setConnected(false);
  }, []);

  /* ── Main WebRTC lifecycle ── */
  useEffect(() => {
    if (!socket) return;
    let mounted = true;
    const ev = eventsRef.current;
    const initMic = initialMicRef.current;
    const initCam = initialCamRef.current;

    const acceptOffer = async (offer) => {
      const pc = pcRef.current;
      if (!pc) { pendingOfferRef.current = offer; return; }
      if (pc.signalingState === 'closed') return;

      const collision = makingOfferRef.current || pc.signalingState !== 'stable';
      if (collision) {
        try { await pc.setLocalDescription({ type: 'rollback' }); }
        catch (_) { return; }
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit(ev.answer, { answer: pc.localDescription });
    };

    async function initCall() {
      try {
        // Always request both video + audio; toggle via track.enabled
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (!mounted) { stream.getTracks().forEach((t) => t.stop()); return; }

        const aTrack = stream.getAudioTracks()[0];
        const vTrack = stream.getVideoTracks()[0];
        if (aTrack) aTrack.enabled = Boolean(initMic);
        if (vTrack) vTrack.enabled = Boolean(initCam);

        streamRef.current = stream;
        const micState = aTrack?.enabled !== false;
        const camState = vTrack?.enabled !== false;
        setMicOn(micState);
        setCamOn(camState);
        micOnRef.current = micState;
        camOnRef.current = camState;
        cbRefs.current.onStreamReady?.(stream);
        cbRefs.current.onMicStateChange?.(micState);
        cbRefs.current.onCamStateChange?.(camState);
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;

        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pcRef.current = pc;
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        pc.onicecandidate = (e) => {
          if (e.candidate) socket.emit(ev.ice, { candidate: e.candidate });
        };

        pc.ontrack = (e) => {
          if (e.streams[0]) {
            remoteStreamRef.current = e.streams[0];
            attachRemoteStream(e.streams[0]);
            setConnected(true);
          }
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') negotiationDoneRef.current = true;
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')
            setConnected(false);
        };

        // Mid-call renegotiation — fires when tracks are added/removed after
        // the initial connection is established. Skipped during init because
        // the initial offer is created manually below.
        pc.onnegotiationneeded = async () => {
          if (!negotiationDoneRef.current) return;
          try {
            makingOfferRef.current = true;
            const offer = await pc.createOffer();
            if (pc.signalingState === 'closed') return;
            await pc.setLocalDescription(offer);
            socket.emit(ev.offer, { offer: pc.localDescription });
          } catch (e) {
            console.error('[useWebRTC] renegotiation error', e);
          } finally {
            makingOfferRef.current = false;
          }
        };

        // If an offer arrived before PC was ready, answer it instead of creating ours
        if (pendingOfferRef.current) {
          const queued = pendingOfferRef.current;
          pendingOfferRef.current = null;
          await acceptOffer(queued);
          return;
        }

        // Create initial offer
        makingOfferRef.current = true;
        try {
          // Small delay to reduce simultaneous-offer races at room join
          await new Promise((r) => setTimeout(r, 150));
          if (!mounted || !pcRef.current) return;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit(ev.offer, { offer: pc.localDescription });
        } finally {
          makingOfferRef.current = false;
        }
      } catch (e) {
        console.error('[useWebRTC] init error', e);
        if (mounted) setError(e.message || 'Camera/mic access denied');
      }
    }

    /* ── Socket event handlers ── */
    const onOffer = async ({ offer }) => {
      try { await acceptOffer(offer); }
      catch (e) { console.error('[useWebRTC] offer handler error', e); }
    };
    const onAnswer = async ({ answer }) => {
      try {
        const pc = pcRef.current;
        if (!pc || pc.signalingState === 'closed' || pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      } catch (e) { console.error('[useWebRTC] answer handler error', e); }
    };
    const onIce = async ({ candidate }) => {
      try {
        const pc = pcRef.current;
        if (pc && candidate && pc.signalingState !== 'closed')
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) { console.error('[useWebRTC] ice handler error', e); }
    };
    const onHangup = () => {
      setConnected(false);
      setRemoteMicOn(true);
      setRemoteCamOn(true);
    };
    const onMediaState = ({ micOn: rMic, camOn: rCam }) => {
      if (typeof rMic === 'boolean') setRemoteMicOn(rMic);
      if (typeof rCam === 'boolean') setRemoteCamOn(rCam);
    };

    socket.on(ev.offer, onOffer);
    socket.on(ev.answer, onAnswer);
    socket.on(ev.ice, onIce);
    socket.on(ev.hangup, onHangup);
    socket.on(ev.mediaState, onMediaState);
    initCall();

    return () => {
      mounted = false;
      socket.off(ev.offer, onOffer);
      socket.off(ev.answer, onAnswer);
      socket.off(ev.ice, onIce);
      socket.off(ev.hangup, onHangup);
      socket.off(ev.mediaState, onMediaState);
      socket.emit(ev.hangup);
      cleanup();
      cbRefs.current.onStreamReady?.(null);
    };
  }, [socket, cleanup, attachRemoteStream]);

  /* ── Media controls ── */
  const toggleMic = useCallback(() => {
    const tracks = streamRef.current?.getAudioTracks() || [];
    if (!tracks.length) return;
    const next = !micOnRef.current;
    tracks.forEach((t) => { t.enabled = next; });
    pcRef.current?.getSenders?.().forEach((s) => {
      if (s.track?.kind === 'audio') s.track.enabled = next;
    });
    setMicOn(next);
    micOnRef.current = next;
    cbRefs.current.onMicStateChange?.(next);
    socketRef.current?.emit(eventsRef.current.mediaState, { micOn: next, camOn: camOnRef.current });
  }, []);

  const toggleCam = useCallback(() => {
    const t = streamRef.current?.getVideoTracks()[0];
    if (!t) return;
    const next = !t.enabled;
    t.enabled = next;
    setCamOn(next);
    camOnRef.current = next;
    cbRefs.current.onCamStateChange?.(next);
    socketRef.current?.emit(eventsRef.current.mediaState, { micOn: micOnRef.current, camOn: next });
  }, []);

  const setMicEnabled = useCallback((enabled) => {
    const en = Boolean(enabled);
    const tracks = streamRef.current?.getAudioTracks() || [];
    tracks.forEach((t) => { t.enabled = en; });
    pcRef.current?.getSenders?.().forEach((s) => {
      if (s.track?.kind === 'audio') s.track.enabled = en;
    });
    setMicOn(en);
    micOnRef.current = en;
    cbRefs.current.onMicStateChange?.(en);
    socketRef.current?.emit(eventsRef.current.mediaState, { micOn: en, camOn: camOnRef.current });
  }, []);

  const setCamEnabled = useCallback((enabled) => {
    const en = Boolean(enabled);
    const t = streamRef.current?.getVideoTracks()[0];
    if (!t) return;
    t.enabled = en;
    setCamOn(en);
    camOnRef.current = en;
    cbRefs.current.onCamStateChange?.(en);
    socketRef.current?.emit(eventsRef.current.mediaState, { micOn: micOnRef.current, camOn: en });
  }, []);

  const hangup = useCallback(() => {
    socketRef.current?.emit(eventsRef.current.hangup);
    cleanup();
    cbRefs.current.onStreamReady?.(null);
  }, [cleanup]);

  return {
    localVideoRef,
    remoteVideoRef,
    remoteStreamRef,
    streamRef,
    pcRef,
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
    attachRemoteStream,
  };
}
