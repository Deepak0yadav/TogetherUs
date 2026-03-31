import { useEffect, useRef, useState, useCallback } from 'react';
import { WEBRTC_ICE_SERVERS } from '../lib/webrtcConfig';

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
  cameraRequest: 'pip:camera-request',
  cameraRequestResponse: 'pip:camera-request-response',
};

export const GARDEN_EVENTS = {
  offer: 'garden:offer',
  answer: 'garden:answer',
  ice: 'garden:ice',
  hangup: 'garden:hangup',
  mediaState: 'garden:media-state',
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
  debugLabel = null,
  restartOnRemoteHangup = true,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pcRef = useRef(null);
  const streamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingOfferRef = useRef(null);
  const pendingIceRef = useRef([]);
  const senderRefs = useRef({ audio: null, video: null });
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const isSettingRemoteAnswerPendingRef = useRef(false);
  const suppressCleanupHangupRef = useRef(false);
  const iceRestartTimeoutRef = useRef(null);
  const iceRestartRequestedRef = useRef(false);

  const [connected, setConnected] = useState(false);
  const [micOn, setMicOn] = useState(initialMicOn);
  const [camOn, setCamOn] = useState(initialCamOn);
  const [remoteMicOn, setRemoteMicOn] = useState(true);
  const [remoteCamOn, setRemoteCamOn] = useState(true);
  const [error, setError] = useState(null);
  const [sessionNonce, setSessionNonce] = useState(0);

  // Stable refs so the main effect doesn't re-run when these change
  const micOnRef = useRef(micOn);
  const camOnRef = useRef(camOn);
  const eventsRef = useRef(events);
  const socketRef = useRef(socket);
  const roomIdRef = useRef(roomId);
  const initialMicRef = useRef(initialMicOn);
  const initialCamRef = useRef(initialCamOn);
  const debugLabelRef = useRef(debugLabel);
  const restartOnRemoteHangupRef = useRef(restartOnRemoteHangup);
  const cbRefs = useRef({ onStreamReady, onMicStateChange, onCamStateChange });

  useEffect(() => { micOnRef.current = micOn; }, [micOn]);
  useEffect(() => { camOnRef.current = camOn; }, [camOn]);
  useEffect(() => { eventsRef.current = events; }, [events]);
  useEffect(() => { socketRef.current = socket; }, [socket]);
  useEffect(() => { roomIdRef.current = roomId; }, [roomId]);
  useEffect(() => { initialMicRef.current = initialMicOn; }, [initialMicOn]);
  useEffect(() => { initialCamRef.current = initialCamOn; }, [initialCamOn]);
  useEffect(() => { debugLabelRef.current = debugLabel; }, [debugLabel]);
  useEffect(() => {
    restartOnRemoteHangupRef.current = restartOnRemoteHangup;
  }, [restartOnRemoteHangup]);
  useEffect(() => {
    cbRefs.current = { onStreamReady, onMicStateChange, onCamStateChange };
  }, [onStreamReady, onMicStateChange, onCamStateChange]);

  const debugLog = useCallback((level, message, details = {}) => {
    if (!debugLabelRef.current) return;

    const logger =
      typeof console[level] === 'function' ? console[level] : console.log;
    logger(`[${debugLabelRef.current}][webrtc] ${message}`, details);
  }, []);

  const describeIceCandidate = useCallback((candidateLike) => {
    const raw = candidateLike?.candidate || candidateLike || '';
    const parts = String(raw).trim().split(' ');
    return {
      foundation: parts[0] || null,
      protocol: parts[2] || null,
      address: parts[4] || null,
      port: parts[5] || null,
      type: parts[7] || null,
    };
  }, []);

  const isPayloadForRoom = useCallback((payload) => {
    if (!payload || payload.roomId === undefined || payload.roomId === null) {
      return true;
    }
    return String(payload.roomId) === String(roomIdRef.current ?? '');
  }, []);

  const clearRemoteStream = useCallback(() => {
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
  }, []);

  const ensureRemoteStream = useCallback(() => {
    if (!remoteStreamRef.current) {
      remoteStreamRef.current = new MediaStream();
    }
    return remoteStreamRef.current;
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

  const attachMediaElement = useCallback((element, stream, kind) => {
    if (!element || !stream) return;

    // On mobile, video elements MUST be muted for autoplay to work.
    // Audio tracks are played via a separate Audio element (remoteAudioRef).
    // Only mute video elements, not the audio element.
    const isVideoElement = element.tagName === 'VIDEO';

    let retryBound = false;
    const retryEvents = ['pointerdown', 'touchstart', 'keydown', 'click'];
    const detachRetryListeners = () => {
      if (!retryBound) return;
      retryEvents.forEach((eventName) => {
        window.removeEventListener(eventName, tryPlayAfterInteraction, true);
      });
      retryBound = false;
    };
    const tryPlayAfterInteraction = () => {
      const playAttempt = element.play?.();
      if (playAttempt?.catch) {
        playAttempt
          .then(() => {
            detachRetryListeners();
            debugLog('info', `${kind} playback resumed after user interaction`);
          })
          .catch((playError) => {
            debugLog('warn', `${kind} playback still blocked after interaction`, {
              message: playError?.message || playError,
            });
          });
        return;
      }
      detachRetryListeners();
    };
    const tryPlay = () => {
      const playAttempt = element.play?.();
      if (playAttempt?.catch) {
        playAttempt.catch((playError) => {
          debugLog('warn', `${kind} playback was blocked, waiting for user interaction`, {
            message: playError?.message || playError,
          });
          if (retryBound) return;
          retryBound = true;
          retryEvents.forEach((eventName) => {
            window.addEventListener(eventName, tryPlayAfterInteraction, true);
          });
        });
      }
    };

    // Video elements MUST be muted for mobile autoplay policy compliance.
    // Audio-only elements can be unmuted.
    element.muted = isVideoElement;
    element.autoplay = true;
    if (isVideoElement) {
      element.setAttribute('playsinline', '');
      element.playsInline = true;
    }
    element.onloadedmetadata = tryPlay;
    element.oncanplay = tryPlay;

    const attachedTracks = new Set();
    stream.getTracks().forEach((track) => {
      if (!attachedTracks.has(track.id)) {
        track.onunmute = tryPlay;
        attachedTracks.add(track.id);
      }
    });

    element.srcObject = stream;
    requestAnimationFrame(tryPlay);
  }, [debugLog]);

  const attachRemoteStream = useCallback((stream) => {
    if (!stream) return;

    // The video element must stay muted (mobile autoplay policy).
    // It receives the FULL stream so both video and audio tracks are registered,
    // but since it's muted, no audio is heard from it.
    if (remoteVideoRef.current && stream.getVideoTracks().length > 0) {
      attachMediaElement(remoteVideoRef.current, stream, 'remote video');
    }

    // The audio element is DOM-mounted (not via new Audio()) and unmuted.
    // It plays the audio from the remote stream independently of the video.
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.srcObject = stream;
      const audioPlayPromise = remoteAudioRef.current.play?.();
      if (audioPlayPromise?.catch) {
        audioPlayPromise.catch((err) => {
          debugLog('warn', 'remote audio autoplay blocked', { message: err?.message });
          // Try to play on next user interaction
          const unblock = () => {
            remoteAudioRef.current?.play?.().catch(() => {});
            window.removeEventListener('touchstart', unblock, true);
            window.removeEventListener('click', unblock, true);
          };
          window.addEventListener('touchstart', unblock, { once: true, capture: true });
          window.addEventListener('click', unblock, { once: true, capture: true });
        });
      }
    }
  }, [attachMediaElement, debugLog]);

  useEffect(() => {
    // Note: remoteAudioRef is now a real DOM <audio> element rendered by the
    // consumer component (PipVideoCall, GardenVideoCall). We do NOT create a
    // phantom `new Audio()` here because iOS Safari blocks those.
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
    if (remoteStreamRef.current) {
      attachRemoteStream(remoteStreamRef.current);
    }
  }, [attachRemoteStream]);

  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      if (localVideoRef.current.srcObject !== streamRef.current) {
        localVideoRef.current.srcObject = streamRef.current;
      }
    }
    if (remoteStreamRef.current) {
      const remoteVideoEl = remoteVideoRef.current;
      const remoteAudioEl = remoteAudioRef.current;

      if (remoteVideoEl && remoteVideoEl.srcObject !== remoteStreamRef.current) {
        attachRemoteStream(remoteStreamRef.current);
      }
      if (remoteAudioEl && remoteAudioEl.srcObject !== remoteStreamRef.current) {
        attachRemoteStream(remoteStreamRef.current);
      }
    }
  });

  const syncSenderTrack = useCallback(async (kind, track) => {
    const sender = senderRefs.current[kind];
    if (!sender) return;

    try {
      await sender.replaceTrack(track || null);
    } catch (e) {
      console.error('[useWebRTC] syncSenderTrack error', {
        kind,
        error: e?.message || e,
      });
    }
  }, []);

  const attachLocalTrack = useCallback(async (kind, track) => {
    if (!track) return null;

    const stream = ensureLocalStream();
    const existingTrack =
      kind === 'audio' ? stream.getAudioTracks()[0] : stream.getVideoTracks()[0];

    if (existingTrack && existingTrack.id !== track.id) {
      stream.removeTrack(existingTrack);
      existingTrack.stop();
    }

    if (!stream.getTracks().some((currentTrack) => currentTrack.id === track.id)) {
      stream.addTrack(track);
    }

    track.onended = () => {
      if (!streamRef.current) return;
      const activeTrack =
        kind === 'audio'
          ? streamRef.current.getAudioTracks()[0]
          : streamRef.current.getVideoTracks()[0];
      if (!activeTrack || activeTrack.id !== track.id) return;

      const nextMic = kind === 'audio' ? false : micOnRef.current;
      const nextCam = kind === 'video' ? false : camOnRef.current;

      if (kind === 'audio') {
        setMicOn(false);
        micOnRef.current = false;
        cbRefs.current.onMicStateChange?.(false);
      }
      if (kind === 'video') {
        setCamOn(false);
        camOnRef.current = false;
        cbRefs.current.onCamStateChange?.(false);
      }

      socketRef.current?.emit(eventsRef.current.mediaState, {
        micOn: nextMic,
        camOn: nextCam,
        roomId: roomIdRef.current,
      });
    };

    await syncSenderTrack(kind, track);
    return track;
  }, [ensureLocalStream, syncSenderTrack]);

  const acquireTrack = useCallback(async (kind) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    const videoConstraints = isMobile
      ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
      : true;
    const constraints = kind === 'video' ? { video: videoConstraints } : { audio: true };

    let mediaStream;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (constraintError) {
      // Fallback to bare constraint if the ideal settings are rejected (e.g. older Android)
      if (kind === 'video') {
        debugLog('warn', 'video with ideal constraints failed, retrying with bare {video:true}', {
          message: constraintError?.message,
        });
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
      } else {
        throw constraintError;
      }
    }

    const track =
      kind === 'video'
        ? mediaStream.getVideoTracks()[0]
        : mediaStream.getAudioTracks()[0];

    mediaStream.getTracks().forEach((streamTrack) => {
      if (streamTrack !== track) {
        streamTrack.stop();
      }
    });

    return track || null;
  }, [debugLog]);

  const acquireInitialMedia = useCallback(async ({ audio, video }) => {
    if (!audio && !video) {
      return { stream: null, audioTrack: null, videoTrack: null };
    }

    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;
    const videoConstraints = video
      ? (isMobile ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : true)
      : false;

    let mediaStream;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio, video: videoConstraints });
    } catch (constraintError) {
      if (video) {
        // Fallback to bare video:true if the preferred mobile constraints fail
        debugLog('warn', 'initial media with ideal constraints failed, retrying bare', {
          message: constraintError?.message,
        });
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio, video: true });
      } else {
        throw constraintError;
      }
    }

    return {
      stream: mediaStream,
      audioTrack: mediaStream.getAudioTracks?.()[0] || null,
      videoTrack: mediaStream.getVideoTracks?.()[0] || null,
    };
  }, [debugLog]);

  const cleanup = useCallback(() => {
    if (iceRestartTimeoutRef.current) {
      clearTimeout(iceRestartTimeoutRef.current);
      iceRestartTimeoutRef.current = null;
    }

    pcRef.current?.close();
    pcRef.current = null;
    pendingOfferRef.current = null;
    pendingIceRef.current = [];
    senderRefs.current = { audio: null, video: null };
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    isSettingRemoteAnswerPendingRef.current = false;
    iceRestartRequestedRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }

    clearRemoteStream();
    setConnected(false);
  }, [clearRemoteStream]);

  useEffect(() => {
    if (!socket) {
      debugLog('warn', 'skipping init because socket is unavailable');
      return;
    }

    const normalizedRoomId = String(roomIdRef.current ?? '').trim();
    if (!normalizedRoomId) {
      debugLog('warn', 'skipping init because roomId is missing');
      return;
    }

    let mounted = true;
    suppressCleanupHangupRef.current = false;
    const ev = eventsRef.current;
    const initMic = initialMicRef.current;
    const initCam = initialCamRef.current;
    debugLog('info', 'mounting call session', {
      roomId: normalizedRoomId,
      micOn: initMic,
      camOn: initCam,
    });

    const scheduleIceRestart = (pc) => {
      if (!pc || pc.signalingState === 'closed' || iceRestartRequestedRef.current) {
        return;
      }

      iceRestartRequestedRef.current = true;
      try {
        pc.restartIce();
      } catch (restartError) {
        console.error('[useWebRTC] restartIce error', restartError);
        iceRestartRequestedRef.current = false;
      }
    };

    const acceptDescription = async (description, fromSocketId) => {
      if (!description?.type || !description?.sdp) {
        debugLog('warn', 'dropping invalid session description', {
          type: description?.type || null,
          roomId: roomIdRef.current,
        });
        return;
      }
      const pc = pcRef.current;
      if (!pc) {
        debugLog('info', 'queueing description until peer connection is ready', {
          type: description?.type || 'unknown',
        });
        pendingOfferRef.current = { offer: description, fromSocketId };
        return;
      }
      if (pc.signalingState === 'closed') return;

      const readyForOffer =
        !makingOfferRef.current &&
        (pc.signalingState === 'stable' ||
          isSettingRemoteAnswerPendingRef.current);
      const offerCollision =
        description?.type === 'offer' && !readyForOffer;
      const polite =
        !fromSocketId || String(socket.id).localeCompare(String(fromSocketId)) > 0;

      ignoreOfferRef.current = !polite && offerCollision;
      if (ignoreOfferRef.current) {
        debugLog('warn', 'ignoring colliding offer from impolite peer', {
          signalingState: pc.signalingState,
        });
        return;
      }

      isSettingRemoteAnswerPendingRef.current = description?.type === 'answer';
      try {
        const rtcDescription = new RTCSessionDescription(description);

        // Perfect negotiation: when both peers offer at once, the polite peer
        // rolls back its local offer before accepting the remote one.
        if (rtcDescription.type === 'offer' && offerCollision) {
          debugLog('info', 'rolling back local offer to resolve collision', {
            signalingState: pc.signalingState,
            fromSocketId: fromSocketId || null,
          });
          await Promise.all([
            pc.setLocalDescription({ type: 'rollback' }),
            pc.setRemoteDescription(rtcDescription),
          ]);
        } else {
          await pc.setRemoteDescription(rtcDescription);
        }

        debugLog('info', 'accepted remote session description', {
          type: description?.type || 'unknown',
          signalingState: pc.signalingState,
        });
      } finally {
        isSettingRemoteAnswerPendingRef.current = false;
      }

      await flushPendingIceCandidates();

      if (description?.type === 'offer') {
        await pc.setLocalDescription();
        debugLog('info', 'emitting answer', {
          signalingState: pc.signalingState,
          roomId: roomIdRef.current,
        });
        socket.emit(ev.answer, {
          answer: pc.localDescription,
          roomId: roomIdRef.current,
        });
      }
    };

    async function initCall() {
      try {
        const stream = ensureLocalStream();
        const acquireFailures = [];
        let audioTrack = null;
        let videoTrack = null;

        try {
          const initialMedia = await acquireInitialMedia({
            audio: initMic,
            video: initCam,
          });

          if (!mounted) {
            initialMedia.audioTrack?.stop();
            initialMedia.videoTrack?.stop();
            initialMedia.stream?.getTracks?.().forEach((track) => track.stop());
            return;
          }

          audioTrack = initialMedia.audioTrack;
          videoTrack = initialMedia.videoTrack;

          if (audioTrack) {
            audioTrack.enabled = true;
            await attachLocalTrack('audio', audioTrack);
            debugLog('info', 'local audio track acquired for init', {
              trackId: audioTrack.id,
              readyState: audioTrack.readyState,
              enabled: audioTrack.enabled,
              muted: audioTrack.muted,
            });
          } else if (initMic) {
            acquireFailures.push('Microphone could not be started.');
          }

          if (videoTrack) {
            videoTrack.enabled = true;
            await attachLocalTrack('video', videoTrack);
            debugLog('info', 'local video track acquired for init', {
              trackId: videoTrack.id,
              readyState: videoTrack.readyState,
              enabled: videoTrack.enabled,
              muted: videoTrack.muted,
            });
          } else if (initCam) {
            acquireFailures.push('Camera could not be started.');
          }
        } catch (acquireError) {
          console.error('[useWebRTC] initial media init error', acquireError);
          if (initMic) {
            acquireFailures.push(getMediaErrorMessage('audio', acquireError));
          }
          if (initCam) {
            acquireFailures.push(getMediaErrorMessage('video', acquireError));
          }
        }

        const micState = Boolean(audioTrack && audioTrack.enabled !== false);
        const camState = Boolean(videoTrack && videoTrack.enabled !== false);
        setMicOn(micState);
        setCamOn(camState);
        micOnRef.current = micState;
        camOnRef.current = camState;
        cbRefs.current.onStreamReady?.(stream);
        cbRefs.current.onMicStateChange?.(micState);
        cbRefs.current.onCamStateChange?.(camState);

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        const pc = new RTCPeerConnection({ iceServers: WEBRTC_ICE_SERVERS });
        pcRef.current = pc;
        setError(acquireFailures[0] || null);
        debugLog('info', 'peer connection created', {
          roomId: roomIdRef.current,
          hadAcquireFailures: acquireFailures.length > 0,
        });

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            debugLog('info', 'emitting local ICE candidate', {
              roomId: roomIdRef.current,
              candidate: describeIceCandidate(event.candidate),
            });
            socket.emit(ev.ice, {
              candidate: event.candidate,
              roomId: roomIdRef.current,
            });
          }
        };

        pc.ontrack = (event) => {
          const remoteStream = ensureRemoteStream();

          // Drop stale ended tracks so camera restart doesn't leave the element
          // bound to a dead track after remote cam off/on.
          remoteStream.getTracks().forEach((existingTrack) => {
            if (
              existingTrack.kind === event.track.kind &&
              existingTrack.readyState === 'ended'
            ) {
              remoteStream.removeTrack(existingTrack);
            }
          });

          if (event.streams?.[0]) {
            event.streams[0].getTracks().forEach((incomingTrack) => {
              const alreadyAttached = remoteStream
                .getTracks()
                .some((existingTrack) => existingTrack.id === incomingTrack.id);

              if (!alreadyAttached) {
                remoteStream.addTrack(incomingTrack);
              }
            });
          }

          const hasTrack = remoteStream
            .getTracks()
            .some((existingTrack) => existingTrack.id === event.track.id);
          if (!hasTrack) {
            remoteStream.addTrack(event.track);
          }

          debugLog('info', 'received remote track', {
            kind: event.track?.kind || 'unknown',
            trackId: event.track?.id || null,
            remoteTrackKinds: remoteStream.getTracks().map((track) => ({
              id: track.id,
              kind: track.kind,
              readyState: track.readyState,
            })),
          });

          event.track.onended = () => {
            debugLog('info', 'remote track ended', {
              kind: event.track?.kind || 'unknown',
              trackId: event.track?.id || null,
            });

            if (remoteStreamRef.current) {
              remoteStreamRef.current.removeTrack(event.track);
              requestAnimationFrame(() => {
                if (remoteStreamRef.current) {
                  attachRemoteStream(remoteStreamRef.current);
                }
              });
            }
          };

          requestAnimationFrame(() => {
            if (remoteStreamRef.current) {
              attachRemoteStream(remoteStreamRef.current);
            }
          });
          setConnected(true);
        };

        pc.onconnectionstatechange = () => {
          debugLog('info', 'connection state changed', {
            connectionState: pc.connectionState,
            iceConnectionState: pc.iceConnectionState,
            signalingState: pc.signalingState,
          });

          if (iceRestartTimeoutRef.current) {
            clearTimeout(iceRestartTimeoutRef.current);
            iceRestartTimeoutRef.current = null;
          }

          if (pc.connectionState === 'connected') {
            iceRestartRequestedRef.current = false;
            setConnected(true);
            setError(null);
            socket.emit(ev.mediaState, {
              micOn: micOnRef.current,
              camOn: camOnRef.current,
              roomId: roomIdRef.current,
            });
          }

          if (pc.connectionState === 'disconnected') {
            setConnected(false);
            iceRestartTimeoutRef.current = setTimeout(() => {
              if (pcRef.current === pc && pc.connectionState === 'disconnected') {
                scheduleIceRestart(pc);
              }
            }, 3000);
          }

          if (pc.connectionState === 'failed') {
            setConnected(false);
            scheduleIceRestart(pc);
          }

          if (pc.connectionState === 'closed') {
            setConnected(false);
          }
        };

        pc.oniceconnectionstatechange = () => {
          debugLog('info', 'ice connection state changed', {
            iceConnectionState: pc.iceConnectionState,
          });
          if (pc.iceConnectionState === 'failed') {
            scheduleIceRestart(pc);
          }
        };

        pc.onnegotiationneeded = async () => {
          try {
            makingOfferRef.current = true;
            if (pc.signalingState === 'closed') return;
            if (pc.signalingState === 'stable') {
              await pc.setLocalDescription();
              debugLog('info', 'emitting offer', {
                signalingState: pc.signalingState,
                roomId: roomIdRef.current,
              });
              socket.emit(ev.offer, {
                offer: pc.localDescription,
                roomId: roomIdRef.current,
              });
            }
          } catch (renegotiationError) {
            console.error('[useWebRTC] renegotiation error', renegotiationError);
          } finally {
            makingOfferRef.current = false;
          }
        };

        if (audioTrack) {
          senderRefs.current.audio = pc.addTrack(audioTrack, stream);
          debugLog('info', 'attached local audio sender', {
            trackId: audioTrack.id,
            readyState: audioTrack.readyState,
            enabled: audioTrack.enabled,
          });
        } else {
          senderRefs.current.audio = pc.addTransceiver('audio', {
            direction: 'sendrecv',
          }).sender;
          debugLog('warn', 'audio sender created without local track');
        }

        if (videoTrack) {
          senderRefs.current.video = pc.addTrack(videoTrack, stream);
        } else {
          senderRefs.current.video = pc.addTransceiver('video', {
            direction: 'sendrecv',
          }).sender;
        }

        if (pendingOfferRef.current) {
          const { offer: queuedOffer, fromSocketId } = pendingOfferRef.current;
          pendingOfferRef.current = null;
          await acceptDescription(queuedOffer, fromSocketId);
        }
      } catch (initError) {
        console.error('[useWebRTC] init error', initError);
        debugLog('error', 'call init failed', {
          message: initError?.message || initError,
        });
        if (mounted) {
          setError(initError?.message || 'Camera/mic access denied');
        }
      }
    }

    const onOffer = async (payload = {}) => {
      try {
        if (!isPayloadForRoom(payload)) return;
        const { offer, fromSocketId } = payload;
        if (!offer) return;
        debugLog('info', 'received offer', {
          fromSocketId: fromSocketId || null,
          signalingState: pcRef.current?.signalingState || 'no-pc',
          roomId: roomIdRef.current,
        });
        await acceptDescription(offer, fromSocketId);
      } catch (offerError) {
        console.error('[useWebRTC] offer handler error', offerError);
      }
    };

    const onAnswer = async (payload = {}) => {
      try {
        if (!isPayloadForRoom(payload)) return;
        const { answer } = payload;
        if (!answer) return;
        const pc = pcRef.current;
        if (!pc || pc.signalingState === 'closed') {
          debugLog('warn', 'dropping answer because peer connection is closed');
          return;
        }

        debugLog('info', 'received answer', {
          signalingState: pc.signalingState,
          roomId: roomIdRef.current,
        });
        await acceptDescription(answer);
      } catch (answerError) {
        console.error('[useWebRTC] answer handler error', answerError);
      }
    };

    const onIce = async (payload = {}) => {
      try {
        const pc = pcRef.current;
        if (!isPayloadForRoom(payload)) return;
        const { candidate } = payload;
        if (!candidate) return;
        debugLog('info', 'received ICE candidate', {
          signalingState: pc?.signalingState || 'no-pc',
          hasRemoteDescription: Boolean(pc?.remoteDescription),
          candidate: describeIceCandidate(candidate),
        });
        if (!pc || pc.signalingState === 'closed') {
          debugLog('info', 'queueing ICE candidate until peer connection is ready');
          pendingIceRef.current.push(candidate);
          return;
        }
        if (!pc.remoteDescription) {
          debugLog('info', 'queueing ICE candidate until remote description is set');
          pendingIceRef.current.push(candidate);
          return;
        }
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
        debugLog('info', 'applied remote ICE candidate', {
          signalingState: pc.signalingState,
          iceConnectionState: pc.iceConnectionState,
        });
      } catch (iceError) {
        if (!ignoreOfferRef.current) {
          console.error('[useWebRTC] ice handler error', iceError);
        }
      }
    };

    const onHangup = (payload = {}) => {
      if (!isPayloadForRoom(payload)) return;
      const shouldRestart = restartOnRemoteHangupRef.current;
      debugLog('info', 'received remote hangup', {
        restartOnRemoteHangup: shouldRestart,
      });
      cleanup();
      setRemoteMicOn(true);
      setRemoteCamOn(true);
      setError(null);
      cbRefs.current.onStreamReady?.(null);
      suppressCleanupHangupRef.current = true;
      if (shouldRestart) {
        setSessionNonce((value) => value + 1);
      }
    };

    const onMediaState = (payload = {}) => {
      if (!isPayloadForRoom(payload)) return;
      const { micOn: remoteMic, camOn: remoteCam } = payload;
      if (typeof remoteMic === 'boolean') setRemoteMicOn(remoteMic);
      if (typeof remoteCam === 'boolean') setRemoteCamOn(remoteCam);
    };

    const onSocketConnect = () => {
      if (!pcRef.current || pcRef.current.signalingState === 'closed') return;
      socket.emit(ev.mediaState, {
        micOn: micOnRef.current,
        camOn: camOnRef.current,
        roomId: roomIdRef.current,
      });
      if (streamRef.current && localVideoRef.current) {
        localVideoRef.current.srcObject = streamRef.current;
      }
      if (remoteStreamRef.current) {
        attachRemoteStream(remoteStreamRef.current);
      }
    };

    socket.on(ev.offer, onOffer);
    socket.on(ev.answer, onAnswer);
    socket.on(ev.ice, onIce);
    socket.on(ev.hangup, onHangup);
    socket.on(ev.mediaState, onMediaState);
    socket.on('connect', onSocketConnect);
    initCall();

    return () => {
      mounted = false;
      debugLog('info', 'tearing down call session', {
        roomId: roomIdRef.current,
      });
      socket.off(ev.offer, onOffer);
      socket.off(ev.answer, onAnswer);
      socket.off(ev.ice, onIce);
      socket.off(ev.hangup, onHangup);
      socket.off(ev.mediaState, onMediaState);
      socket.off('connect', onSocketConnect);

      const shouldEmitHangup = !suppressCleanupHangupRef.current;
      suppressCleanupHangupRef.current = false;
      if (shouldEmitHangup) {
        socket.emit(ev.hangup, { roomId: roomIdRef.current });
      }

      cleanup();
      cbRefs.current.onStreamReady?.(null);
    };
  }, [
    socket,
    roomId,
    cleanup,
    attachRemoteStream,
    clearRemoteStream,
    describeIceCandidate,
    ensureRemoteStream,
    flushPendingIceCandidates,
    debugLog,
    sessionNonce,
    acquireInitialMedia,
  ]);

  const setMicEnabled = useCallback(async (enabled) => {
    const shouldEnable = Boolean(enabled);
    let track = streamRef.current?.getAudioTracks?.()[0] || null;

    if (shouldEnable && (!track || track.readyState === 'ended')) {
      try {
        track = await acquireTrack('audio');
        if (track) {
          track.enabled = true;
          await attachLocalTrack('audio', track);
        }
        setError(null);
      } catch (acquireError) {
        console.error('[useWebRTC] mic acquire error', acquireError);
        setError(getMediaErrorMessage('audio', acquireError));
        setMicOn(false);
        micOnRef.current = false;
        cbRefs.current.onMicStateChange?.(false);
        socketRef.current?.emit(eventsRef.current.mediaState, {
          micOn: false,
          camOn: camOnRef.current,
          roomId: roomIdRef.current,
        });
        return;
      }
    }

    if (track) {
      await attachLocalTrack('audio', track);
      track.enabled = shouldEnable;
    }

    const nextState = shouldEnable && Boolean(track);
    setMicOn(nextState);
    micOnRef.current = nextState;
    cbRefs.current.onMicStateChange?.(nextState);
    socketRef.current?.emit(eventsRef.current.mediaState, {
      micOn: nextState,
      camOn: camOnRef.current,
      roomId: roomIdRef.current,
    });
  }, [acquireTrack, attachLocalTrack]);

  const setCamEnabled = useCallback(async (enabled) => {
    const shouldEnable = Boolean(enabled);
    let track = streamRef.current?.getVideoTracks?.()[0] || null;

    if (shouldEnable && (!track || track.readyState === 'ended')) {
      try {
        track = await acquireTrack('video');
        if (track) {
          track.enabled = true;
          await attachLocalTrack('video', track);
        }
        setError(null);
      } catch (acquireError) {
        console.error('[useWebRTC] cam acquire error', acquireError);
        setError(getMediaErrorMessage('video', acquireError));
        setCamOn(false);
        camOnRef.current = false;
        cbRefs.current.onCamStateChange?.(false);
        socketRef.current?.emit(eventsRef.current.mediaState, {
          micOn: micOnRef.current,
          camOn: false,
          roomId: roomIdRef.current,
        });
        return;
      }
    }

    if (track) {
      await attachLocalTrack('video', track);
      track.enabled = shouldEnable;
    }

    const nextState = shouldEnable && Boolean(track);
    setCamOn(nextState);
    camOnRef.current = nextState;
    cbRefs.current.onCamStateChange?.(nextState);
    socketRef.current?.emit(eventsRef.current.mediaState, {
      micOn: micOnRef.current,
      camOn: nextState,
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
    suppressCleanupHangupRef.current = true;
    socketRef.current?.emit(eventsRef.current.hangup, {
      roomId: roomIdRef.current,
    });
    cleanup();
    setRemoteMicOn(true);
    setRemoteCamOn(true);
    setError(null);
    cbRefs.current.onStreamReady?.(null);
  }, [cleanup]);

  return {
    localVideoRef,
    remoteVideoRef,
    remoteAudioRef,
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
