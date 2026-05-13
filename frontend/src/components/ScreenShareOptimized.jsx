import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useReducer,
} from "react";
import {
  createRtcConfiguration,
  warnIfMissingTurn,
} from "../lib/webrtcConfig";

const QUALITY_LEVELS = {
  ULTRA: {
    maxBitrate: 8000,
    maxFramerate: 60,
    scale: 1.0,
    label: "Ultra (8Mbps)",
  },
  HIGH: {
    maxBitrate: 4000,
    maxFramerate: 30,
    scale: 1.0,
    label: "High (4Mbps)",
  },
  MEDIUM: {
    maxBitrate: 2000,
    maxFramerate: 24,
    scale: 0.75,
    label: "Medium (2Mbps)",
  },
  LOW: { maxBitrate: 1000, maxFramerate: 15, scale: 0.5, label: "Low (1Mbps)" },
  POTATO: {
    maxBitrate: 500,
    maxFramerate: 10,
    scale: 0.35,
    label: "Potato (500Kbps)",
  },
};

const STATS_INTERVAL = 1000; // Monitor every 1 second
const AUTO_FPS_TARGET = 30; // Target 30 FPS for smoother streaming
const SCREEN_SHARE_AUDIO_DELAY_MS = 120;
const SCREEN_SHARE_AUDIO_DELAY_SECONDS = SCREEN_SHARE_AUDIO_DELAY_MS / 1000;

function StateReducer(state, action) {
  return { ...state, ...action };
}

function applyVideoContentHint(track) {
  if (!track || track.kind !== "video" || !("contentHint" in track)) return;

  const settings = track.getSettings?.() || {};
  const isHighMotionSource =
    Number(settings.frameRate || 0) >= AUTO_FPS_TARGET &&
    settings.displaySurface !== "browser";

  try {
    track.contentHint = isHighMotionSource ? "motion" : "detail";
  } catch (_) {}
}

function buildSyncedMediaStream(captureStream) {
  const tracks = [
    ...captureStream.getVideoTracks(),
    ...captureStream.getAudioTracks(),
  ];

  tracks.forEach((track) => {
    if (track.kind === "video") {
      applyVideoContentHint(track);
    }
  });

  return new MediaStream(tracks);
}

function applyAudioReceiverDelay(receiver) {
  if (!receiver || receiver.track?.kind !== "audio") return;

  try {
    if ("jitterBufferTarget" in receiver) {
      receiver.jitterBufferTarget = SCREEN_SHARE_AUDIO_DELAY_MS;
      return;
    }
  } catch (_) {}

  try {
    if ("playoutDelayHint" in receiver) {
      receiver.playoutDelayHint = SCREEN_SHARE_AUDIO_DELAY_SECONDS;
      return;
    }
  } catch (_) {}

  try {
    if ("jitterBufferDelayHint" in receiver) {
      receiver.jitterBufferDelayHint = SCREEN_SHARE_AUDIO_DELAY_SECONDS;
    }
  } catch (_) {}
}

function applyReceiverSyncHints(pc) {
  pc?.getReceivers?.().forEach((receiver) => {
    applyAudioReceiverDelay(receiver);
    applyVideoContentHint(receiver.track);
  });
}

