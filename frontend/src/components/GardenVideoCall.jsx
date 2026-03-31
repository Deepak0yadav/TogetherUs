import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Mic, MicOff, Video, VideoOff, MessageSquare, X, Maximize2, Minimize2, PhoneOff } from 'lucide-react';
import useWebRTC, { GARDEN_EVENTS } from '../hooks/useWebRTC';

function useMovableBox(initialPosition) {
  const [position, setPosition] = useState(initialPosition);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, ...initialPosition });

  const onPointerDown = useCallback((event) => {
    if (event.target.closest('button')) return;
    event.preventDefault();
    const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? 0;
    const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? 0;
    startRef.current = {
      x: clientX,
      y: clientY,
      right: position.right ?? initialPosition.right ?? 0,
      bottom: position.bottom ?? initialPosition.bottom ?? 0,
    };
    setDragging(true);
  }, [initialPosition.bottom, initialPosition.right, position.bottom, position.right]);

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
      setPosition({
        right: Math.max(8, startRef.current.right - dx),
        bottom: Math.max(8, startRef.current.bottom - dy),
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

  return { position, dragging, onPointerDown };
}

function MobileGardenStage({
  remoteVideoRef,
  localVideoRef,
  partnerName,
  myName,
  connected,
  remoteCamOn,
  remoteMicOn,
  camOn,
  micOn,
}) {
  const { position, dragging, onPointerDown } = useMovableBox({ right: 14, bottom: 14 });

  return (
    <div style={styles.mobileCallStage}>
      <VideoCard
        videoRef={remoteVideoRef}
        label={partnerName}
        waiting={!connected}
        cameraOn={remoteCamOn}
        muted={!remoteMicOn}
        waitingText='Waiting for partner...'
        accent='rgba(74, 222, 128, 0.35)'
        cardStyle={styles.mobileMainVideo}
        videoFit='cover'
        ariaLabel={`${partnerName}'s video feed`}
      />
      <div
        style={{
          ...styles.mobileSelfPreview,
          right: position.right,
          bottom: position.bottom,
          cursor: dragging ? 'grabbing' : 'grab',
        }}
        onPointerDown={onPointerDown}
      >
        <VideoCard
          videoRef={localVideoRef}
          label={`${myName} (you)`}
          cameraOn={camOn}
          muted={!micOn}
          waiting={false}
          waitingText='Start your camera'
          accent='rgba(56, 189, 248, 0.35)'
          mutedVideo
          compact
          ariaLabel="Your video feed"
        />
      </div>
    </div>
  );
}

function MobileGardenCallScreen({
  remoteVideoRef,
  localVideoRef,
  remoteAudioRef,
  partnerName,
  myName,
  connected,
  remoteCamOn,
  remoteMicOn,
  camOn,
  micOn,
  callDuration,
  chatOpen,
  onToggleChat,
  onToggleMic,
  onToggleCam,
  onMinimize,
  onClose,
  error,
}) {
  const { position, dragging, onPointerDown } = useMovableBox({ right: 14, bottom: 126 });

  return (
    <div style={styles.mobileFullscreenShell}>
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        style={{ display: 'none' }}
      />
      <div style={styles.mobileBackdropLayer} />
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        style={styles.mobileRemoteVideo}
      />

      {(!connected || !remoteCamOn) && (
        <div style={styles.mobileRemoteFallback}>
          <div style={styles.mobileRemoteAvatar}>
            {(partnerName || '?').trim()[0]?.toUpperCase() || '?'}
          </div>
          <div style={styles.mobileRemoteFallbackName}>{partnerName}</div>
          <div style={styles.mobileRemoteFallbackText}>
            {!connected ? 'Waiting for partner...' : `${partnerName}'s camera is off`}
          </div>
        </div>
      )}

      <div style={styles.mobileTopBar}>
        <div style={styles.mobilePartnerBadge}>
          <span style={{
            ...styles.mobileConnectionDot,
            background: connected ? '#4ade80' : '#fbbf24',
            boxShadow: `0 0 10px ${connected ? 'rgba(74, 222, 128, 0.7)' : 'rgba(251, 191, 36, 0.65)'}`,
          }} />
          <div>
            <div style={styles.mobilePartnerTitle}>{partnerName}</div>
            <div style={styles.mobilePartnerMeta}>
              {connected ? `Garden call • ${callDuration}` : 'Connecting...'}
            </div>
          </div>
        </div>
        <div style={styles.mobileTopActions}>
          <button
            type='button'
            onClick={onMinimize}
            style={styles.mobileTopActionButton}
            aria-label='Minimize call'
            title='Minimize call'
          >
            <Minimize2 size={16} />
          </button>
          <button
            type='button'
            onClick={onClose}
            style={{ ...styles.mobileTopActionButton, ...styles.mobileTopActionDanger }}
            aria-label='End call'
            title='End call'
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {error && <div style={styles.mobileErrorBanner}>{error}</div>}

      <div
        style={{
          ...styles.mobileFloatingSelfView,
          right: position.right,
          bottom: position.bottom,
          cursor: dragging ? 'grabbing' : 'grab',
        }}
        onPointerDown={onPointerDown}
      >
        <VideoCard
          videoRef={localVideoRef}
          label={`${myName} (you)`}
          cameraOn={camOn}
          muted={!micOn}
          waiting={false}
          waitingText='Camera off'
          accent='rgba(56, 189, 248, 0.5)'
          mutedVideo
          compact
          ariaLabel='Your video feed'
        />
      </div>

      <div style={styles.mobileBottomControls}>
        <button
          type='button'
          onClick={onToggleMic}
          style={{
            ...styles.mobileControlButton,
            ...(micOn ? styles.mobileControlButtonActive : styles.mobileControlButtonMuted),
          }}
          aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
          title={micOn ? 'Mute microphone' : 'Unmute microphone'}
        >
          {micOn ? <Mic size={22} /> : <MicOff size={22} />}
        </button>
        <button
          type='button'
          onClick={onToggleCam}
          style={{
            ...styles.mobileControlButton,
            ...(camOn ? styles.mobileControlButtonActive : styles.mobileControlButtonMuted),
          }}
          aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
          title={camOn ? 'Turn off camera' : 'Turn on camera'}
        >
          {camOn ? <Video size={22} /> : <VideoOff size={22} />}
        </button>
        <button
          type='button'
          onClick={onToggleChat}
          style={{
            ...styles.mobileControlButton,
            ...(chatOpen ? styles.mobileControlButtonChatActive : {}),
          }}
          aria-label={chatOpen ? 'Close chat' : 'Open chat'}
          title={chatOpen ? 'Close chat' : 'Open chat'}
        >
          <MessageSquare size={22} />
        </button>
        <button
          type='button'
          onClick={onClose}
          style={{ ...styles.mobileControlButton, ...styles.mobileControlButtonEnd }}
          aria-label='End call'
          title='End call'
        >
          <PhoneOff size={22} />
        </button>
      </div>

      {!remoteMicOn && connected && (
        <div style={styles.mobileRemoteMutedTag}>Partner mic muted</div>
      )}
    </div>
  );
}

function MobileMinimizedGardenCall({
  remoteVideoRef,
  localVideoRef,
  partnerName,
  myName,
  connected,
  remoteCamOn,
  remoteMicOn,
  camOn,
  micOn,
  onExpand,
  onClose,
}) {
  return (
    <div style={styles.mobileMinimizedDock}>
      <button
        type='button'
        onClick={onExpand}
        style={{ ...styles.mobileMiniCardButton, ...styles.mobileMiniCardButtonLeft }}
        aria-label='Expand video call'
        title='Expand video call'
      >
        <VideoCard
          videoRef={remoteVideoRef}
          label={partnerName}
          waiting={!connected}
          cameraOn={remoteCamOn}
          muted={!remoteMicOn}
          waitingText='Connecting...'
          accent='rgba(74, 222, 128, 0.35)'
          cardStyle={styles.mobileMinimizedCard}
          videoFit='cover'
          compact
          ariaLabel={`${partnerName}'s minimized video feed`}
        />
      </button>
      <button
        type='button'
        onClick={onExpand}
        style={{ ...styles.mobileMiniCardButton, ...styles.mobileMiniCardButtonRight }}
        aria-label='Expand your video preview'
        title='Expand your video preview'
      >
        <VideoCard
          videoRef={localVideoRef}
          label={`${myName} (you)`}
          waiting={false}
          cameraOn={camOn}
          muted={!micOn}
          waitingText='Camera off'
          accent='rgba(56, 189, 248, 0.35)'
          cardStyle={styles.mobileMinimizedCard}
          mutedVideo
          compact
          ariaLabel='Your minimized video feed'
        />
      </button>
      <div style={styles.mobileMinimizedActions}>
        <button
          type='button'
          onClick={onExpand}
          style={styles.mobileMiniActionButton}
          aria-label='Expand call'
          title='Expand call'
        >
          <Maximize2 size={14} />
        </button>
        <button
          type='button'
          onClick={onClose}
          style={{ ...styles.mobileMiniActionButton, ...styles.mobileMiniActionButtonDanger }}
          aria-label='End call'
          title='End call'
        >
          <PhoneOff size={14} />
        </button>
      </div>
    </div>
  );
}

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
  myName = 'You',
  partnerName = 'Partner',
}) {
  const [partnerFocusMode, setPartnerFocusMode] = useState(false);
  const [callStartTime, setCallStartTime] = useState(null);
  const [callDuration, setCallDuration] = useState('00:00');
  const [showKeyboardHints, setShowKeyboardHints] = useState(false);
  const [mobileMinimized, setMobileMinimized] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  const previousGlobalMicRef = useRef(globalMicOn);
  const previousGlobalCamRef = useRef(globalCamOn);
  const {
    localVideoRef,
    remoteVideoRef,
    remoteAudioRef,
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
    debugLabel: 'garden-call',
  });

  const didMountRef = useRef(false);

  useEffect(() => {
    if (!connected) {
      setCallStartTime(null);
      setCallDuration('00:00');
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
        `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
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
    if (typeof window === 'undefined') return undefined;

    const handleResize = () => {
      setIsMobileViewport(window.innerWidth <= 768);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isMobileViewport && mobileMinimized) {
      setMobileMinimized(false);
    }
  }, [isMobileViewport, mobileMinimized]);

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e) {
      // Only handle shortcuts when not typing in an input
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      
      if (e.code === 'KeyM' && e.ctrlKey) {
        e.preventDefault();
        toggleMic();
      } else if (e.code === 'KeyC' && e.ctrlKey) {
        e.preventDefault();
        toggleCam();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.code === 'Slash' && e.shiftKey) {
        // Ctrl+? to show hints
        e.preventDefault();
        setShowKeyboardHints(!showKeyboardHints);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleMic, toggleCam]);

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
  }, [partnerFocusMode, attachRemoteStream, localVideoRef, remoteVideoRef, streamRef]);

  function handleClose() {
    hangup();
    onClose?.();
  }

  const controlButtonSize = isMobileViewport ? 'normal' : 'large';

  if (isMobileViewport && mobileMinimized) {
    return (
      <>
        <MobileMinimizedGardenCall
          remoteVideoRef={remoteVideoRef}
          localVideoRef={localVideoRef}
          partnerName={partnerName}
          myName={myName}
          connected={connected}
          remoteCamOn={remoteCamOn}
          remoteMicOn={remoteMicOn}
          camOn={camOn}
          micOn={micOn}
          onExpand={() => setMobileMinimized(false)}
          onClose={handleClose}
        />
      </>
    );
  }

  if (isMobileViewport) {
    return (
      <MobileGardenCallScreen
        remoteVideoRef={remoteVideoRef}
        localVideoRef={localVideoRef}
        remoteAudioRef={remoteAudioRef}
        partnerName={partnerName}
        myName={myName}
        connected={connected}
        remoteCamOn={remoteCamOn}
        remoteMicOn={remoteMicOn}
        camOn={camOn}
        micOn={micOn}
        callDuration={callDuration}
        chatOpen={chatOpen}
        onToggleChat={onToggleChat}
        onToggleMic={toggleMic}
        onToggleCam={toggleCam}
        onMinimize={() => setMobileMinimized(true)}
        onClose={handleClose}
        error={error}
      />
    );
  }

  return (
    <>
      {/* Hidden real DOM audio element for remote call audio — required for iOS/Android autoplay */}
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        style={{ display: 'none' }}
      />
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
          style={{
            ...styles.panel,
            ...(isMobileViewport ? styles.panelMobile : {}),
            ...(chatOpen ? styles.panelWithChat : {}),
            ...(chatOpen && isMobileViewport ? styles.panelWithChatMobile : {}),
            ...(partnerFocusMode
              ? (chatOpen ? styles.panelFullscreenWithChat : styles.panelFullscreen)
              : {}),
            ...(partnerFocusMode && isMobileViewport ? styles.panelFullscreenMobile : {}),
            ...(partnerFocusMode && chatOpen && isMobileViewport ? styles.panelFullscreenWithChatMobile : {}),
          }}
          role="dialog"
          aria-label="Video call"
          aria-modal="true"
        >
        <div style={{...styles.header, ...(isMobileViewport ? styles.headerMobile : {}), ...(partnerFocusMode ? {display: 'none'} : {})}}>
            <div style={styles.headerContent}>
              <div style={styles.eyebrow}>Garden area</div>
            </div>
          <div style={{...styles.headerRight, ...(isMobileViewport ? styles.headerRightMobile : {})}}>
            <div style={{...styles.headerRightTop, ...(isMobileViewport ? styles.headerRightTopMobile : {})}}>
              <StatusChip
                active={connected}
                label={connected ? '● Connected' : 'Waiting for partner...'}
              />
              {isMobileViewport && (
                <button 
                  onClick={() => setMobileMinimized(true)}
                  style={{
                    ...styles.closeButton,
                    ...styles.mobileHeaderAction,
                  }}
                  aria-label="Minimize video call"
                  title="Minimize video call"
                >
                  <Minimize2 size={16} />
                </button>
              )}
              <button 
                onClick={handleClose} 
                style={{
                  ...styles.closeButton,
                  ...(isMobileViewport ? styles.mobileHeaderAction : {}),
                }}
                aria-label="Close video call (ESC)"
                title="Close video call (ESC)"
              >
                <X size={16} />
              </button>
            </div>
            {connected && (
              <div style={{...styles.callTimer, ...(isMobileViewport ? styles.callTimerMobile : {})}}>
                <span style={styles.timerDot} />
                <span style={{fontSize: 12, fontWeight: 600, letterSpacing: 0.3}}>Duration</span>
                <span style={{fontWeight: 700, letterSpacing: 0.5}}>{callDuration}</span>
              </div>
            )}
          </div>
        </div>

        {error && <div style={{...styles.errorBanner, ...(partnerFocusMode ? {display: 'none'} : {})}} role="alert">{error}</div>}

        {showKeyboardHints && !partnerFocusMode && (
          <div style={styles.keyboardHints}>
            <div style={styles.hintsTitle}>Keyboard Shortcuts</div>
            <div style={styles.hintsList}>
              <div style={styles.hint}><kbd>Ctrl + M</kbd> Toggle Microphone</div>
              <div style={styles.hint}><kbd>Ctrl + C</kbd> Toggle Camera</div>
              <div style={styles.hint}><kbd>ESC</kbd> Close Call</div>
              <div style={styles.hint}><kbd>Ctrl + ?</kbd> Toggle Help</div>
            </div>
          </div>
        )}

        {partnerFocusMode ? (
          <div style={{...styles.stage, ...styles.stageFullscreen}}>
            <div style={styles.stageGlow} />
            <button
              onClick={() => setPartnerFocusMode(false)}
              style={styles.fullscreenCloseButton}
              aria-label="Exit fullscreen"
              title="Exit fullscreen (ESC)"
            >
              <X size={18} />
            </button>
            <VideoCard
              videoRef={remoteVideoRef}
              label={partnerName}
              waiting={!connected}
              cameraOn={remoteCamOn}
              muted={!remoteMicOn}
              waitingText={`Waiting for partner...`}
              accent='rgba(74, 222, 128, 0.35)'
              cardStyle={styles.heroCard}
              videoFit='contain'
              onExpand={() => setPartnerFocusMode(false)}
              ariaLabel={`${partnerName}'s video feed`}
            />
            <div style={styles.localPreviewWrap}>
              <VideoCard
                videoRef={localVideoRef}
                label={`${myName} (you)`}
                cameraOn={camOn}
                muted={!micOn}
                waiting={false}
                waitingText='Start your camera to preview yourself here.'
                accent='rgba(56, 189, 248, 0.45)'
                mutedVideo
                cardStyle={styles.localPreviewCard}
                compact
                onExpand={() => setPartnerFocusMode(false)}
                ariaLabel="Your video feed"
              />
            </div>
            <div style={styles.focusPill} aria-live="polite">
              {partnerName}'s view
            </div>
          </div>
        ) : (
          isMobileViewport ? (
            <MobileGardenStage 
              remoteVideoRef={remoteVideoRef}
              localVideoRef={localVideoRef}
              partnerName={partnerName}
              myName={myName}
              connected={connected}
              remoteCamOn={remoteCamOn}
              remoteMicOn={remoteMicOn}
              camOn={camOn}
              micOn={micOn}
            />
          ) : (
          <div style={{...styles.videoGrid}}>
            <div style={{...styles.videoGridItem}}>
              <VideoCard
                videoRef={remoteVideoRef}
                label={partnerName}
                waiting={!connected}
                cameraOn={remoteCamOn}
                muted={!remoteMicOn}
                waitingText='Waiting for partner...'
                accent='rgba(74, 222, 128, 0.35)'
                onExpand={() => setPartnerFocusMode(true)}
                ariaLabel={`${partnerName}'s video feed`}
              />
            </div>
            <div style={{...styles.videoGridItem, ...(isMobileViewport ? styles.videoGridItemMobile : {})}}>
              <VideoCard
                videoRef={localVideoRef}
                label={`${myName} (you)`}
                cameraOn={camOn}
                muted={!micOn}
                waiting={false}
                waitingText='Start your camera to preview yourself here.'
                accent='rgba(56, 189, 248, 0.35)'
                mutedVideo
                ariaLabel="Your video feed"
              />
            </div>
          </div>
          )
        )}

        <div style={{...styles.controlsDivider, ...(partnerFocusMode ? {display: 'none'} : {})}} />
        <div style={{...styles.controlsContainer, ...(isMobileViewport ? styles.controlsContainerMobile : {}), ...(partnerFocusMode ? {position: 'relative', bottom: 'auto', left: 'auto', transform: 'none', background: '#FFFDF7', border: '4px solid #000', backdropFilter: 'none', padding: '10px 16px', borderRadius: 2, zIndex: 10, maxHeight: 'none', paddingBottom: 10, display: 'flex', boxShadow: '4px 4px 0px 0px #000', marginTop: 8, marginBottom: 6} : {})}}>
          <div style={{...styles.controlsCenter, ...(isMobileViewport ? styles.controlsCenterMobile : {})}}>
            <ActionButton 
              active={micOn} 
              onClick={toggleMic} 
              title={micOn ? 'Mute (Ctrl+M)' : 'Unmute (Ctrl+M)'} 
              size={controlButtonSize}
              aria-label={micOn ? 'Mute microphone (Ctrl+M)' : 'Unmute microphone (Ctrl+M)'}
              keyboardHint="Ctrl+M"
            >
              {micOn ? <Mic size={22} /> : <MicOff size={22} />}
            </ActionButton>
            <ActionButton 
              active={camOn} 
              onClick={toggleCam} 
              title={camOn ? 'Turn Off Camera (Ctrl+C)' : 'Turn On Camera (Ctrl+C)'} 
              size={controlButtonSize}
              aria-label={camOn ? 'Turn off camera (Ctrl+C)' : 'Turn on camera (Ctrl+C)'}
              keyboardHint="Ctrl+C"
            >
              {camOn ? <Video size={22} /> : <VideoOff size={22} />}
            </ActionButton>
            <ActionButton
              active={chatOpen}
              onClick={onToggleChat}
              title={chatOpen ? 'Close chat' : 'Open chat'}
              size={controlButtonSize}
              aria-label={chatOpen ? 'Close chat panel' : 'Open chat panel'}
            >
              <MessageSquare size={22} />
            </ActionButton>
            <ActionButton 
              danger 
              onClick={handleClose} 
              title='End Call (ESC)' 
              size={controlButtonSize}
              aria-label="End call (ESC)"
              keyboardHint="ESC"
            >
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
  onExpand,
  ariaLabel,
}) {
  const [isHovered, setIsHovered] = useState(false);
  const initial = (label || '?').trim()[0]?.toUpperCase() || '?';

  return (
    <div
      style={{
        ...styles.videoCard,
        ...cardStyle,
        borderColor: accent,
        transform: isHovered && onExpand && cardStyle !== styles.heroCard ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow: isHovered && onExpand && cardStyle !== styles.heroCard
          ? '6px 6px 0px 0px #000'
          : '4px 4px 0px 0px #000',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      role="region"
      aria-label={ariaLabel || label}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={mutedVideo}
        style={{
          ...styles.video,
          objectFit: videoFit || (compact ? 'cover' : styles.video.objectFit),
        }}
      />

      {(waiting || !cameraOn) && (
        <div style={{
          ...styles.placeholder,
          padding: compact ? 16 : styles.placeholder.padding,
          gap: compact ? 8 : styles.placeholder.gap,
        }}>
          <div style={{
            ...styles.avatar,
            width: compact ? 48 : styles.avatar.width,
            height: compact ? 48 : styles.avatar.height,
            fontSize: compact ? 20 : styles.avatar.fontSize,
          }}>{initial}</div>

          <div style={{
            ...styles.placeholderText,
            fontSize: compact ? 11 : styles.placeholderText.fontSize,
            maxWidth: compact ? 160 : styles.placeholderText.maxWidth,
          }}>{waitingText}</div>
        </div>
      )}

      <div style={{
        ...styles.nameTag,
        left: compact ? 4 : styles.nameTag.left,
        bottom: compact ? 4 : styles.nameTag.bottom,
        padding: compact ? '4px 6px' : styles.nameTag.padding,
        fontSize: compact ? 7 : styles.nameTag.fontSize,
        whiteSpace: compact ? 'nowrap' : undefined,
        overflow: compact ? 'hidden' : undefined,
        textOverflow: compact ? 'ellipsis' : undefined,
        maxWidth: compact ? 'calc(100% - 8px)' : undefined,
      }}>{label}</div>
      {onExpand && (
        <button
          type='button'
          onClick={onExpand}
          title='Toggle fullscreen view'
          aria-label='Toggle fullscreen view'
          style={{
            ...styles.expandButton,
            right: compact ? 4 : (cardStyle === styles.heroCard ? 70 : styles.expandButton.right),
            bottom: compact ? undefined : (cardStyle === styles.heroCard ? undefined : styles.expandButton.bottom),
            top: compact ? 4 : (cardStyle === styles.heroCard ? 16 : undefined),
            opacity: 1,
            width: compact ? 28 : (cardStyle === styles.heroCard ? 44 : styles.expandButton.width),
            height: compact ? 28 : (cardStyle === styles.heroCard ? 44 : styles.expandButton.height),
            borderWidth: cardStyle === styles.heroCard ? 4 : undefined,
            boxShadow: cardStyle === styles.heroCard ? '4px 4px 0px 0px #000' : undefined,
            display: compact ? 'none' : 'flex',
          }}
        >
          {cardStyle === styles.heroCard ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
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
        borderColor: active ? 'rgba(74, 222, 128, 0.4)' : 'rgba(148, 163, 184, 0.18)',
        color: active ? '#dcfce7' : '#cbd5e1',
      }}
    >
      <span
        style={{
          ...styles.statusDot,
          background: active ? '#4ade80' : '#f59e0b',
          boxShadow: `0 0 10px ${active ? 'rgba(74, 222, 128, 0.75)' : 'rgba(245, 158, 11, 0.7)'}`,
        }}
      />
      {label}
    </div>
  );
}

function ActionButton({ children, onClick, active = true, danger = false, title, size = 'normal', ariaLabel, keyboardHint }) {
  const [isHovered, setIsHovered] = useState(false);
  const isLarge = size === 'large';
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
          background: danger
            ? '#FCA5A5'
            : active
              ? '#FACC15'
              : '#e5e5e5',
          color: '#000',
          transform: isHovered ? 'translateY(-2px)' : 'translateY(0)',
          boxShadow: isHovered
            ? '6px 6px 0px 0px #000'
            : danger
              ? '4px 4px 0px 0px #000'
              : '4px 4px 0px 0px #000',
        }}
      >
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
    position: 'fixed',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    background: 'rgba(0, 0, 0, 0.5)',
    backdropFilter: 'blur(8px)',
    animation: 'fadeInScale 300ms ease-out',
  },
  ambientOrbLeft: {
    display: 'none',
  },
  ambientOrbRight: {
    display: 'none',
  },
  grainLayer: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    opacity: 0.06,
    backgroundImage:
      'radial-gradient(#000 1px, transparent 1px)',
    backgroundSize: '4px 4px',
  },
  panel: {
    position: 'relative',
    width: 'min(620px, 100%)',
    maxHeight: 'calc(100vh - 100px)',
    overflow: 'hidden',
    borderRadius: 2,
    border: '4px solid #000',
    background: '#FFFFFF',
    boxShadow: '8px 8px 0px 0px #000',
    padding: '16px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    animation: 'gardenCallPanelIn 320ms cubic-bezier(0.22, 1, 0.36, 1)',
    transition: 'box-shadow 300ms ease-out',
  },
  panelMobile: {
    width: 'min(360px, calc(100vw - 16px))',
    maxWidth: 'min(360px, calc(100vw - 16px))',
    maxHeight: 'calc(100vh - 32px)',
    padding: '8px 8px 12px',
    gap: 6,
    alignSelf: 'stretch',
    marginTop: 0,
  },
  panelWithChat: {
    width: 'min(560px, calc(100vw - 430px))',
    marginRight: 380,
  },
  panelWithChatMobile: {
    width: 'min(336px, calc(100vw - 20px))',
    maxWidth: 'min(336px, calc(100vw - 20px))',
    marginRight: 0,
  },
  panelFullscreen: {
    width: 'min(1120px, 94vw)',
    height: 'min(88vh, 860px)',
    maxHeight: '88vh',
    overflow: 'hidden',
    borderRadius: 2,
    border: '4px solid #000',
    boxShadow: '8px 8px 0px 0px #000',
    padding: '16px',
    zIndex: 9999,
    background: '#FFFFFF',
    backdropFilter: 'none',
  },
  panelFullscreenMobile: {
    width: 'calc(100vw - 12px)',
    height: 'calc(100vh - 24px)',
    maxHeight: 'calc(100vh - 24px)',
    padding: '10px',
  },
  panelFullscreenWithChat: {
    width: 'min(960px, calc(100vw - 430px))',
    height: 'min(88vh, 860px)',
    maxHeight: '88vh',
    overflow: 'hidden',
    borderRadius: 2,
    border: '4px solid #000',
    boxShadow: '8px 8px 0px 0px #000',
    padding: '16px',
    zIndex: 9999,
    background: '#FFFFFF',
    backdropFilter: 'none',
    marginRight: 380,
  },
  panelFullscreenWithChatMobile: {
    width: 'calc(100vw - 12px)',
    height: 'calc(100vh - 24px)',
    maxHeight: 'calc(100vh - 24px)',
    marginRight: 0,
    padding: '10px',
  },
  mobileFullscreenShell: {
    position: 'fixed',
    inset: 0,
    zIndex: 10000,
    overflow: 'hidden',
    background: '#050816',
  },
  mobileBackdropLayer: {
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(180deg, rgba(7, 12, 30, 0.42) 0%, rgba(5, 8, 22, 0.12) 28%, rgba(5, 8, 22, 0.48) 100%)',
    pointerEvents: 'none',
    zIndex: 1,
  },
  mobileRemoteVideo: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
    background: '#020617',
  },
  mobileRemoteFallback: {
    position: 'absolute',
    inset: 0,
    zIndex: 2,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
    background: 'linear-gradient(180deg, rgba(8, 15, 34, 0.92) 0%, rgba(15, 23, 42, 0.98) 100%)',
    textAlign: 'center',
  },
  mobileRemoteAvatar: {
    width: 92,
    height: 92,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
    border: '4px solid #000',
    background: '#FACC15',
    boxShadow: '4px 4px 0px 0px #000',
    color: '#000',
    fontSize: 34,
    fontWeight: 800,
    fontFamily: "'Press Start 2P', cursive",
  },
  mobileRemoteFallbackName: {
    color: '#FFFDF7',
    fontSize: 14,
    fontWeight: 700,
    fontFamily: "'Press Start 2P', cursive",
  },
  mobileRemoteFallbackText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontFamily: "'Space Grotesk', sans-serif",
  },
  mobileTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    padding: '18px 14px 12px',
  },
  mobilePartnerBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    maxWidth: 'calc(100% - 112px)',
    padding: '10px 12px',
    borderRadius: 2,
    border: '4px solid #000',
    background: 'rgba(255, 253, 247, 0.92)',
    boxShadow: '4px 4px 0px 0px #000',
  },
  mobileConnectionDot: {
    width: 10,
    height: 10,
    flexShrink: 0,
    borderRadius: 2,
  },
  mobilePartnerTitle: {
    color: '#000',
    fontSize: 11,
    lineHeight: 1.2,
    fontWeight: 700,
    fontFamily: "'Press Start 2P', cursive",
  },
  mobilePartnerMeta: {
    marginTop: 4,
    color: '#0f172a',
    fontSize: 11,
    lineHeight: 1.2,
    fontFamily: "'VT323', monospace",
  },
  mobileTopActions: {
    display: 'flex',
    gap: 8,
  },
  mobileTopActionButton: {
    width: 40,
    height: 40,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    borderRadius: 2,
    border: '4px solid #000',
    background: '#FACC15',
    color: '#000',
    boxShadow: '4px 4px 0px 0px #000',
    cursor: 'pointer',
  },
  mobileTopActionDanger: {
    background: '#FCA5A5',
  },
  mobileErrorBanner: {
    position: 'absolute',
    top: 82,
    left: 14,
    right: 14,
    zIndex: 3,
    padding: '10px 12px',
    borderRadius: 2,
    border: '4px solid #000',
    background: '#FCA5A5',
    color: '#000',
    boxShadow: '4px 4px 0px 0px #000',
    fontSize: 12,
    fontWeight: 600,
    fontFamily: "'Space Grotesk', sans-serif",
  },
  mobileFloatingSelfView: {
    position: 'absolute',
    width: 112,
    height: 152,
    zIndex: 3,
    touchAction: 'none',
  },
  mobileBottomControls: {
    position: 'absolute',
    left: '50%',
    bottom: 26,
    transform: 'translateX(-50%)',
    zIndex: 3,
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '10px 12px',
    borderRadius: 2,
    border: '4px solid #000',
    background: 'rgba(255, 253, 247, 0.92)',
    boxShadow: '4px 4px 0px 0px #000',
  },
  mobileControlButton: {
    width: 48,
    height: 48,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    borderRadius: 2,
    border: '4px solid #000',
    background: '#E5E7EB',
    color: '#000',
    boxShadow: '3px 3px 0px 0px #000',
    cursor: 'pointer',
  },
  mobileControlButtonActive: {
    background: '#FACC15',
  },
  mobileControlButtonMuted: {
    background: '#CBD5E1',
  },
  mobileControlButtonChatActive: {
    background: '#86EFAC',
  },
  mobileControlButtonEnd: {
    background: '#FCA5A5',
  },
  mobileRemoteMutedTag: {
    position: 'absolute',
    left: 14,
    bottom: 100,
    zIndex: 3,
    padding: '6px 10px',
    borderRadius: 2,
    border: '4px solid #000',
    background: '#FFFDF7',
    color: '#000',
    boxShadow: '4px 4px 0px 0px #000',
    fontSize: 11,
    fontFamily: "'VT323', monospace",
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    paddingBottom: 8,
    borderBottom: '4px solid #000',
    marginBottom: 8,
    minHeight: 'auto',
  },
  headerMobile: {
    alignItems: 'center',
    gap: 6,
    paddingBottom: 5,
    marginBottom: 5,
  },
  headerContent: {
    flex: 1,
  },
  headerRight: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 10,
  },
  headerRightMobile: {
    gap: 4,
  },
  headerRightTop: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  headerRightTopMobile: {
    gap: 4,
  },
  mobileHeaderAction: {
    width: 36,
    height: 36,
    padding: 0,
    boxShadow: '3px 3px 0px 0px #000',
  },
  callTimer: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    borderRadius: 2,
    padding: '8px 14px',
    background: '#FACC15',
    border: '4px solid #000',
    color: '#000',
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: 0.4,
    fontFamily: "'VT323', monospace",
    boxShadow: '4px 4px 0px 0px #000',
    whiteSpace: 'nowrap',
    transition: 'all 300ms ease',
  },
  callTimerMobile: {
    padding: '4px 6px',
    fontSize: 9,
    gap: 5,
    boxShadow: '3px 3px 0px 0px #000',
  },
  timerDot: {
    display: 'inline-block',
    width: 8,
    height: 8,
    borderRadius: 0,
    background: '#000',
    animation: 'gardenTimerDot 1.4s ease-in-out infinite',
  },
  eyebrow: {
    color: '#000',
    fontSize: 9,
    fontWeight: 800,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 4,
    opacity: 0.96,
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    fontFamily: "'Press Start 2P', cursive",
  },
  title: {
    margin: 0,
    color: '#000',
    fontSize: 'clamp(14px, 2.4vw, 18px)',
    lineHeight: 1.3,
    fontWeight: 800,
    fontFamily: "'Press Start 2P', cursive",
  },
  subtitle: {
    margin: '4px 0 0',
    color: '#000',
    fontSize: 'clamp(12px, 1.2vw, 14px)',
    maxWidth: 400,
    lineHeight: 1.4,
    opacity: 0.7,
    fontWeight: 400,
    fontFamily: "'Space Grotesk', sans-serif",
  },
  closeButton: {
    border: '4px solid #000',
    background: '#FACC15',
    color: '#000',
    borderRadius: 2,
    padding: '6px 10px',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: 14,
    width: 40,
    height: 40,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '4px 4px 0px 0px #000',
    transition: 'all 100ms ease',
    outline: 'none',
    fontFamily: "'Press Start 2P', cursive",
  },
  fullscreenCloseButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 10,
    border: '4px solid #000',
    background: '#FACC15',
    color: '#000',
    borderRadius: 2,
    padding: '8px 12px',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 16,
    width: 44,
    height: 44,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '4px 4px 0px 0px #000',
    transition: 'all 100ms ease',
    outline: 'none',
    fontFamily: "'Press Start 2P', cursive",
  },
  errorBanner: {
    borderRadius: 2,
    padding: '10px 14px',
    background: '#FCA5A5',
    border: '4px solid #000',
    color: '#000',
    fontSize: 14,
    fontFamily: "'Space Grotesk', sans-serif",
    fontWeight: 600,
    boxShadow: '4px 4px 0px 0px #000',
  },
  statusChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    borderRadius: 2,
    padding: '6px 11px',
    border: '3px solid #000',
    background: '#FFFDF7',
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: 0.2,
    color: '#000',
    boxShadow: '3px 3px 0px 0px #000',
    fontFamily: "'VT323', monospace",
    transition: 'all 300ms ease',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 0,
    flexShrink: 0,
  },
  videoGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 10,
    maxWidth: '100%',
    flex: 1,
    minHeight: 0,
  },
  videoGridMobile: {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 5,
    alignItems: 'start',
    justifyItems: 'stretch',
    justifyContent: 'space-between',
  },
  videoGridItem: {
    aspectRatio: '1 / 1',
    minHeight: 180,
    maxHeight: 260,
  },
  videoGridItemMobile: {
    aspectRatio: '0.78 / 1',
    minHeight: 92,
    maxHeight: 'min(24vh, 136px)',
    width: '100%',
    maxWidth: 'calc((min(336px, calc(100vw - 20px)) - 29px) / 2)',
    justifySelf: 'stretch',
  },
  mobileCallStage: {
    position: 'relative',
    flex: 1,
    minHeight: '58vh',
    width: '100%',
    overflow: 'hidden',
    borderRadius: 2,
    border: '4px solid #000',
    background: '#0f172a',
    boxShadow: '4px 4px 0px 0px #000',
  },
  mobileMainVideo: {
    position: 'absolute',
    inset: 0,
    borderRadius: 0,
    border: 'none',
    boxShadow: 'none',
  },
  mobileSelfPreview: {
    position: 'absolute',
    width: 112,
    height: 152,
    zIndex: 5,
    touchAction: 'none',
  },
  mobileMinimizedDock: {
    position: 'fixed',
    left: 0,
    right: 0,
    bottom: 84,
    zIndex: 10010,
    pointerEvents: 'none',
  },
  mobileMiniCardButton: {
    position: 'fixed',
    bottom: 84,
    width: 112,
    height: 152,
    padding: 0,
    border: 'none',
    background: 'transparent',
    cursor: 'pointer',
    pointerEvents: 'auto',
  },
  mobileMiniCardButtonLeft: {
    left: 12,
  },
  mobileMiniCardButtonRight: {
    right: 12,
  },
  mobileMinimizedCard: {
    width: '100%',
    height: '100%',
  },
  mobileMinimizedActions: {
    position: 'fixed',
    left: '50%',
    bottom: 94,
    transform: 'translateX(-50%)',
    display: 'flex',
    gap: 8,
    pointerEvents: 'auto',
  },
  mobileMiniActionButton: {
    width: 40,
    height: 40,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
    border: '4px solid #000',
    background: '#FACC15',
    color: '#000',
    boxShadow: '4px 4px 0px 0px #000',
    cursor: 'pointer',
    padding: 0,
  },
  mobileMiniActionButtonDanger: {
    background: '#FCA5A5',
  },
  stage: {
    position: 'relative',
    flex: 1,
    minHeight: 0,
    borderRadius: 2,
    overflow: 'hidden',
    border: '4px solid #000',
    background: '#FFFDF7',
    boxShadow: '4px 4px 0px 0px #000',
    width: '100%',
    height: '100%',
  },
  stageFullscreen: {
    position: 'relative',
    inset: 'auto',
    width: '100%',
    height: '100%',
    borderRadius: 2,
    border: '4px solid #000',
    boxShadow: '4px 4px 0px 0px #000',
    background: '#0a0a0a',
    overflow: 'hidden',
    flex: 'unset',
  },
  stageGlow: {
    display: 'none',
  },
  localPreviewWrap: {
    position: 'absolute',
    right: 16,
    bottom: 100,
    width: 'min(18vw, 180px)',
    minWidth: 130,
    maxWidth: '28%',
    zIndex: 3,
    overflow: 'visible',
  },
  videoCard: {
    position: 'relative',
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    borderRadius: 2,
    border: '4px solid #000',
    background: '#1a1a2e',
    boxShadow: '4px 4px 0px 0px #000',
    transition: 'transform 100ms ease, box-shadow 100ms ease',
    animation: 'fadeInScale 400ms ease-out',
  },
  heroCard: {
    position: 'absolute',
    inset: 0,
    borderRadius: 0,
    border: 'none',
  },
  localPreviewCard: {
    aspectRatio: '1 / 1',
    minHeight: 150,
    borderRadius: 2,
    borderWidth: 4,
    background: '#1a1a2e',
    boxShadow: '4px 4px 0px 0px #000',
    animation: 'fadeInScale 400ms ease-out',
  },
  focusPill: {
    display: 'none',
  },
  video: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
    background: '#020617',
  },
  placeholder: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
    textAlign: 'center',
    background: '#1a1a2e',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 2,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#FACC15',
    border: '4px solid #000',
    color: '#000',
    fontSize: 28,
    fontWeight: 800,
    fontFamily: "'Press Start 2P', cursive",
    boxShadow: '3px 3px 0px 0px #000',
  },
  placeholderTitle: {
    color: '#f8fafc',
    fontWeight: 700,
    fontSize: 14,
    fontFamily: "'Press Start 2P', cursive",
  },
  placeholderText: {
    color: '#94a3b8',
    fontSize: 13,
    lineHeight: 1.5,
    maxWidth: 260,
    fontFamily: "'Space Grotesk', sans-serif",
  },
  nameTag: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    borderRadius: 2,
    padding: '5px 8px',
    background: '#FACC15',
    border: '3px solid #000',
    color: '#000',
    fontSize: 10,
    fontWeight: 700,
    boxShadow: '2px 2px 0px 0px #000',
    fontFamily: "'Press Start 2P', cursive",
  },
  mutedBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    borderRadius: 2,
    padding: '4px 8px',
    background: '#FCA5A5',
    border: '3px solid #000',
    color: '#000',
    fontSize: 10,
    fontWeight: 700,
    boxShadow: '2px 2px 0px 0px #000',
    fontFamily: "'Press Start 2P', cursive",
  },
  expandButton: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 36,
    height: 36,
    borderRadius: 2,
    border: '3px solid #000',
    background: '#FACC15',
    color: '#000',
    cursor: 'pointer',
    boxShadow: '2px 2px 0px 0px #000',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'transform 100ms ease, background 100ms ease',
  },
  expandCornerTopLeft: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 8,
    height: 8,
    borderLeft: '2px solid #000',
    borderTop: '2px solid #000',
  },
  expandCornerTopRight: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRight: '2px solid #000',
    borderTop: '2px solid #000',
  },
  expandCornerBottomLeft: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    width: 8,
    height: 8,
    borderLeft: '2px solid #000',
    borderBottom: '2px solid #000',
  },
  expandCornerBottomRight: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRight: '2px solid #000',
    borderBottom: '2px solid #000',
  },
  controlsDivider: {
    height: 4,
    background: '#000',
    margin: '8px 0',
    flexShrink: 0,
  },
  controls: {
    display: 'flex',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 1,
    flexShrink: 0,
  },
  controlsContainer: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 4,
    zIndex: 10,
  },
  controlsContainerMobile: {
    paddingTop: 4,
    paddingBottom: 2,
  },
  controlsFullscreenBar: {
    position: 'fixed',
    bottom: 28,
    left: '50%',
    transform: 'translateX(-50%)',
    background: '#FFFFFF',
    border: '4px solid #000',
    padding: '10px 18px',
    borderRadius: 2,
    boxShadow: '4px 4px 0px 0px #000',
    zIndex: 100,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlsCenter: {
    display: 'flex',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsCenterMobile: {
    gap: 6,
  },
  actionButton: {
    borderRadius: 2,
    border: '4px solid #000',
    padding: '8px 12px',
    fontSize: 18,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 100ms ease',
    whiteSpace: 'nowrap',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
    letterSpacing: 0,
    minWidth: 44,
    height: 44,
    background: '#FFFFFF',
    color: '#000',
    boxShadow: '4px 4px 0px 0px #000',
  },
  actionButtonLarge: {
    padding: '12px 16px',
    fontSize: 28,
    minWidth: 64,
    height: 64,
    borderRadius: 2,
    boxShadow: '4px 4px 0px 0px #000',
  },
  actionButtonWrapper: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyboardHint: {
    position: 'absolute',
    bottom: 'calc(100% + 8px)',
    left: '50%',
    transform: 'translateX(-50%)',
    borderRadius: 2,
    padding: '4px 8px',
    background: '#FACC15',
    border: '3px solid #000',
    color: '#000',
    fontSize: 10,
    fontWeight: 600,
    fontFamily: "'VT323', monospace",
    whiteSpace: 'nowrap',
    zIndex: 10,
    animation: 'keyboardHintFade 200ms ease',
    boxShadow: '2px 2px 0px 0px #000',
  },
  keyboardHints: {
    borderRadius: 2,
    padding: '12px 16px',
    background: '#FFFDF7',
    border: '4px solid #000',
    color: '#000',
    fontSize: 12,
    boxShadow: '4px 4px 0px 0px #000',
    fontFamily: "'Space Grotesk', sans-serif",
  },
  hintsTitle: {
    fontWeight: 700,
    marginBottom: 8,
    fontSize: 12,
    color: '#000',
    fontFamily: "'Press Start 2P', cursive",
  },
  hintsList: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 8,
  },
  hint: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 11,
    fontFamily: "'VT323', monospace",
    color: '#000',
  },
  helpButton: {
    borderRadius: 2,
    border: '4px solid #000',
    background: '#FFFFFF',
    color: '#000',
    padding: '8px 12px',
    fontSize: 16,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 100ms ease',
    width: 44,
    height: 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    boxShadow: '4px 4px 0px 0px #000',
    fontFamily: "'Press Start 2P', cursive",
  },
};

export default React.memo(GardenVideoCall);
