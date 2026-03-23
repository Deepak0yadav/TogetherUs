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

function getMediaErrorMessage(kind, error) {
  const label = kind === 'video' ? 'Camera' : 'Microphone';
  const name = error?.name || 'UnknownError';

  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return `${label} permission is blocked. Allow access and try again.`;
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return `${label} not found on this device.`;
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return `${label} is busy in another app. Close the other app and try again.`;
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return `${label} could not start with the requested settings.`;
  }

  return error?.message || `${label} could not be started.`;
}

/**
 * Shared WebRTC hook used by PipVideoCall, GardenVideoCall, and ProximityVideo.
 *
 * Handles: peer connection lifecycle, offer/answer/ICE signaling via Socket.IO,
 * offer-collision rollback, mid-call renegotiation (onnegotiationneeded),
 * local media acquisition, track enable/disable, and remote media-state signaling.
 */
export default function useWebRTC({
  socket,
  roomId,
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
  const pendingIceRef = useRef([]);
  const senderRefs = useRef({ audio: null, video: null });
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
  const roomIdRef = useRef(roomId);
  const initialMicRef = useRef(initialMicOn);
  const initialCamRef = useRef(initialCamOn);
  const cbRefs = useRef({ onStreamReady, onMicStateChange, onCamStateChange });

  useEffect(() => { micOnRef.current = micOn; }, [micOn]);
  useEffect(() => { camOnRef.current = camOn; }, [camOn]);
  useEffect(() => { eventsRef.current = events; });
  useEffect(() => { socketRef.current = socket; }, [socket]);
  useEffect(() => { roomIdRef.current = roomId; }, [roomId]);
  useEffect(() => {
    cbRefs.current = { onStreamReady, onMicStateChange, onCamStateChange };
  }, [onStreamReady, onMicStateChange, onCamStateChange]);

  const clearRemoteStream = useCallback(() => {
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const ensureLocalStream = useCallback(() => {
    if (!streamRef.current) {
      streamRef.current = new MediaStream();
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
    return streamRef.current;
  }, []);

  const flushPendingIceCandidates = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;

    const queuedCandidates = pendingIceRef.current.splice(0);
    for (const candidate of queuedCandidates) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }, []);

  const attachRemoteStream = useCallback((stream) => {
    const el = remoteVideoRef.current;
    if (!el || !stream) return;
    const tryPlay = () => { el.play?.().catch(() => {}); };
    // ✅ FIX #2: Set handlers BEFORE srcObject to catch metadata/canplay events
    el.onloadedmetadata = tryPlay;
    el.oncanplay = tryPlay;
    // ✅ FIX #5: Only attach unmuteHandler if track not already handled
    const attachedTracks = new Set();
    stream.getTracks().forEach((t) => {
      if (!attachedTracks.has(t.id)) {
        t.onunmute = tryPlay;
        attachedTracks.add(t.id);
      }
    });
    // ✅ Set srcObject AFTER handlers are registered
    el.srcObject = stream;
    requestAnimationFrame(tryPlay);
  }, []);

  // Re-attach streams on every render (handles React video element remounts)
  // ✅ FIX #1: Add proper dependency array to prevent unnecessary re-attachments
  useEffect(() => {
    if (localVideoRef.current && streamRef.current)
      localVideoRef.current.srcObject = streamRef.current;
    if (remoteVideoRef.current && remoteStreamRef.current)
      attachRemoteStream(remoteStreamRef.current);
  }, [attachRemoteStream]);

  const syncSenderTrack = useCallback(async (kind, track) => {
    const sender = senderRefs.current[kind];
    if (!sender) return;
    // ✅ Use replaceTrack to safely swap tracks on existing sender
    try {
      await sender.replaceTrack(track || null);
    } catch (e) {
      console.error('[useWebRTC] syncSenderTrack error', { kind, error: e.message });
    }
  }, []);

  const attachLocalTrack = useCallback(async (kind, track) => {
    if (!track) return null;

    const stream = ensureLocalStream();
    const existingTrack = kind === 'audio' ? stream.getAudioTracks()[0] : stream.getVideoTracks()[0];
    if (existingTrack && existingTrack.id !== track.id) {
      stream.removeTrack(existingTrack);
      existingTrack.stop();
    }

    if (!stream.getTracks().some((currentTrack) => currentTrack.id === track.id)) {
      stream.addTrack(track);
    }

    await syncSenderTrack(kind, track);
    return track;
  }, [ensureLocalStream, syncSenderTrack]);

  const acquireTrack = useCallback(async (kind) => {
    const constraints = kind === 'video' ? { video: true } : { audio: true };
    const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
    const track = kind === 'video' ? mediaStream.getVideoTracks()[0] : mediaStream.getAudioTracks()[0];

    mediaStream.getTracks().forEach((streamTrack) => {
      if (streamTrack !== track) {
        streamTrack.stop();
      }
    });

    return track || null;
  }, []);

  const cleanup = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    senderRefs.current = { audio: null, video: null };
    makingOfferRef.current = false;
    negotiationDoneRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    clearRemoteStream();
    setConnected(false);
  }, [clearRemoteStream]);

  /* ── Main WebRTC lifecycle ── */
  useEffect(() => {
    if (!socket) return;
    let mounted = true;
    const ev = eventsRef.current;
    const initMic = initialMicRef.current;
    const initCam = initialCamRef.current;

    const acceptOffer = async (offer, fromSocketId) => {
      const pc = pcRef.current;
      if (!pc) { pendingOfferRef.current = { offer, fromSocketId }; return; }
      if (pc.signalingState === 'closed') return;

      const collision = makingOfferRef.current || pc.signalingState !== 'stable';
      if (collision) {
        // Perfect negotiation: peer with larger socket.id is "polite" (yields).
        // The impolite peer keeps its own offer and ignores the incoming one.
        const polite = !fromSocketId || socket.id > fromSocketId;
        if (!polite) return;
        try { await pc.setLocalDescription({ type: 'rollback' }); }
        catch (_) { return; }
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      // ✅ Flush ICE candidates BEFORE creating answer to ensure proper SDP state
      await flushPendingIceCandidates();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      // ✅ Send answer after local description is set
      socket.emit(ev.answer, { answer: pc.localDescription, roomId: roomIdRef.current });
    };

    async function initCall() {
      try {
        const stream = ensureLocalStream();
        const acquireFailures = [];
        let aTrack = null;
        let vTrack = null;

        if (initMic) {
          try {
            aTrack = await acquireTrack('audio');
            if (!mounted) {
              aTrack?.stop();
              return;
            }
            if (aTrack) {
              aTrack.enabled = true;
              await attachLocalTrack('audio', aTrack);
            }
          } catch (error) {
            console.error('[useWebRTC] audio init error', error);
            acquireFailures.push(getMediaErrorMessage('audio', error));
          }
        }

        if (initCam) {
          try {
            vTrack = await acquireTrack('video');
            if (!mounted) {
              vTrack?.stop();
              return;
            }
            if (vTrack) {
              vTrack.enabled = true;
              await attachLocalTrack('video', vTrack);
            }
          } catch (error) {
            console.error('[useWebRTC] video init error', error);
            acquireFailures.push(getMediaErrorMessage('video', error));
          }
        }

        const micState = Boolean(aTrack && aTrack.enabled !== false);
        const camState = Boolean(vTrack && vTrack.enabled !== false);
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

        // Use addTrack when the track exists — this writes the correct msid
        // into the SDP so the remote ontrack event gets e.streams populated
        // and media actually flows in both directions.
        // Fall back to addTransceiver (no track) so the m= line is still
        // present in the offer for future track additions.
        if (aTrack) {
          senderRefs.current.audio = pc.addTrack(aTrack, stream);
        } else {
          senderRefs.current.audio = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
        }
        if (vTrack) {
          senderRefs.current.video = pc.addTrack(vTrack, stream);
        } else {
          senderRefs.current.video = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
        }
        setError(acquireFailures[0] || null);

        pc.onicecandidate = (e) => {
          // ✅ FIX: Only emit if candidate is present (null means gathering complete)
          if (e.candidate) socket.emit(ev.ice, { candidate: e.candidate, roomId: roomIdRef.current });
        };

        pc.ontrack = (e) => {
          if (e.streams?.[0]) {
            remoteStreamRef.current = e.streams[0];
          } else {
            // When addTransceiver is used without stream association,
            // e.streams can be empty — build remote stream manually.
            if (!remoteStreamRef.current) {
              remoteStreamRef.current = new MediaStream();
            }
            remoteStreamRef.current.addTrack(e.track);
          }
          // ✅ FIX #3: Defer attachment to ensure browser processing is complete
          requestAnimationFrame(() => {
            if (remoteStreamRef.current) {
              attachRemoteStream(remoteStreamRef.current);
            }
          });
          setConnected(true);
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            negotiationDoneRef.current = true;
            setConnected(true); // Fallback in case ontrack didn't fire
            // Broadcast our current mic/cam state so the remote peer shows
            // the correct indicators immediately (not just after a toggle).
            socket.emit(ev.mediaState, {
              micOn: micOnRef.current,
              camOn: camOnRef.current,
              roomId: roomIdRef.current,
            });
          }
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
            // ✅ Verify state before setting local description (handles race conditions)
            if (pc.signalingState === 'stable') {
              await pc.setLocalDescription(offer);
              socket.emit(ev.offer, { offer: pc.localDescription, roomId: roomIdRef.current });
            }
          } catch (e) {
            console.error('[useWebRTC] renegotiation error', e);
          } finally {
            makingOfferRef.current = false;
          }
        };

        // If an offer arrived before PC was ready, answer it instead of creating ours
        if (pendingOfferRef.current) {
          const { offer: queued, fromSocketId: queuedSocketId } = pendingOfferRef.current;
          pendingOfferRef.current = null;
          await acceptOffer(queued, queuedSocketId);
          return;
        }

        // ✅ FIX #4: Wait for both tracks to be ready before creating initial offer
        // Ensure PC has both audio and video senders registered
        const waitForTracksReady = () => {
          return new Promise((resolve) => {
            const checkReady = () => {
              const senders = pc.getSenders();
              const hasAudio = senders.some((s) => s.track?.kind === 'audio');
              const hasVideo = senders.some((s) => s.track?.kind === 'video');
              // All requested tracks must be present before proceeding
              const audioReady = !initMic || hasAudio;
              const videoReady = !initCam || hasVideo;
              if (audioReady && videoReady) {
                resolve();
              } else {
                requestAnimationFrame(checkReady);
              }
            };
            requestAnimationFrame(checkReady);
          });
        };

        // Create initial offer
        makingOfferRef.current = true;
        try {
          // ✅ Wait for both tracks to be properly added to peer connection
          await waitForTracksReady();
          // Small additional delay to reduce simultaneous-offer races
          await new Promise((r) => setTimeout(r, 150));
          if (!mounted || !pcRef.current) return;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit(ev.offer, { offer: pc.localDescription, roomId: roomIdRef.current });
        } finally {
          makingOfferRef.current = false;
        }
      } catch (e) {
        console.error('[useWebRTC] init error', e);
        if (mounted) setError(e.message || 'Camera/mic access denied');
      }
    }

    /* ── Socket event handlers ── */
    const onOffer = async ({ offer, fromSocketId }) => {
      try { await acceptOffer(offer, fromSocketId); }
      catch (e) { console.error('[useWebRTC] offer handler error', e); }
    };
    const onAnswer = async ({ answer }) => {
      try {
        const pc = pcRef.current;
        if (!pc || pc.signalingState === 'closed' || pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushPendingIceCandidates();
      } catch (e) { console.error('[useWebRTC] answer handler error', e); }
    };
    const onIce = async ({ candidate }) => {
      try {
        const pc = pcRef.current;
        if (!candidate) return;
        if (!pc || pc.signalingState === 'closed') return;
        if (!pc.remoteDescription) {
          pendingIceRef.current.push(candidate);
          return;
        }
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) { console.error('[useWebRTC] ice handler error', e); }
    };
    const onHangup = () => {
      pcRef.current?.close();
      pcRef.current = null;
      pendingOfferRef.current = null;
      pendingIceRef.current = [];
      negotiationDoneRef.current = false;
      clearRemoteStream();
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
      socket.emit(ev.hangup, { roomId: roomIdRef.current });
      cleanup();
      cbRefs.current.onStreamReady?.(null);
    };
  }, [socket, cleanup, attachRemoteStream, clearRemoteStream, flushPendingIceCandidates]);

  /* ── Media controls ── */
  const setMicEnabled = useCallback(async (enabled) => {
    const en = Boolean(enabled);
    let track = streamRef.current?.getAudioTracks?.()[0] || null;

    if (en && (!track || track.readyState === 'ended')) {
      try {
        track = await acquireTrack('audio');
        if (track) {
          track.enabled = true;
          await attachLocalTrack('audio', track);
        }
        setError(null);
      } catch (error) {
        console.error('[useWebRTC] mic acquire error', error);
        setError(getMediaErrorMessage('audio', error));
        setMicOn(false);
        micOnRef.current = false;
        cbRefs.current.onMicStateChange?.(false);
        socketRef.current?.emit(eventsRef.current.mediaState, { micOn: false, camOn: camOnRef.current, roomId: roomIdRef.current });
        return;
      }
    }

    if (track) {
      await attachLocalTrack('audio', track);
      track.enabled = en;
    }

    setMicOn(en && Boolean(track));
    micOnRef.current = en && Boolean(track);
    cbRefs.current.onMicStateChange?.(en && Boolean(track));
    socketRef.current?.emit(eventsRef.current.mediaState, {
      micOn: en && Boolean(track),
      camOn: camOnRef.current,
      roomId: roomIdRef.current,
    });
  }, [acquireTrack, attachLocalTrack]);

  const setCamEnabled = useCallback(async (enabled) => {
    const en = Boolean(enabled);
    let track = streamRef.current?.getVideoTracks?.()[0] || null;

    if (en && (!track || track.readyState === 'ended')) {
      try {
        track = await acquireTrack('video');
        if (track) {
          track.enabled = true;
          await attachLocalTrack('video', track);
        }
        setError(null);
      } catch (error) {
        console.error('[useWebRTC] cam acquire error', error);
        setError(getMediaErrorMessage('video', error));
        setCamOn(false);
        camOnRef.current = false;
        cbRefs.current.onCamStateChange?.(false);
        socketRef.current?.emit(eventsRef.current.mediaState, { micOn: micOnRef.current, camOn: false, roomId: roomIdRef.current });
        return;
      }
    }

    if (track) {
      await attachLocalTrack('video', track);
      track.enabled = en;
    }

    setCamOn(en && Boolean(track));
    camOnRef.current = en && Boolean(track);
    cbRefs.current.onCamStateChange?.(en && Boolean(track));
    socketRef.current?.emit(eventsRef.current.mediaState, {
      micOn: micOnRef.current,
      camOn: en && Boolean(track),
      roomId: roomIdRef.current,
    });
  }, [acquireTrack, attachLocalTrack]);

  const toggleMic = useCallback(async () => {
    await setMicEnabled(!micOnRef.current);
  }, [setMicEnabled]);

  const toggleCam = useCallback(async () => {
    await setCamEnabled(!camOnRef.current);
  }, [setCamEnabled]);

  const hangup = useCallback(() => {
    socketRef.current?.emit(eventsRef.current.hangup, { roomId: roomIdRef.current });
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