export default function ScreenShare({ socket, open, onClose }) {
  const [state, dispatch] = useReducer(StateReducer, {
    sharing: false,
    remoteStream: null,
    qualityLevel: "HIGH",
    stats: {
      bitrate: 0,
      frameSent: 0,
      frameReceived: 0,
      latency: 0,
      packetsLost: 0,
      jitter: 0,
      bandwidth: 0,
      cpuUsage: 0,
    },
    connectionState: "disconnected",
    error: null,
    audioSync: true,
  });

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const streamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const announcedRemoteStreamRef = useRef(null);
  const pcRef = useRef(null);
  const statsRef = useRef({});
  const frameRateThrottleRef = useRef(null);
  const lastFrameTimeRef = useRef(0);
  const frameCountRef = useRef(0);
  const qualityAutoAdjustRef = useRef(true);
  const cpuMonitorRef = useRef(null);

  useEffect(() => {
    warnIfMissingTurn("screen-share");
  }, []);

  // ──────────────────────────────────────
  // CPU Usage Monitoring (via requestAnimationFrame)
  // ──────────────────────────────────────
  const startCpuMonitoring = useCallback(() => {
    let frameCount = 0;
    let lastTime = performance.now();

    const measureCpu = () => {
      frameCount++;
      const now = performance.now();
      const elapsed = now - lastTime;

      if (elapsed >= 1000) {
        const fps = (frameCount / elapsed) * 1000;
        // If rendering FPS drops significantly, CPU is under stress
        const cpuUsage = Math.max(0, Math.min(100, 100 - fps * 1.5));

        dispatch({ stats: { ...state.stats, cpuUsage: Math.round(cpuUsage) } });

        // Auto-degrade quality if CPU usage > 70%
        if (
          qualityAutoAdjustRef.current &&
          cpuUsage > 70 &&
          state.qualityLevel !== "POTATO"
        ) {
          const levels = Object.keys(QUALITY_LEVELS);
          const currentIdx = levels.indexOf(state.qualityLevel);
          if (currentIdx > 0) {
            const newLevel = levels[currentIdx + 1];
            dispatch({ qualityLevel: newLevel });
          }
        }

        frameCount = 0;
        lastTime = now;
      }

      cpuMonitorRef.current = requestAnimationFrame(measureCpu);
    };

    cpuMonitorRef.current = requestAnimationFrame(measureCpu);
  }, [state.stats, state.qualityLevel]);

  const stopCpuMonitoring = useCallback(() => {
    if (cpuMonitorRef.current) {
      cancelAnimationFrame(cpuMonitorRef.current);
    }
  }, []);

  const attachRemoteStream = useCallback((stream) => {
    const video = remoteVideoRef.current;
    if (!video || !stream) return;

    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }

    video.autoplay = true;
    video.playsInline = true;
    const playAttempt = video.play?.();
    if (playAttempt?.catch) {
      playAttempt.catch(() => {});
    }
  }, []);

  const getRemoteStream = useCallback(() => {
    if (!remoteStreamRef.current) {
      remoteStreamRef.current = new MediaStream();
    }
    return remoteStreamRef.current;
  }, []);

  const clearRemotePlayback = useCallback(() => {
    remoteStreamRef.current = null;
    announcedRemoteStreamRef.current = null;

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const handleRemoteTrack = useCallback((event, pc) => {
    const remoteStream = getRemoteStream();
    const streamTracks = event.streams?.[0]?.getTracks?.() || [];
    const incomingTracks = streamTracks.length > 0 ? streamTracks : [event.track];

    applyAudioReceiverDelay(event.receiver);
    applyReceiverSyncHints(pc);

    incomingTracks.forEach((track) => {
      applyVideoContentHint(track);

      const alreadyAdded = remoteStream
        .getTracks()
        .some((existingTrack) => existingTrack.id === track.id);

      if (!alreadyAdded) {
        remoteStream.addTrack(track);
      }

      track.onended = () => {
        if (!remoteStreamRef.current) return;
        remoteStreamRef.current.removeTrack(track);

        if (remoteStreamRef.current.getTracks().length === 0) {
          clearRemotePlayback();
          dispatch({ remoteStream: null });
          return;
        }

        attachRemoteStream(remoteStreamRef.current);
      };
    });

    attachRemoteStream(remoteStream);

    if (announcedRemoteStreamRef.current !== remoteStream) {
      announcedRemoteStreamRef.current = remoteStream;
      dispatch({ remoteStream });
    }
  }, [attachRemoteStream, clearRemotePlayback, getRemoteStream]);

  // ──────────────────────────────────────
  // Frame Rate Throttling (Prevent frame flooding)
  // ──────────────────────────────────────
  const shouldCaptureFrame = useCallback(() => {
    const quality = QUALITY_LEVELS[state.qualityLevel];
    const targetFPS = quality.maxFramerate;
    const minFrameInterval = 1000 / targetFPS; // ms between frames

    const now = performance.now();
    if (now - lastFrameTimeRef.current >= minFrameInterval) {
      lastFrameTimeRef.current = now;
      frameCountRef.current++;
      return true;
    }
    return false;
  }, [state.qualityLevel]);

  // ──────────────────────────────────────
  // Connection Quality Monitoring (WebRTC Stats)
  // ──────────────────────────────────────
  const monitorConnectionQuality = useCallback(async () => {
    if (!pcRef.current || pcRef.current.connectionState === "closed") return;

    try {
      const stats = await pcRef.current.getStats();
      let outboundRtpStats = null;
      let inboundRtpStats = null;
      let candidatePair = null;

      stats.forEach((report) => {
        if (report.type === "outbound-rtp" && report.kind === "video") {
          outboundRtpStats = report;
        } else if (report.type === "inbound-rtp" && report.kind === "video") {
          inboundRtpStats = report;
        } else if (
          report.type === "candidate-pair" &&
          report.state === "succeeded"
        ) {
          candidatePair = report;
        }
      });

      if (outboundRtpStats && statsRef.current.lastOutbound) {
        const bitsSent =
          (outboundRtpStats.bytesSent -
            statsRef.current.lastOutbound.bytesSent) *
          8;
        const bitrate = Math.round(bitsSent / (STATS_INTERVAL / 1000) / 1000); // Kbps
        const packetLoss = outboundRtpStats.packetsLost || 0;

        const newStats = {
          bitrate,
          frameSent: outboundRtpStats.framesEncoded || 0,
          packetsLost: packetLoss,
          ...state.stats,
        };

        // Auto-adjust quality based on network conditions
        if (qualityAutoAdjustRef.current && packetLoss > 50) {
          const levels = Object.keys(QUALITY_LEVELS);
          const currentIdx = levels.indexOf(state.qualityLevel);
          if (currentIdx > 0) {
            const newLevel = levels[currentIdx + 1];
            dispatch({ qualityLevel: newLevel });
          }
        }

        // Upgrade if conditions improve
        if (qualityAutoAdjustRef.current && packetLoss < 5 && bitrate < 500) {
          const levels = Object.keys(QUALITY_LEVELS);
          const currentIdx = levels.indexOf(state.qualityLevel);
          if (currentIdx > 0) {
            const newLevel = levels[currentIdx - 1];
            dispatch({ qualityLevel: newLevel });
          }
        }

        dispatch({ stats: newStats });
        statsRef.current.lastOutbound = outboundRtpStats;
      }

      if (inboundRtpStats) {
        dispatch({
          stats: {
            ...state.stats,
            frameReceived: inboundRtpStats.framesDecoded || 0,
            jitter: Math.round((inboundRtpStats.jitter || 0) * 1000), // Convert to ms
          },
        });
      }

      if (candidatePair) {
        const latency = Math.round(candidatePair.currentRoundTripTime * 1000); // Convert to ms
        dispatch({ stats: { ...state.stats, latency } });
      }
    } catch (err) {}
  }, [state.stats, state.qualityLevel]);

  // ──────────────────────────────────────
  // Apply Quality Settings to WebRTC Sender
  // ──────────────────────────────────────
  const applyQualitySettings = useCallback(async () => {
    if (!pcRef.current) return;

    const quality = QUALITY_LEVELS[state.qualityLevel];
    const senders = pcRef.current.getSenders();

    for (const sender of senders) {
      if (sender.track?.kind === "video") {
        const params = sender.getParameters();
        if (!params.encodings) params.encodings = [{}];

        // Set bitrate limit (in bits)
        params.encodings[0].maxBitrate = quality.maxBitrate * 1000;
        // Set frame rate limit
        params.encodings[0].maxFramerate = quality.maxFramerate;
        // Scale resolution for lower quality
        if (quality.scale < 1.0) {
          params.encodings[0].scaleResolutionDownBy = 1 / quality.scale;
        } else {
          delete params.encodings[0].scaleResolutionDownBy;
        }

        try {
          await sender.setParameters(params);
        } catch (err) {}
      }
    }
  }, [state.qualityLevel]);

  // ──────────────────────────────────────
  // Cleanup
  // ──────────────────────────────────────
  const cleanup = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    clearRemotePlayback();
    stopCpuMonitoring();
    dispatch({
      sharing: false,
      remoteStream: null,
      connectionState: "disconnected",
    });
    socket?.emit("screen:stop");
  }, [clearRemotePlayback, socket, stopCpuMonitoring]);

  // ──────────────────────────────────────
  // Socket Event Handlers
  // ──────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const onOffer = async ({ offer }) => {
      try {
        dispatch({ connectionState: "connecting" });
        const pc = new RTCPeerConnection(createRtcConfiguration());
        pcRef.current = pc;

        pc.onicecandidate = (e) => {
          if (e.candidate) {
            socket.emit("screen:ice", { candidate: e.candidate });
          }
        };

        pc.ontrack = (e) => {
          handleRemoteTrack(e, pc);
        };

        pc.onconnectionstatechange = () => {
          dispatch({ connectionState: pc.connectionState });
        };

        pc.onicecandidateerror = (e) => {};

        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        applyReceiverSyncHints(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("screen:answer", { answer: pc.localDescription });
      } catch (err) {
        dispatch({ error: `Answer creation failed: ${err.message}` });
      }
    };

    const onAnswer = async ({ answer }) => {
      try {
        await pcRef.current?.setRemoteDescription(
          new RTCSessionDescription(answer),
        );
        applyReceiverSyncHints(pcRef.current);
        dispatch({ connectionState: "connected" });
        // Start monitoring once connected
        startCpuMonitoring();
      } catch (err) {
        dispatch({ error: `Answer processing failed: ${err.message}` });
      }
    };

    const onIce = async ({ candidate }) => {
      try {
        await pcRef.current?.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        // Some ICE errors are expected, log only critical ones
        if (!err.message.includes("RemoteDescription")) {}
      }
    };

    const onStop = () => {
      pcRef.current?.close();
      pcRef.current = null;
      clearRemotePlayback();
      dispatch({ remoteStream: null });
    };

    socket.on("screen:offer", onOffer);
    socket.on("screen:answer", onAnswer);
    socket.on("screen:ice", onIce);
    socket.on("screen:stop", onStop);

    return () => {
      socket.off("screen:offer", onOffer);
      socket.off("screen:answer", onAnswer);
      socket.off("screen:ice", onIce);
      socket.off("screen:stop", onStop);
    };
  }, [clearRemotePlayback, handleRemoteTrack, socket, startCpuMonitoring]);

  // Monitor connection stats periodically
  useEffect(() => {
    const interval = setInterval(monitorConnectionQuality, STATS_INTERVAL);
    return () => clearInterval(interval);
  }, [monitorConnectionQuality]);

  // Apply quality settings when level changes
  useEffect(() => {
    applyQualitySettings();
  }, [state.qualityLevel, applyQualitySettings]);

  // Update remote video when stream changes
  useEffect(() => {
    if (state.remoteStream) {
      attachRemoteStream(state.remoteStream);
    }
  }, [attachRemoteStream, state.remoteStream]);

  // ──────────────────────────────────────
  // Start Screen Sharing
  // ──────────────────────────────────────
  const startSharing = async () => {
    try {
      dispatch({ connectionState: "capturing" });
      let stream;

      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            cursor: "always", // Always show cursor for better UX
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        // Audio not available or user rejected
        if (err.name === "NotAllowedError") {
          dispatch({ error: "Permission denied" });
          return;
        }
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { cursor: "always" },
        });
      }

      const syncedStream = buildSyncedMediaStream(stream);
      streamRef.current = syncedStream;
      dispatch({ sharing: true });

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = syncedStream;
      }

      // Create peer connection with optimizations
      const pc = new RTCPeerConnection(createRtcConfiguration({
        bundlePolicy: "max-bundle", // Use single connection
        rtcpMuxPolicy: "require", // Mux RTCP with RTP
      }));

      pcRef.current = pc;

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit("screen:ice", { candidate: e.candidate });
        }
      };

      pc.ontrack = (e) => {
        handleRemoteTrack(e, pc);
      };

      pc.onconnectionstatechange = () => {
        dispatch({ connectionState: pc.connectionState });
      };

      pc.onicecandidateerror = (e) => {};

      // Add tracks with optimization parameters
      syncedStream.getTracks().forEach((track) => {
        pc.addTrack(track, syncedStream);
      });

      // Handle screen share stop
      syncedStream.getVideoTracks()[0].onended = () => {
        cleanup();
      };

      // Apply initial quality settings
      applyQualitySettings();

      // Start monitoring
      startCpuMonitoring();

      const offer = await pc.createOffer({
        offerToReceiveVideo: true,
        offerToReceiveAudio: true,
      });

      await pc.setLocalDescription(offer);
      socket.emit("screen:offer", { offer: pc.localDescription });
    } catch (err) {
      dispatch({
        sharing: false,
        error: `Failed to start: ${err.message}`,
      });
    }
  };

  const handleClose = () => {
    cleanup();
    onClose?.();
  };

  if (!open) return null;

  const quality = QUALITY_LEVELS[state.qualityLevel];
  const isSharing = state.sharing && state.connectionState === "connected";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 250,
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}>
      <div
        style={{
          background: "rgba(10,10,22,0.96)",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 20,
          width: "90%",
          maxWidth: 800,
          padding: 24,
          boxShadow: "0 16px 64px rgba(0,0,0,0.7)",
        }}>
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16,
          }}>
          <span style={{ color: "#e8e8f0", fontWeight: 600, fontSize: 16 }}>
            🖥️ Screen Share
          </span>
          <button
            onClick={handleClose}
            style={{
              background: "rgba(255,255,255,0.1)",
              border: "none",
              color: "#9ca3af",
              borderRadius: 8,
              padding: "6px 14px",
              cursor: "pointer",
              fontSize: 13,
            }}>
            Close
          </button>
        </div>

        {state.error && (
          <div
            style={{
              background: "rgba(239,68,68,0.15)",
              border: "1px solid rgba(239,68,68,0.3)",
              color: "#f87171",
              borderRadius: 8,
              padding: 12,
              marginBottom: 16,
              fontSize: 13,
            }}>
            ⚠️ {state.error}
          </div>
        )}

        {/* Status Info */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: 8,
            marginBottom: 16,
          }}>
          <StatBox
            label="Connection"
            value={state.connectionState}
          />
          <StatBox
            label="Quality"
            value={state.qualityLevel}
          />
          <StatBox
            label="Bitrate"
            value={`${state.stats.bitrate} Kbps`}
          />
          <StatBox
            label="Latency"
            value={`${state.stats.latency}ms`}
          />
          <StatBox
            label="CPU"
            value={`${state.stats.cpuUsage}%`}
          />
          <StatBox
            label="Frames Sent"
            value={state.stats.frameSent}
          />
        </div>

        {/* Quality Selector */}
        <div style={{ marginBottom: 16 }}>
          <div
            style={{
              fontSize: 11,
              color: "#9ca3af",
              marginBottom: 8,
              fontWeight: 600,
            }}>
            QUALITY (Auto-adjust: ON)
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {Object.entries(QUALITY_LEVELS).map(([key, val]) => (
              <button
                key={key}
                onClick={() => dispatch({ qualityLevel: key })}
                style={{
                  background:
                    state.qualityLevel === key
                      ? "rgba(124,58,237,0.4)"
                      : "rgba(255,255,255,0.08)",
                  border:
                    state.qualityLevel === key
                      ? "1px solid #7c3aed"
                      : "1px solid rgba(255,255,255,0.1)",
                  color: state.qualityLevel === key ? "#c4b5fd" : "#9ca3af",
                  borderRadius: 8,
                  padding: "6px 12px",
                  fontSize: 11,
                  cursor: "pointer",
                  fontWeight: 500,
                  transition: "all 0.2s",
                }}>
                {key}
              </button>
            ))}
          </div>
        </div>

        {/* Video Area */}
        {!state.sharing && !state.remoteStream && (
          <div style={{ textAlign: "center", padding: "40px 0" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🖥️</div>
            <p style={{ color: "#9ca3af", fontSize: 14, marginBottom: 20 }}>
              Share your screen with production-grade compression & adaptive
              quality
            </p>
            <button
              onClick={startSharing}
              style={{
                background: "#7c3aed",
                border: "none",
                borderRadius: 12,
                padding: "12px 32px",
                color: "#fff",
                fontWeight: 600,
                fontSize: 14,
                cursor: "pointer",
                boxShadow: "0 4px 16px rgba(124,58,237,0.4)",
              }}>
              Start Sharing
            </button>
          </div>
        )}

        {state.sharing && (
          <div>
            <p style={{ color: "#4ade80", fontSize: 12, marginBottom: 8 }}>
              ✓ Sharing • {quality.label}
            </p>
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              style={{
                width: "100%",
                borderRadius: 12,
                background: "#000",
                maxHeight: 400,
                objectFit: "contain",
              }}
            />
            <div style={{ textAlign: "center", marginTop: 12 }}>
              <button
                onClick={cleanup}
                style={{
                  background: "#ef4444",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 24px",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}>
                Stop Sharing
              </button>
            </div>
          </div>
        )}

        {state.remoteStream && !state.sharing && (
          <div>
            <p style={{ color: "#4ade80", fontSize: 12, marginBottom: 8 }}>
              ✓ Partner Sharing
            </p>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              style={{
                width: "100%",
                borderRadius: 12,
                background: "#000",
                maxHeight: 400,
                objectFit: "contain",
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// Helper Component
function StatBox({ label, value }) {
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.05)",
        border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 8,
        padding: "8px 12px",
      }}>
      <div style={{ fontSize: 10, color: "#9ca3af", marginBottom: 4 }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: "#e8e8f0",
          fontFamily: "monospace",
        }}>
        {value}
      </div>
    </div>
  );
}
