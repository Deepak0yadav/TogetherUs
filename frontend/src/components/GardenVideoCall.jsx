import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MessageSquare,
  X,
  Maximize2,
  Minimize2,
  PhoneOff,
} from "lucide-react";
import useWebRTC, { GARDEN_EVENTS } from "../hooks/useWebRTC";

function GardenVideoCall({
  socket,
  roomId,
  onClose,
  onStreamReady,
  onMicStateChange,
  onCamStateChange,
  micOn: globalMicOn = true,
  camOn: globalCamOn = true,
  onControlsReady,
  chatOpen = false,
  onToggleChat,
  myName = "You",
  partnerName = "Partner",
}) {
  const [partnerFocusMode, setPartnerFocusMode] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [callStartTime, setCallStartTime] = useState(null);
  const [callDuration, setCallDuration] = useState("00:00");
  const [showKeyboardHints, setShowKeyboardHints] = useState(false);
  const [viewport, setViewport] = useState({
    width: typeof window !== "undefined" ? window.innerWidth : 390,
    height: typeof window !== "undefined" ? window.innerHeight : 844,
  });
  const previousGlobalMicRef = useRef(globalMicOn);
  const previousGlobalCamRef = useRef(globalCamOn);
  const {
    localVideoRef,
    remoteVideoRef,
    remoteStreamRef,
    streamRef,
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
  } = useWebRTC({
    socket,
    roomId,
    events: GARDEN_EVENTS,
    initialMicOn: true,
    initialCamOn: globalCamOn,
    onStreamReady,
    onMicStateChange,
    onCamStateChange,
    debugLabel: "garden-call",
  });

  const didMountRef = useRef(false);

  useEffect(() => {
    if (!connected) {
      setCallStartTime(null);
      setCallDuration("00:00");
      return;
    }
    if (callStartTime === null) {
      setCallStartTime(Date.now());
    }
  }, [connected, callStartTime]);

  useEffect(() => {
    if (!callStartTime) return;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
      const mins = Math.floor(elapsed / 60);
      const secs = elapsed % 60;
      setCallDuration(
        `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`,
      );
    }, 250);
    return () => clearInterval(timer);
  }, [callStartTime]);

  useEffect(() => {
    if (!didMountRef.current) return;
    if (previousGlobalMicRef.current === globalMicOn) return;
    previousGlobalMicRef.current = globalMicOn;
    setMicEnabled(globalMicOn);
  }, [globalMicOn, setMicEnabled]);

  useEffect(() => {
    if (!didMountRef.current) return;
    if (previousGlobalCamRef.current === globalCamOn) return;
    previousGlobalCamRef.current = globalCamOn;
    setCamEnabled(globalCamOn);
  }, [globalCamOn, setCamEnabled]);

  useEffect(() => {
    previousGlobalMicRef.current = globalMicOn;
    previousGlobalCamRef.current = globalCamOn;
    didMountRef.current = true;
  }, [globalCamOn, globalMicOn]);

  useEffect(() => {
    const handleResize = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleCloseX = useCallback(() => {
    onClose?.({ mediaExitAction: "retain" });
  }, [onClose]);

  const handleEndCall = useCallback(() => {
    hangup();
    onClose?.({ mediaExitAction: "reset" });
  }, [hangup, onClose]);

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e) {
      // Only handle shortcuts when not typing in an input
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")
        return;

      if (e.code === "KeyM" && e.ctrlKey) {
        e.preventDefault();
        toggleMic();
      } else if (e.code === "KeyC" && e.ctrlKey) {
        e.preventDefault();
        toggleCam();
      } else if (e.code === "Escape") {
        e.preventDefault();
        handleCloseX();
      } else if (e.code === "Slash" && e.shiftKey) {
        // Ctrl+? to show hints
        e.preventDefault();
        setShowKeyboardHints(!showKeyboardHints);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleCloseX, showKeyboardHints, toggleCam, toggleMic]);

  useEffect(() => {
    onControlsReady?.({ toggleMic, toggleCam, setMicEnabled, setCamEnabled });
    return () => onControlsReady?.(null);
  }, [onControlsReady, setCamEnabled, setMicEnabled, toggleCam, toggleMic]);

  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
    if (remoteStreamRef.current) {
      attachRemoteStream(remoteStreamRef.current);
    }
  }, [
    partnerFocusMode,
    attachRemoteStream,
    localVideoRef,
    remoteStreamRef,
    streamRef,
  ]);

  const isMobileViewport = viewport.width < 768;
  const isNarrowMobile = viewport.width <= 390;
  const isShortMobile = viewport.height <= 760;
  const mobileVideoGridStyle = isMobileViewport
    ? { gap: isNarrowMobile ? 6 : 8 }
    : {};
  const mobileVideoGridItemStyle = isMobileViewport
    ? {
        minHeight: isShortMobile ? 124 : 140,
        maxHeight: isShortMobile ? 176 : 198,
      }
    : {};
  const mobileLocalPreviewWrapStyle = isMobileViewport
    ? {
        right: isNarrowMobile ? 10 : 12,
        bottom: isShortMobile ? 86 : 92,
        width: isShortMobile ? "min(26vw, 100px)" : "min(28vw, 116px)",
        minWidth: isShortMobile ? 80 : 90,
      }
    : {};
  const mobileLocalPreviewCardStyle = isMobileViewport
    ? {
        minHeight: isShortMobile ? 86 : 100,
      }
    : {};

  return (
    <>
      <style>
        {`@keyframes gardenCallPanelIn {
            0% { opacity: 0; transform: translateY(20px) scale(0.985); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          @keyframes gardenOrbDrift {
            0%, 100% { transform: translateY(0) scale(1); }
            50% { transform: translateY(-18px) scale(1.06); }
          }
          @keyframes gardenRingPulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.16); }
            50% { box-shadow: 0 0 0 9px rgba(34, 197, 94, 0.02); }
          }
          @keyframes gardenTimerDot {
            0%, 100% { opacity: 0.8; transform: scale(1); }
            50% { opacity: 1; transform: scale(1.2); }
          }
          @keyframes gardenControlSlideIn {
            0% { opacity: 0; transform: translateY(12px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          @keyframes gardenHeaderGlow {
            0%, 100% { text-shadow: 0 0 18px rgba(34, 197, 94, 0.14); }
            50% { text-shadow: 0 0 28px rgba(34, 197, 94, 0.24); }
          }
          @keyframes keyboardHintFade {
            0% { opacity: 0; transform: translateX(-50%) translateY(4px); }
            100% { opacity: 1; transform: translateX(-50%) translateY(0); }
          }
          @keyframes videoPulseGlow {
            0%, 100% { box-shadow: 0 10px 26px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255, 255, 255, 0.06); }
            50% { box-shadow: 0 10px 40px rgba(34, 197, 94, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.12); }
          }
          @keyframes shimmer {
            0% { background-position: -1000px 0; }
            100% { background-position: 1000px 0; }
          }
          @keyframes fadeInScale {
            0% { opacity: 0; transform: scale(0.92); }
            100% { opacity: 1; transform: scale(1); }
          }
          @keyframes cardFloat {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-2px); }
          }
          @keyframes buttonBounce {
            0%, 100% { transform: scale(1); }
            50% { transform: scale(0.98); }
          }
          kbd {
            background: #FACC15;
            border: 2px solid #000;
            border-radius: 2px;
            padding: 2px 6px;
            font-family: 'VT323', monospace;
            font-size: 12px;
            color: #000;
            box-shadow: 2px 2px 0px 0px #000;
          }
          @media (max-width: 768px) {
            @keyframes gardenCallPanelIn {
              0% { opacity: 0; transform: translateY(10px) scale(0.95); }
              100% { opacity: 1; transform: translateY(0) scale(1); }
            }
          }`}
      </style>
      <div style={styles.overlay}>
        <div style={styles.ambientOrbLeft} />
        <div style={styles.ambientOrbRight} />
        <div style={styles.grainLayer} />
        <div
          className="feature-mobile-compact"
          style={{
            ...styles.panel,
            ...(chatOpen ? styles.panelWithChat : {}),
            ...(partnerFocusMode
              ? chatOpen
                ? styles.panelFullscreenWithChat
                : styles.panelFullscreen
              : {}),
          }}
          role="dialog"
          aria-label="Video call"
          aria-modal="true">
          <div
            style={{
              ...styles.header,
              ...(partnerFocusMode ? { display: "none" } : {}),
            }}>
            <div style={styles.headerContent}>
              <div style={styles.eyebrow}>Garden area</div>
            </div>
            <div style={styles.headerRight}>
              <div style={styles.headerRightTop}>
                <StatusChip
                  active={connected}
                  label={connected ? "● Connected" : "Waiting for partner..."}
                />
                <button
                  onClick={() => setIsHelpOpen(true)}
                  className="w-10 h-10 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  aria-label="Open garden call help"
                  title="How to use garden call">
                  ?
                </button>
                <button
                  onClick={handleCloseX}
                  style={styles.closeButton}
                  aria-label="Close garden view (ESC)"
                  title="Close garden view (ESC)">
                  <X size={16} />
                </button>
              </div>
              {connected && (
                <div style={styles.callTimer}>
                  <span style={styles.timerDot} />
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      letterSpacing: 0.3,
                    }}>
                    Duration
                  </span>
                  <span style={{ fontWeight: 700, letterSpacing: 0.5 }}>
                    {callDuration}
                  </span>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div
              style={{
                ...styles.errorBanner,
                ...(partnerFocusMode ? { display: "none" } : {}),
              }}
              role="alert">
              {error}
            </div>
          )}

          {showKeyboardHints && !partnerFocusMode && (
            <div style={styles.keyboardHints}>
              <div style={styles.hintsTitle}>Keyboard Shortcuts</div>
              <div style={styles.hintsList}>
                <div style={styles.hint}>
                  <kbd>Ctrl + M</kbd> Toggle Microphone
                </div>
                <div style={styles.hint}>
                  <kbd>Ctrl + C</kbd> Toggle Camera
                </div>
                <div style={styles.hint}>
                  <kbd>ESC</kbd> Close Call
                </div>
                <div style={styles.hint}>
                  <kbd>Ctrl + ?</kbd> Toggle Help
                </div>
              </div>
            </div>
          )}

          {isHelpOpen && (
            <div
              className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
              onClick={(e) => {
                e.stopPropagation();
                if (e.target === e.currentTarget) setIsHelpOpen(false);
              }}>
              <div
                className="mobile-modal-panel max-w-2xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden md:max-h-[calc(100vh-120px)] md:overflow-y-auto"
                onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                  <h3 className="font-pixel text-ink text-xs m-0">
                    How to use
                  </h3>
                  <button
                    onClick={() => setIsHelpOpen(false)}
                    className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                    aria-label="Close garden call help">
                    X
                  </button>
                </div>

                <div className="px-4 py-4 space-y-3 bg-cloud font-sans text-ink text-sm leading-relaxed">
                  <p>
                    1. Check the status chip:{" "}
                    <strong>Waiting for partner...</strong> changes to{" "}
                    <strong>● Connected</strong> when your partner joins.
                  </p>
                  <p>
                    2. If your partner video is not ready yet, the card shows{" "}
                    <strong>Waiting for partner...</strong>.
                  </p>
                  <p>
                    3. Your own preview appears in{" "}
                    <strong>{myName} (you)</strong>. If camera is off, you will
                    see{" "}
                    <strong>Start your camera to preview yourself here.</strong>
                  </p>
                  <p>
                    4. Use the microphone control to switch between{" "}
                    <strong>Mute (Ctrl+M)</strong> and{" "}
                    <strong>Unmute (Ctrl+M)</strong>.
                  </p>
                  <p>
                    5. Use the camera control to switch between{" "}
                    <strong>Turn Off Camera (Ctrl+C)</strong> and{" "}
                    <strong>Turn On Camera (Ctrl+C)</strong>.
                  </p>
                  <p>
                    6. Click the expand button on a video card (
                    <strong>Toggle fullscreen view</strong>) for partner focus
                    mode, then use <strong>Exit fullscreen (ESC)</strong> to
                    return.
                  </p>
                  <p>
                    7. Use <strong>End Call</strong> to reset your call, or
                    the top-right close button to return to the map.
                  </p>
                </div>

                <div className="px-4 pb-4 pt-1 bg-cloud flex justify-end">
                  <button
                    onClick={() => setIsHelpOpen(false)}
                    className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all">
                    Got it!
                  </button>
                </div>
              </div>
            </div>
          )}

          {partnerFocusMode ? (
            <div style={{ ...styles.stage, ...styles.stageFullscreen }}>
              <div style={styles.stageGlow} />
              <button
                onClick={() => setPartnerFocusMode(false)}
                style={styles.fullscreenCloseButton}
                aria-label="Exit fullscreen"
                title="Exit fullscreen (ESC)">
                <X size={18} />
              </button>
              <VideoCard
                videoRef={remoteVideoRef}
                label={partnerName}
                waiting={!connected}
                cameraOn={remoteCamOn}
                muted={!remoteMicOn}
                waitingText={`Waiting for partner...`}
                mobileTextCompact={isMobileViewport}
                accent="rgba(74, 222, 128, 0.35)"
                cardStyle={styles.heroCard}
                videoFit="contain"
                onExpand={() => setPartnerFocusMode(false)}
                ariaLabel={`${partnerName}'s video feed`}
              />
              <div style={{ ...styles.localPreviewWrap, ...mobileLocalPreviewWrapStyle }}>
                <VideoCard
                  videoRef={localVideoRef}
                  label={`${myName} (you)`}
                  cameraOn={camOn}
                  muted={!micOn}
                  waiting={false}
                  waitingText="Start your camera to preview yourself here."
                  mobileTextCompact={isMobileViewport}
                  hidePlaceholderText={isMobileViewport}
                  accent="rgba(56, 189, 248, 0.45)"
                  mutedVideo
                  cardStyle={{ ...styles.localPreviewCard, ...mobileLocalPreviewCardStyle }}
                  compact
                  onExpand={() => setPartnerFocusMode(false)}
                  ariaLabel="Your video feed"
                />
              </div>
              <div
                style={styles.focusPill}
                aria-live="polite">
                {partnerName}'s view
              </div>
            </div>
          ) : (
            <div style={{ ...styles.videoGrid, ...mobileVideoGridStyle }}>
              <div style={{ ...styles.videoGridItem, ...mobileVideoGridItemStyle }}>
                <VideoCard
                  videoRef={remoteVideoRef}
                  label={partnerName}
                  waiting={!connected}
                  cameraOn={remoteCamOn}
                  muted={!remoteMicOn}
                  waitingText="Waiting for partner..."
                  mobileTextCompact={isMobileViewport}
                  accent="rgba(74, 222, 128, 0.35)"
                  onExpand={() => setPartnerFocusMode(true)}
                  ariaLabel={`${partnerName}'s video feed`}
                />
              </div>
              <div style={{ ...styles.videoGridItem, ...mobileVideoGridItemStyle }}>
                <VideoCard
                  videoRef={localVideoRef}
                  label={`${myName} (you)`}
                  cameraOn={camOn}
                  muted={!micOn}
                  waiting={false}
                  waitingText="Start your camera to preview yourself here."
                  mobileTextCompact={isMobileViewport}
                  accent="rgba(56, 189, 248, 0.35)"
                  mutedVideo
                  ariaLabel="Your video feed"
                />
              </div>
            </div>
          )}

          <div
            style={{
              ...styles.controlsDivider,
              ...(partnerFocusMode ? { display: "none" } : {}),
            }}
          />
          <div
            style={{
              ...styles.controlsContainer,
              ...(partnerFocusMode
                ? {
                    position: "relative",
                    bottom: "auto",
                    left: "auto",
                    transform: "none",
                    background: "#FFFDF7",
                    border: "4px solid #000",
                    backdropFilter: "none",
                    padding: "10px 16px",
                    borderRadius: 2,
                    zIndex: 10,
                    maxHeight: "none",
                    paddingBottom: 10,
                    display: "flex",
                    boxShadow: "4px 4px 0px 0px #000",
                    marginTop: 8,
                    marginBottom: 6,
                  }
                : {}),
            }}>
            <div style={styles.controlsCenter}>
              <ActionButton
                active={micOn}
                onClick={toggleMic}
                title={micOn ? "Mute (Ctrl+M)" : "Unmute (Ctrl+M)"}
                size="large"
                compact={isMobileViewport}
                aria-label={
                  micOn
                    ? "Mute microphone (Ctrl+M)"
                    : "Unmute microphone (Ctrl+M)"
                }
                keyboardHint="Ctrl+M">
                {micOn ? <Mic size={22} /> : <MicOff size={22} />}
              </ActionButton>
              <ActionButton
                active={camOn}
                onClick={toggleCam}
                title={
                  camOn ? "Turn Off Camera (Ctrl+C)" : "Turn On Camera (Ctrl+C)"
                }
                size="large"
                compact={isMobileViewport}
                aria-label={
                  camOn ? "Turn off camera (Ctrl+C)" : "Turn on camera (Ctrl+C)"
                }
                keyboardHint="Ctrl+C">
                {camOn ? <Video size={22} /> : <VideoOff size={22} />}
              </ActionButton>
              <ActionButton
                active={chatOpen}
                onClick={onToggleChat}
                title={chatOpen ? "Close chat" : "Open chat"}
                size="large"
                compact={isMobileViewport}
                aria-label={chatOpen ? "Close chat panel" : "Open chat panel"}>
                <MessageSquare size={22} />
              </ActionButton>
              <ActionButton
                danger
                onClick={handleEndCall}
                title="End Call"
                size="large"
                compact={isMobileViewport}
                aria-label="End call">
                <PhoneOff size={22} />
              </ActionButton>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function VideoCard({
  videoRef,
  label,
  waiting,
  cameraOn,
  muted,
  waitingText,
  accent,
  mutedVideo = false,
  videoFit,
  cardStyle,
  compact = false,
  mobileTextCompact = false,
  hidePlaceholderText = false,
  onExpand,
  ariaLabel,
}) {
  const [isHovered, setIsHovered] = useState(false);
  const initial = (label || "?").trim()[0]?.toUpperCase() || "?";

  return (
    <div
      style={{
        ...styles.videoCard,
        ...cardStyle,
        borderColor: accent,
        transform:
          isHovered && onExpand && cardStyle !== styles.heroCard
            ? "translateY(-2px)"
            : "translateY(0)",
        boxShadow:
          isHovered && onExpand && cardStyle !== styles.heroCard
            ? "6px 6px 0px 0px #000"
            : "4px 4px 0px 0px #000",
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      role="region"
      aria-label={ariaLabel || label}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={mutedVideo}
        style={{
          ...styles.video,
          objectFit: videoFit || (compact ? "cover" : styles.video.objectFit),
        }}
      />

      {(waiting || !cameraOn) && (
        <div
          style={{
            ...styles.placeholder,
            padding: compact ? 16 : styles.placeholder.padding,
            gap: hidePlaceholderText ? 0 : compact ? 8 : styles.placeholder.gap,
          }}>
          <div
            style={{
              ...styles.avatar,
              width: compact ? 48 : styles.avatar.width,
              height: compact ? 48 : styles.avatar.height,
              fontSize: compact ? 20 : styles.avatar.fontSize,
            }}>
            {initial}
          </div>

          {!hidePlaceholderText && (
            <div
              style={{
                ...styles.placeholderText,
                fontSize: compact ? 10 : mobileTextCompact ? 10 : styles.placeholderText.fontSize,
                maxWidth: compact ? 132 : mobileTextCompact ? 140 : styles.placeholderText.maxWidth,
                lineHeight: mobileTextCompact ? 1.28 : styles.placeholderText.lineHeight,
              }}>
              {waitingText}
            </div>
          )}
        </div>
      )}

      {onExpand && (
        <button
          type="button"
          onClick={onExpand}
          title="Toggle fullscreen view"
          aria-label="Toggle fullscreen view"
          style={{
            ...styles.expandButton,
            right: compact
              ? 4
              : cardStyle === styles.heroCard
                ? 70
                : styles.expandButton.right,
            bottom: compact
              ? undefined
              : cardStyle === styles.heroCard
                ? undefined
                : styles.expandButton.bottom,
            top: compact ? 4 : cardStyle === styles.heroCard ? 16 : undefined,
            opacity: 1,
            width: compact
              ? 28
              : cardStyle === styles.heroCard
                ? 44
                : styles.expandButton.width,
            height: compact
              ? 28
              : cardStyle === styles.heroCard
                ? 44
                : styles.expandButton.height,
            borderWidth: cardStyle === styles.heroCard ? 4 : undefined,
            boxShadow:
              cardStyle === styles.heroCard
                ? "4px 4px 0px 0px #000"
                : undefined,
            display: compact ? "none" : "flex",
          }}>
          {cardStyle === styles.heroCard ? (
            <Minimize2 size={16} />
          ) : (
            <Maximize2 size={16} />
          )}
        </button>
      )}
      {muted && <div style={styles.mutedBadge}>Muted</div>}
    </div>
  );
}

function StatusChip({ active, label }) {
  return (
    <div
      style={{
        ...styles.statusChip,
        borderColor: active
          ? "rgba(74, 222, 128, 0.4)"
          : "rgba(148, 163, 184, 0.18)",
        color: active ? "#dcfce7" : "#cbd5e1",
      }}>
      <span
        style={{
          ...styles.statusDot,
          background: active ? "#4ade80" : "#f59e0b",
          boxShadow: `0 0 10px ${active ? "rgba(74, 222, 128, 0.75)" : "rgba(245, 158, 11, 0.7)"}`,
        }}
      />
      {label}
    </div>
  );
}

function ActionButton({
  children,
  onClick,
  active = true,
  danger = false,
  title,
  size = "normal",
  compact = false,
  ariaLabel,
  keyboardHint,
}) {
  const [isHovered, setIsHovered] = useState(false);
  const isLarge = size === "large";
  return (
    <div style={styles.actionButtonWrapper}>
      <button
        onClick={onClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title={title}
        aria-label={ariaLabel || title}
        style={{
          ...styles.actionButton,
          ...(isLarge && styles.actionButtonLarge),
          ...(compact
            ? {
                minWidth: isLarge ? 40 : 32,
                height: isLarge ? 40 : 32,
                padding: isLarge ? "4px 6px" : "4px 5px",
                fontSize: isLarge ? 16 : 12,
                boxShadow: "3px 3px 0px 0px #000",
              }
            : {}),
          background: danger ? "#FCA5A5" : active ? "#FACC15" : "#e5e5e5",
          color: "#000",
          transform: isHovered ? "translateY(-2px)" : "translateY(0)",
          boxShadow: isHovered
            ? "6px 6px 0px 0px #000"
            : danger
              ? "4px 4px 0px 0px #000"
              : "4px 4px 0px 0px #000",
        }}>
        {children}
      </button>
      {keyboardHint && isHovered && (
        <div style={styles.keyboardHint}>{keyboardHint}</div>
      )}
    </div>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    background: "rgba(0, 0, 0, 0.5)",
    backdropFilter: "blur(8px)",
    animation: "fadeInScale 300ms ease-out",
  },
  ambientOrbLeft: {
    display: "none",
  },
  ambientOrbRight: {
    display: "none",
  },
  grainLayer: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    opacity: 0.06,
    backgroundImage: "radial-gradient(#000 1px, transparent 1px)",
    backgroundSize: "4px 4px",
  },
  panel: {
    position: "relative",
    width: "min(620px, 100%)",
    maxHeight: "calc(100vh - 100px)",
    overflow: "hidden",
    borderRadius: 2,
    border: "4px solid #000",
    background: "#FFFFFF",
    boxShadow: "8px 8px 0px 0px #000",
    padding: "16px 16px",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    animation: "gardenCallPanelIn 320ms cubic-bezier(0.22, 1, 0.36, 1)",
    transition: "box-shadow 300ms ease-out",
  },
  panelWithChat: {
    width: "min(560px, calc(100vw - 430px))",
    marginRight: 380,
  },
  panelFullscreen: {
    width: "min(1120px, 94vw)",
    height: "min(88vh, 860px)",
    maxHeight: "88vh",
    overflow: "hidden",
    borderRadius: 2,
    border: "4px solid #000",
    boxShadow: "8px 8px 0px 0px #000",
    padding: "16px",
    zIndex: 9999,
    background: "#FFFFFF",
    backdropFilter: "none",
  },
  panelFullscreenWithChat: {
    width: "min(960px, calc(100vw - 430px))",
    height: "min(88vh, 860px)",
    maxHeight: "88vh",
    overflow: "hidden",
    borderRadius: 2,
    border: "4px solid #000",
    boxShadow: "8px 8px 0px 0px #000",
    padding: "16px",
    zIndex: 9999,
    background: "#FFFFFF",
    backdropFilter: "none",
    marginRight: 380,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
    paddingBottom: 8,
    borderBottom: "4px solid #000",
    marginBottom: 8,
    minHeight: "auto",
  },
  headerContent: {
    flex: 1,
  },
  headerRight: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 10,
  },
  headerRightTop: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  callTimer: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    borderRadius: 2,
    padding: "8px 14px",
    background: "#FACC15",
    border: "4px solid #000",
    color: "#000",
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: 0.4,
    fontFamily: "'VT323', monospace",
    boxShadow: "4px 4px 0px 0px #000",
    whiteSpace: "nowrap",
    transition: "all 300ms ease",
  },
  timerDot: {
    display: "inline-block",
    width: 8,
    height: 8,
    borderRadius: 0,
    background: "#000",
    animation: "gardenTimerDot 1.4s ease-in-out infinite",
  },
  eyebrow: {
    color: "#000",
    fontSize: 9,
    fontWeight: 600,
    letterSpacing: 0,
    textTransform: "uppercase",
    marginBottom: 4,
    opacity: 0.96,
    display: "flex",
    alignItems: "center",
    gap: 4,
    fontFamily: "'Silkscreen', 'Press Start 2P', 'Pixelify Sans', monospace",
    WebkitFontSmoothing: "none",
    MozOsxFontSmoothing: "auto",
  },
  title: {
    margin: 0,
    color: "#000",
    fontSize: "clamp(14px, 2.4vw, 18px)",
    lineHeight: 1.3,
    fontWeight: 800,
    fontFamily: "'Nunito', cursive",
  },
  subtitle: {
    margin: "4px 0 0",
    color: "#000",
    fontSize: "clamp(12px, 1.2vw, 14px)",
    maxWidth: 400,
    lineHeight: 1.4,
    opacity: 0.7,
    fontWeight: 400,
    fontFamily: "'Space Grotesk', sans-serif",
  },
  closeButton: {
    border: "4px solid #000",
    background: "#FACC15",
    color: "#000",
    borderRadius: 2,
    padding: "6px 10px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 14,
    width: 40,
    height: 40,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "4px 4px 0px 0px #000",
    transition: "all 100ms ease",
    outline: "none",
    fontFamily: "'Nunito', cursive",
  },
  fullscreenCloseButton: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 10,
    border: "4px solid #000",
    background: "#FACC15",
    color: "#000",
    borderRadius: 2,
    padding: "8px 12px",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 16,
    width: 44,
    height: 44,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "4px 4px 0px 0px #000",
    transition: "all 100ms ease",
    outline: "none",
    fontFamily: "'Nunito', cursive",
  },
  errorBanner: {
    borderRadius: 2,
    padding: "10px 14px",
    background: "#FCA5A5",
    border: "4px solid #000",
    color: "#000",
    fontSize: 14,
    fontFamily: "'Space Grotesk', sans-serif",
    fontWeight: 600,
    boxShadow: "4px 4px 0px 0px #000",
  },
  statusChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    borderRadius: 2,
    padding: "6px 11px",
    border: "3px solid #000",
    background: "#FFFDF7",
    fontSize: 8,
    fontWeight: 600,
    letterSpacing: 0,
    color: "#000",
    boxShadow: "3px 3px 0px 0px #000",
    fontFamily: "'Silkscreen', 'Press Start 2P', 'Pixelify Sans', monospace",
    WebkitFontSmoothing: "none",
    MozOsxFontSmoothing: "auto",
    transition: "all 300ms ease",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 0,
    flexShrink: 0,
  },
  videoGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 10,
    maxWidth: "100%",
    flex: 1,
    minHeight: 0,
  },
  videoGridItem: {
    aspectRatio: "1 / 1",
    minHeight: 180,
    maxHeight: 260,
  },
  stage: {
    position: "relative",
    flex: 1,
    minHeight: 0,
    borderRadius: 2,
    overflow: "hidden",
    border: "4px solid #000",
    background: "#FFFDF7",
    boxShadow: "4px 4px 0px 0px #000",
    width: "100%",
    height: "100%",
  },
  stageFullscreen: {
    position: "relative",
    inset: "auto",
    width: "100%",
    height: "100%",
    borderRadius: 2,
    border: "4px solid #000",
    boxShadow: "4px 4px 0px 0px #000",
    background: "#0a0a0a",
    overflow: "hidden",
    flex: "unset",
  },
  stageGlow: {
    display: "none",
  },
  localPreviewWrap: {
    position: "absolute",
    right: 16,
    bottom: 100,
    width: "min(18vw, 180px)",
    minWidth: 130,
    maxWidth: "28%",
    zIndex: 3,
    overflow: "visible",
  },
  videoCard: {
    position: "relative",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    borderRadius: 2,
    border: "4px solid #000",
    background: "#1a1a2e",
    boxShadow: "4px 4px 0px 0px #000",
    transition: "transform 100ms ease, box-shadow 100ms ease",
    animation: "fadeInScale 400ms ease-out",
  },
  heroCard: {
    position: "absolute",
    inset: 0,
    borderRadius: 0,
    border: "none",
  },
  localPreviewCard: {
    aspectRatio: "1 / 1",
    minHeight: 150,
    borderRadius: 2,
    borderWidth: 4,
    background: "#1a1a2e",
    boxShadow: "4px 4px 0px 0px #000",
    animation: "fadeInScale 400ms ease-out",
  },
  focusPill: {
    display: "none",
  },
  video: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    display: "block",
    background: "#020617",
  },
  placeholder: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
    textAlign: "center",
    background: "#1a1a2e",
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 2,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#FACC15",
    border: "4px solid #000",
    color: "#000",
    fontSize: 28,
    fontWeight: 800,
    fontFamily: "'Nunito', cursive",
    boxShadow: "3px 3px 0px 0px #000",
  },
  placeholderTitle: {
    color: "#f8fafc",
    fontWeight: 700,
    fontSize: 14,
    fontFamily: "'Nunito', cursive",
  },
  placeholderText: {
    color: "#94a3b8",
    fontSize: 13,
    lineHeight: 1.5,
    maxWidth: 260,
    fontFamily: "'Space Grotesk', sans-serif",
  },
  nameTag: {
    position: "absolute",
    left: 10,
    bottom: 10,
    borderRadius: 2,
    padding: "5px 8px",
    background: "#FACC15",
    border: "3px solid #000",
    color: "#000",
    fontSize: 10,
    fontWeight: 700,
    boxShadow: "2px 2px 0px 0px #000",
    fontFamily: "'Nunito', cursive",
  },
  mutedBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    borderRadius: 2,
    padding: "4px 8px",
    background: "#FCA5A5",
    border: "3px solid #000",
    color: "#000",
    fontSize: 10,
    fontWeight: 700,
    boxShadow: "2px 2px 0px 0px #000",
    fontFamily: "'Nunito', cursive",
  },
  expandButton: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 36,
    height: 36,
    borderRadius: 2,
    border: "3px solid #000",
    background: "#FACC15",
    color: "#000",
    cursor: "pointer",
    boxShadow: "2px 2px 0px 0px #000",
    padding: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "transform 100ms ease, background 100ms ease",
  },
  expandCornerTopLeft: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 8,
    height: 8,
    borderLeft: "2px solid #000",
    borderTop: "2px solid #000",
  },
  expandCornerTopRight: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRight: "2px solid #000",
    borderTop: "2px solid #000",
  },
  expandCornerBottomLeft: {
    position: "absolute",
    bottom: 8,
    left: 8,
    width: 8,
    height: 8,
    borderLeft: "2px solid #000",
    borderBottom: "2px solid #000",
  },
  expandCornerBottomRight: {
    position: "absolute",
    bottom: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRight: "2px solid #000",
    borderBottom: "2px solid #000",
  },
  controlsDivider: {
    height: 4,
    background: "#000",
    margin: "8px 0",
    flexShrink: 0,
  },
  controls: {
    display: "flex",
    gap: 8,
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 1,
    flexShrink: 0,
  },
  controlsContainer: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 6,
    paddingBottom: 4,
    zIndex: 10,
  },
  controlsFullscreenBar: {
    position: "fixed",
    bottom: 28,
    left: "50%",
    transform: "translateX(-50%)",
    background: "#FFFFFF",
    border: "4px solid #000",
    padding: "10px 18px",
    borderRadius: 2,
    boxShadow: "4px 4px 0px 0px #000",
    zIndex: 100,
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
  },
  controlsCenter: {
    display: "flex",
    gap: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionButton: {
    borderRadius: 2,
    border: "4px solid #000",
    padding: "8px 12px",
    fontSize: 18,
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 100ms ease",
    whiteSpace: "nowrap",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 0,
    letterSpacing: 0,
    minWidth: 44,
    height: 44,
    background: "#FFFFFF",
    color: "#000",
    boxShadow: "4px 4px 0px 0px #000",
  },
  actionButtonLarge: {
    padding: "12px 16px",
    fontSize: 28,
    minWidth: 64,
    height: 64,
    borderRadius: 2,
    boxShadow: "4px 4px 0px 0px #000",
  },
  actionButtonWrapper: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  keyboardHint: {
    position: "absolute",
    bottom: "calc(100% + 8px)",
    left: "50%",
    transform: "translateX(-50%)",
    borderRadius: 2,
    padding: "4px 8px",
    background: "#FACC15",
    border: "3px solid #000",
    color: "#000",
    fontSize: 10,
    fontWeight: 600,
    fontFamily: "'VT323', monospace",
    whiteSpace: "nowrap",
    zIndex: 10,
    animation: "keyboardHintFade 200ms ease",
    boxShadow: "2px 2px 0px 0px #000",
  },
  keyboardHints: {
    borderRadius: 2,
    padding: "12px 16px",
    background: "#FFFDF7",
    border: "4px solid #000",
    color: "#000",
    fontSize: 12,
    boxShadow: "4px 4px 0px 0px #000",
    fontFamily: "'Space Grotesk', sans-serif",
  },
  hintsTitle: {
    fontWeight: 700,
    marginBottom: 8,
    fontSize: 12,
    color: "#000",
    fontFamily: "'Nunito', cursive",
  },
  hintsList: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 8,
  },
  hint: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 11,
    fontFamily: "'VT323', monospace",
    color: "#000",
  },
  helpButton: {
    borderRadius: 2,
    border: "4px solid #000",
    background: "#FFFFFF",
    color: "#000",
    padding: "8px 12px",
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 100ms ease",
    width: 44,
    height: 44,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 44,
    boxShadow: "4px 4px 0px 0px #000",
    fontFamily: "'Nunito', cursive",
  },
};

export default React.memo(GardenVideoCall);

