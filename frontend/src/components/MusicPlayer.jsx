import { useCallback, useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { createPortal } from "react-dom";
import {
  Loader2,
  Meh,
  Music2,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { useMusicSync } from "../hooks/useMusicSync";
import { API_ORIGIN } from "../lib/runtimeConfig";

const API = API_ORIGIN;

// ─── YouTube IFrame API loader (singleton) ───────────────────────────────────
let _ytState = "idle";
let _ytCbs = [];
// Tracks whether user has ever interacted with audio — persists across remounts.
let _audioUnlocked = false;

function loadYouTubeAPI(cb) {
  if (window.YT?.Player) {
    cb();
    return;
  }
  _ytCbs.push(cb);
  if (_ytState !== "idle") return;
  _ytState = "loading";
  const prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => {
    prev?.();
    _ytState = "ready";
    _ytCbs.forEach((fn) => fn());
    _ytCbs = [];
  };
  if (
    !document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
  ) {
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function fmtMs(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function disablePhaser() {
  window.__phaserGame?.scene?.getScene?.("RoomScene")?.input?.keyboard &&
    (window.__phaserGame.scene.getScene("RoomScene").input.keyboard.enabled =
      false);
}
function enablePhaser() {
  window.__phaserGame?.scene?.getScene?.("RoomScene")?.input?.keyboard &&
    (window.__phaserGame.scene.getScene("RoomScene").input.keyboard.enabled =
      true);
}

// ─── MusicPlayer ─────────────────────────────────────────────────────────────
const MusicPlayer = forwardRef(function MusicPlayer({
  socket,
  onClose,
  isFullscreen = false,
  embedded = false,
  isLobby = false,
  onRoomStateChange,
  onMuteChange,
  forceUnlocked = false,
  syncReady = true,
  externalRoomState = null,
}, ref) {
  const [videoId, setVideoId] = useState(null);
  const [nowPlaying, setNowPlaying] = useState(null); // { videoId, title, channel, thumbnail }
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [tab, setTab] = useState("search"); // 'search' | 'playing'

  const playerRef = useRef(null);
  const suppressRef = useRef(false);
  const videoIdRef = useRef(null);
  const nowPlayingRef = useRef(null);
  const autoNextInFlightRef = useRef(false);
  const pendingPlayRef = useRef(null);
  const pendingRemoteQueueRef = useRef([]);
  const isMutedRef = useRef(false);
  const isPlayingRef = useRef(false);
  const roomStateRef = useRef(null);

  const ensureUnmuted = useCallback(() => {
    if (!playerRef.current || isMutedRef.current) return;
    try {
      playerRef.current.setVolume(100);
      playerRef.current.unMute();
    } catch {}
  }, []);

  const resumeRoomPlayback = useCallback(() => {
    if (!playerRef.current) return;
    ensureUnmuted();
    const shouldPlay = Boolean(roomStateRef.current?.isPlaying || isPlayingRef.current);
    if (!shouldPlay) return;
    try {
      const YTState = window.YT?.PlayerState;
      const playerState = playerRef.current.getPlayerState?.();
      if (!YTState || playerState !== YTState.PLAYING) {
        // Track ended naturally — wait for auto-next; don't restart the same track.
        if (YTState && playerState === YTState.ENDED) return;
        const state = roomStateRef.current;
        if (state?.isPlaying && typeof state.position === "number") {
          const elapsed = Date.now() - (state.updatedAt || Date.now());
          playerRef.current.seekTo?.(
            Math.max(0, state.position + elapsed) / 1000,
            true,
          );
        }
        playerRef.current.playVideo();
      }
      setIsPlaying(true);
    } catch {}
  }, [ensureUnmuted]);

  const getActiveRoomState = useCallback(
    () => roomStateRef.current || externalRoomState || null,
    [externalRoomState],
  );

  const applyUnlockedAudio = useCallback(() => {
    _audioUnlocked = true;
    if (isMutedRef.current) return;
    ensureUnmuted();
    resumeRoomPlayback();
    const activeState = getActiveRoomState();
    if ((!playerRef.current || !playerReady) && activeState?.isPlaying) {
      pendingPlayRef.current = {
        position: activeState.position || 0,
        updatedAt: activeState.updatedAt || Date.now(),
      };
    }
  }, [ensureUnmuted, getActiveRoomState, playerReady, resumeRoomPlayback]);

  const {
    roomState,
    remoteEvent,
    clearRemoteEvent,
    emitLoad,
    emitPlay,
    emitPause,
    emitSeek,
  } = useMusicSync(socket, syncReady, isLobby);

  const effectiveRoomState = roomState?.trackUri ? roomState : externalRoomState;

  useEffect(() => {
    onRoomStateChange?.(roomState || null);
  }, [roomState, onRoomStateChange]);

  useEffect(() => {
    roomStateRef.current = effectiveRoomState || null;
  }, [effectiveRoomState]);

  useEffect(() => {
    return () => {
      enablePhaser();
    };
  }, []);

  useEffect(() => {
    videoIdRef.current = videoId;
  }, [videoId]);

  useEffect(() => {
    nowPlayingRef.current = nowPlaying;
  }, [nowPlaying]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    if (!forceUnlocked) return;
    applyUnlockedAudio();
  }, [forceUnlocked, playerReady, videoId, applyUnlockedAudio]);

  useEffect(() => {
    if (!playerReady || !videoId || !effectiveRoomState?.isPlaying) return;
    resumeRoomPlayback();
    const id = setInterval(resumeRoomPlayback, 1200);
    return () => clearInterval(id);
  }, [playerReady, videoId, effectiveRoomState?.isPlaying, resumeRoomPlayback]);

  // ── Create / recreate YT player when videoId changes ─────────────────────
  useEffect(() => {
    if (!videoId) {
      setPlayerReady(false);
      return;
    }
    let cancelled = false;
    setPlayerReady(false);
    setIsPlaying(false);
    setPosition(0);
    setDuration(0);
    setTab("playing");

    loadYouTubeAPI(() => {
      // If the cleanup ran before this callback fired (videoId changed again, or
      // component unmounted), don't create a stale second player.
      if (cancelled) return;
      try {
        playerRef.current?.destroy();
        playerRef.current = null;

        playerRef.current = new window.YT.Player("music-yt-hidden", {
          videoId,
          height: "270",
          width: "480",
          // mute: 1 → Chrome always allows muted autoplay; we call unMute() after
          // the first user gesture so audio starts reliably without fighting the
          // browser's autoplay policy.
          playerVars: { autoplay: 0, controls: 0, playsinline: 1, mute: 1 },
          events: {
            onReady(e) {
              e.target.setVolume(100);
              // Player was created with mute:1 to satisfy Chrome's autoplay
              // policy. If the user already unlocked audio in this session
              // (or manually muted), apply the right state now.
              if (_audioUnlocked && !isMutedRef.current) {
                e.target.unMute();
              } else if (isMutedRef.current) {
                e.target.mute();
              }
              // else: keep muted — unlock happens on first click via the effect below
              setPlayerReady(true);
              setTimeout(resumeRoomPlayback, 0);
              const tryDuration = () => {
                const d = e.target.getDuration();
                if (d > 0) {
                  setDuration(d * 1000);
                } else {
                  setTimeout(tryDuration, 300);
                }
              };
              tryDuration();
            },
            onStateChange(e) {
              if (suppressRef.current) return;
              const S = window.YT.PlayerState;
              if (e.data === S.PLAYING) setIsPlaying(true);
              else if (e.data === S.PAUSED || e.data === S.ENDED)
                setIsPlaying(false);
              if (e.data === S.ENDED && !autoNextInFlightRef.current) {
                autoNextInFlightRef.current = true;
                socket?.emit(
                  "music:auto-next",
                  {
                    current: {
                      videoId: videoIdRef.current,
                      title: nowPlayingRef.current?.title || "",
                      channel: nowPlayingRef.current?.channel || "",
                    },
                  },
                  (res) => {
                    if (!res?.ok && !res?.skipped) {
                      autoNextInFlightRef.current = false;
                    }
                    if (res?.skipped) {
                      setTimeout(() => {
                        autoNextInFlightRef.current = false;
                      }, 4500);
                    }
                  },
                );
              }
            },
          },
        });
      } catch (err) {
        setPlayerReady(false);
      }
    });

    return () => {
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [videoId, resumeRoomPlayback, socket]);

  // ── Poll position ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!playerReady) return;
    const id = setInterval(() => {
      const t = playerRef.current?.getCurrentTime?.();
      if (t !== undefined) setPosition(t * 1000);
    }, 500);
    return () => clearInterval(id);
  }, [playerReady]);

  // Apply a queued remote play once the rebuilt player becomes ready.
  useEffect(() => {
    if (!playerReady || !pendingPlayRef.current) return;
    const payload = pendingPlayRef.current;
    pendingPlayRef.current = null;
    try {
      const elapsed = Date.now() - (payload.updatedAt || Date.now());
      playerRef.current?.seekTo(
        Math.max(0, payload.position + elapsed) / 1000,
        true,
      );
      playerRef.current?.playVideo();
      setIsPlaying(true);
      // Auto-play from queue: broadcast play to all other lobby members
      if (payload.autoEmitPlay) {
        emitPlay(payload.position || 0);
      }
    } catch (err) {}
  }, [playerReady, videoId, emitPlay]);

  // On first user interaction: unMute the YT player so audio starts.
  // The player was started with mute:1 (Chrome allows muted autoplay), so we
  // only need to undo YT's own mute — no Chrome policy unlock required.
  useEffect(() => {
    if (!playerReady || _audioUnlocked) return;
    let done = false;
    const unlock = () => {
      if (done) return;
      done = true;
      applyUnlockedAudio();
      document.removeEventListener('click', unlock, true);
      document.removeEventListener('keydown', unlock, true);
    };
    document.addEventListener('click', unlock, { capture: true, once: true });
    document.addEventListener('keydown', unlock, { capture: true, once: true });
    return () => {
      document.removeEventListener('click', unlock, true);
      document.removeEventListener('keydown', unlock, true);
    };
  }, [playerReady, applyUnlockedAudio]);

  // Resume playback the moment the user returns to this tab.
  // YouTube's IFrame player pauses itself when the hosting page becomes hidden;
  // the 1200ms poll interval would eventually fix this, but waiting up to 1.2s
  // is audibly noticeable. visibilitychange fires synchronously on tab focus.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        resumeRoomPlayback();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [resumeRoomPlayback]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("together:music-media-state", {
        detail: { playing: Boolean(isPlaying && videoId) },
      }),
    );

    return () => {
      window.dispatchEvent(
        new CustomEvent("together:music-media-state", {
          detail: { playing: false },
        }),
      );
    };
  }, [isPlaying, videoId]);

  // ── Remote socket events ──────────────────────────────────────────────────
  useEffect(() => {
    if (!remoteEvent) return;
    const { type, payload } = remoteEvent;

    // short suppress to avoid echoing state back to server
    suppressRef.current = true;
    setTimeout(() => {
      suppressRef.current = false;
    }, 500);

    // Debug
    try {
      console.debug && console.debug("music:remoteEvent", type, payload);
    } catch {}

    const enqueueOrHandle = (evt) => {
      const { t, p } = evt;
      if (t === "load") {
        setVideoId(p.trackUri);
        setNowPlaying(p.trackMeta || null);
        // Only clear the in-flight guard when a real track loads. For null loads
        // (music stopped) the guard stays true until destroyed — the player is
        // about to be torn down, so no ENDED can fire. loadAndPlay resets it
        // explicitly when the next song is queued.
        if (p.trackUri) {
          autoNextInFlightRef.current = false;
        }
      } else if (t === "sync") {
        if (!p.trackUri) return;
        setNowPlaying(p.trackMeta || null);
        autoNextInFlightRef.current = false;
        const elapsed = p.isPlaying
          ? Date.now() - (p.updatedAt || Date.now())
          : 0;
        const seekSec = (p.position + elapsed) / 1000;
        if (p.trackUri !== videoIdRef.current) {
          pendingPlayRef.current = p.isPlaying
            ? { position: p.position, updatedAt: p.updatedAt }
            : null;
          setVideoId(p.trackUri);
        } else if (!playerReady) {
          pendingRemoteQueueRef.current.push(evt);
        } else {
          try {
            playerRef.current?.seekTo(seekSec, true);
            p.isPlaying
              ? playerRef.current?.playVideo()
              : playerRef.current?.pauseVideo();
          } catch (err) {}
        }
      } else if (t === "play") {
        if (!playerReady) {
          pendingRemoteQueueRef.current.push(evt);
          return;
        }
        try {
          const elapsed = Date.now() - (p.updatedAt || Date.now());
          playerRef.current?.seekTo(
            Math.max(0, p.position + elapsed) / 1000,
            true,
          );
          playerRef.current?.playVideo();
          setIsPlaying(true);
        } catch (err) {}
      } else if (t === "pause") {
        if (!playerReady) {
          pendingRemoteQueueRef.current.push(evt);
          return;
        }
        try {
          playerRef.current?.pauseVideo();
          playerRef.current?.seekTo(p.position / 1000, true);
          setIsPlaying(false);
          setPosition(p.position);
        } catch (err) {}
      } else if (t === "seek") {
        if (!playerReady) {
          pendingRemoteQueueRef.current.push(evt);
          return;
        }
        try {
          playerRef.current?.seekTo(p.position / 1000, true);
          setPosition(p.position);
        } catch (err) {}
      }
    };

    // enqueue or handle the incoming event
    enqueueOrHandle({ t: type, p: payload });

    // clear remote event — MusicPlayer no longer needs to explicitly clear on each
    clearRemoteEvent();
  }, [remoteEvent, playerReady, clearRemoteEvent]);

  // Drain pending remote queue when player becomes ready
  useEffect(() => {
    if (!playerReady) return;
    if (!pendingRemoteQueueRef.current.length) return;
    try {
      console.debug && console.debug("draining music remote queue", pendingRemoteQueueRef.current.length);
    } catch {}
    const q = pendingRemoteQueueRef.current.splice(0, pendingRemoteQueueRef.current.length);
    q.forEach((evt) => {
      const { t, p } = evt;
      try {
        if (t === "load") {
          setVideoId(p.trackUri);
          setNowPlaying(p.trackMeta || null);
        } else if (t === "sync") {
          const elapsed = p.isPlaying ? Date.now() - (p.updatedAt || Date.now()) : 0;
          const seekSec = (p.position + elapsed) / 1000;
          if (p.trackUri !== videoIdRef.current) {
            pendingPlayRef.current = p.isPlaying ? { position: p.position, updatedAt: p.updatedAt } : null;
            setVideoId(p.trackUri);
          } else {
            playerRef.current?.seekTo(seekSec, true);
            p.isPlaying ? playerRef.current?.playVideo() : playerRef.current?.pauseVideo();
          }
        } else if (t === "play") {
          const elapsed = Date.now() - (p.updatedAt || Date.now());
          playerRef.current?.seekTo(Math.max(0, p.position + elapsed) / 1000, true);
          playerRef.current?.playVideo();
          setIsPlaying(true);
        } else if (t === "pause") {
          playerRef.current?.pauseVideo();
          playerRef.current?.seekTo(p.position / 1000, true);
          setIsPlaying(false);
          setPosition(p.position);
        } else if (t === "seek") {
          playerRef.current?.seekTo(p.position / 1000, true);
          setPosition(p.position);
        }
      } catch (err) {}
    });
  }, [playerReady]);

  // ── Auto-load room track on open ──────────────────────────────────────────
  useEffect(() => {
    if (!effectiveRoomState?.trackUri) return;
    if (!videoId) {
      // If music is already playing when we join, queue a pending play so the
      // player starts audio immediately once the YouTube player is ready.
      if (effectiveRoomState.isPlaying) {
        pendingPlayRef.current = {
          position: effectiveRoomState.position || 0,
          updatedAt: effectiveRoomState.updatedAt || Date.now(),
        };
      }
      setVideoId(effectiveRoomState.trackUri);
    }
    if (effectiveRoomState.trackMeta) setNowPlaying(effectiveRoomState.trackMeta);
  }, [effectiveRoomState, videoId]);

  // ── Search ────────────────────────────────────────────────────────────────
  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `${API}/api/music/search?q=${encodeURIComponent(searchQuery)}`,
      );
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      setSearchResults(data);
    } catch (e) {
      setSearchError(e.message);
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  // ── Pick a track ──────────────────────────────────────────────────────────
  const handlePickTrack = useCallback(
    (track) => {
      setNowPlaying(track);
      setVideoId(track.videoId);
      autoNextInFlightRef.current = false;
      emitLoad(track.videoId, {
        videoId: track.videoId,
        title: track.title,
        channel: track.channel,
        thumbnail: track.thumbnail,
      });
      setSearchResults([]);
      setSearchQuery("");
    },
    [emitLoad],
  );

  // ── Controls ──────────────────────────────────────────────────────────────
  const handlePlayPause = useCallback(() => {
    if (!playerReady) return;
    suppressRef.current = true;
    setTimeout(() => {
      suppressRef.current = false;
    }, 300);
    if (isPlaying) {
      playerRef.current?.pauseVideo();
      emitPause(position);
      setIsPlaying(false);
    } else {
      playerRef.current?.playVideo();
      emitPlay(position);
      setIsPlaying(true);
    }
  }, [playerReady, isPlaying, position, emitPlay, emitPause]);

  const ensurePlay = useCallback(() => {
    if (!videoId || isPlayingRef.current) return;
    if (!playerReady) {
      pendingPlayRef.current = {
        position: roomStateRef.current?.position || 0,
        updatedAt: Date.now(),
        autoEmitPlay: true,
      };
      return;
    }
    try {
      playerRef.current?.playVideo();
      emitPlay(position || 0);
      setIsPlaying(true);
    } catch {}
  }, [playerReady, videoId, emitPlay, position]);

  const toggleMute = useCallback(() => {
    const next = !isMuted;
    isMutedRef.current = next;
    if (next) {
      playerRef.current?.mute();
    } else {
      applyUnlockedAudio();
    }
    setIsMuted(next);
    onMuteChange?.(next);
  }, [isMuted, onMuteChange, applyUnlockedAudio]);

  useImperativeHandle(ref, () => ({
    handlePlayPause,
    ensurePlay,
    toggleMute,
    isMuted,
    isPlaying,
    // Called by LobbyPage's first-click handler so audio unlocks even when the
    // YT player isn't ready yet at the time of the click.
    unlockAudio: applyUnlockedAudio,
    loadAndPlay: (trackUri, meta) => {
      if (!trackUri) return;
      setNowPlaying(meta || null);
      autoNextInFlightRef.current = false;
      // pendingPlayRef is consumed when playerReady fires; autoEmitPlay=true
      // broadcasts music:play to all other lobby members once YT player is ready.
      pendingPlayRef.current = { position: 0, updatedAt: Date.now(), autoEmitPlay: true };
      setVideoId(trackUri);
      emitLoad(trackUri, meta);
    },
  }), [handlePlayPause, ensurePlay, toggleMute, isMuted, isPlaying, emitLoad, applyUnlockedAudio]);

  const handleSeek = useCallback(
    (e) => {
      const pos = Number(e.target.value);
      suppressRef.current = true;
      setTimeout(() => {
        suppressRef.current = false;
      }, 300);
      playerRef.current?.seekTo(pos / 1000, true);
      setPosition(pos);
      emitSeek(pos);
    },
    [emitSeek],
  );

  const seekByMs = useCallback(
    (deltaMs) => {
      if (!playerReady) return;

      const currentMs =
        typeof playerRef.current?.getCurrentTime === "function"
          ? playerRef.current.getCurrentTime() * 1000
          : position;
      const maxMs = duration > 0 ? duration : Number.POSITIVE_INFINITY;
      const nextPos = Math.max(0, Math.min(currentMs + deltaMs, maxMs));

      suppressRef.current = true;
      setTimeout(() => {
        suppressRef.current = false;
      }, 300);

      playerRef.current?.seekTo(nextPos / 1000, true);
      setPosition(nextPos);
      emitSeek(nextPos);
    },
    [playerReady, position, duration, emitSeek],
  );

  const handleSeekBackward = useCallback(() => {
    seekByMs(-5000);
  }, [seekByMs]);

  const handleSeekForward = useCallback(() => {
    seekByMs(5000);
  }, [seekByMs]);

  // ── Keyboard Shortcuts ────────────────────────────────────────────────────
  // Disabled when embedded (lobby sidebar) so arrow keys never seek music
  // while the player is walking around the lobby.
  useEffect(() => {
    if (embedded) return;
    const handleKeyDown = (e) => {
      // Ignore if user is typing in an input or textarea
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea") return;

      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeekForward();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeekBackward();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [embedded, handlePlayPause, handleSeekForward, handleSeekBackward]);

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div
      className={
        embedded
          ? "relative w-full"
          : "fixed inset-0 z-50 flex items-center justify-center bg-ink/80"
      }
      style={embedded || isFullscreen ? undefined : { top: "var(--room-top, 48px)", bottom: "var(--room-bottom, 0px)" }}
      onClick={
        embedded
          ? undefined
          : (e) => e.target === e.currentTarget && onClose?.()
      }>
      {/* Off-screen YouTube player — needs real dimensions to load audio */}
      <div
        id="music-yt-hidden"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 480,
          height: 270,
          pointerEvents: "none",
          opacity: 0,
          overflow: 'hidden',
        }}
      />

      <div
        className={
          embedded
            ? "feature-mobile-compact mobile-modal-panel w-full bg-cloud border-4 border-ink rounded-sm shadow-neo-lg flex flex-col overflow-hidden"
            : "feature-mobile-compact mobile-modal-panel max-w-[620px] bg-cloud border-4 border-ink rounded-sm shadow-neo-lg flex flex-col overflow-hidden md:max-h-[90vh]"
        }
        style={{
          width: embedded ? "100%" : "96%",
        }}>
        {/* ── Header ────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-5 py-3 bg-sunny border-b-4 border-ink flex-shrink-0">
          <div className="flex items-center gap-3">
            {/* Music icon */}
            <div
              className="w-10 h-10 rounded-sm border-4 border-ink bg-action flex items-center justify-center shadow-neo-sm"
              style={{ fontSize: 18 }}>
              <Music2
                className="w-5 h-5 text-ink"
                strokeWidth={2.5}
              />
            </div>
            <div>
              <div className="font-pixel text-ink text-xs">Listen Together</div>
              <div className="font-sans text-ink/60 text-xs mt-0.5">
                YouTube Music
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsHelpOpen(true)}
              className="w-9 h-9 bg-cloud border-4 border-ink rounded-sm shadow-neo-sm font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
              aria-label="Open music help"
              title="How to use music">
              ?
            </button>
            <button
              onClick={onClose}
              disabled={embedded}
              className="w-9 h-9 bg-cloud border-4 border-ink rounded-sm shadow-neo-sm font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo active:translate-y-1 active:translate-x-1 active:shadow-none transition-all">
              <X
                className="w-4 h-4"
                strokeWidth={3}
              />
            </button>
          </div>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────────────── */}
        <div className="flex border-b-4 border-ink flex-shrink-0">
          {["search", "playing"].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-3 font-pixel text-[10px] cursor-pointer border-none transition-all ${
                tab === t
                  ? "bg-action text-cloud border-b-0"
                  : "bg-cloud text-ink/50 hover:bg-sky/20"
              }`}>
              <span className="inline-flex items-center justify-center gap-1.5">
                {t === "search" ? (
                  <>
                    <Search
                      className="w-3 h-3"
                      strokeWidth={2.5}
                    />{" "}
                    Search
                  </>
                ) : (
                  <>
                    <Play
                      className="w-3 h-3"
                      strokeWidth={2.5}
                    />{" "}
                    Now Playing
                  </>
                )}
              </span>
            </button>
          ))}
        </div>

        {/* ── Content ───────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#FFFDF7]">
          {/* ── SEARCH TAB ──────────────────────────────────────────────── */}
          {tab === "search" && (
            <div className="grid gap-4">
              {/* Search bar — Neobrutalist style */}
              <div className="flex gap-0 pointer-events-auto">
                <div className="flex-1 relative pointer-events-auto">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40 text-sm pointer-events-none">
                    <Search
                      className="w-4 h-4"
                      strokeWidth={2.5}
                    />
                  </span>
                  <input
                    type="text"
                    placeholder="Search YouTube…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") handleSearch();
                    }}
                    onFocus={(e) => {
                      disablePhaser();
                      e.target.parentNode.style.borderColor = "#065fd4";
                    }}
                    onBlur={(e) => {
                      enablePhaser();
                      e.target.parentNode.style.borderColor =
                        "rgba(255,255,255,0.15)";
                    }}
                    className="w-full box-border bg-cloud border-4 border-ink border-r-0 rounded-none py-2.5 pl-10 pr-3 text-ink font-sans text-sm outline-none transition-colors focus:bg-sky/10"
                  />
                </div>
                <button
                  onClick={handleSearch}
                  disabled={searching}
                  className={`bg-sunny border-4 border-ink border-l-0 rounded-none px-5 py-2.5 text-ink font-pixel text-xs flex items-center gap-1.5 hover:-translate-y-0.5 active:translate-y-0.5 transition-all ${
                    searching
                      ? "cursor-not-allowed opacity-70"
                      : "cursor-pointer"
                  }`}>
                  {searching ? (
                    <span className="font-sans text-xs text-ink/60">
                      Searching…
                    </span>
                  ) : (
                    <Search
                      className="w-4 h-4"
                      strokeWidth={2.5}
                    />
                  )}
                </button>
              </div>

              {/* Search error */}
              {searchError && (
                <div className="bg-alert/10 border-4 border-alert text-alert font-sans text-xs text-center py-2 px-3 rounded-sm">
                  {searchError}
                </div>
              )}

              {/* Results — Neobrutalist cards */}
              {searchResults.length > 0 && (
                <div className="grid gap-3">
                  {searchResults.map((r) => (
                    <button
                      key={r.videoId}
                      onClick={() => handlePickTrack(r)}
                      className="flex gap-3 bg-cloud border-4 border-ink rounded-sm p-2 cursor-pointer text-left w-full shadow-neo-sm hover:-translate-y-1 hover:shadow-neo active:translate-y-1 active:translate-x-1 active:shadow-none transition-all items-start"
                      onMouseEnter={(e) => {
                        e.currentTarget.querySelector(
                          ".yt-play-overlay",
                        ).style.opacity = "1";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.querySelector(
                          ".yt-play-overlay",
                        ).style.opacity = "0";
                      }}>
                      {/* Thumbnail — 16:9 */}
                      <div
                        className="relative flex-shrink-0 overflow-hidden border-4 border-ink rounded-sm"
                        style={{ width: 160 }}>
                        <img
                          src={r.thumbnail}
                          alt=""
                          className="block object-cover"
                          style={{
                            width: 160,
                            height: 90,
                          }}
                        />
                        {/* Play overlay on hover */}
                        <div className="yt-play-overlay absolute inset-0 bg-ink/50 flex items-center justify-center opacity-0 transition-opacity">
                          <div
                            className="w-9 h-9 rounded-sm bg-red-500 border-2 border-ink flex items-center justify-center text-cloud text-sm"
                            style={{ paddingLeft: 3 }}>
                            <Play
                              className="w-4 h-4 text-cloud"
                              strokeWidth={2.5}
                              fill="currentColor"
                            />
                          </div>
                        </div>
                        {/* Duration badge */}
                        {r.duration && (
                          <span className="absolute bottom-1 right-1 bg-ink text-cloud font-pixel text-[8px] px-1.5 py-0.5 rounded-sm">
                            {r.duration}
                          </span>
                        )}
                      </div>

                      {/* Text info */}
                      <div className="flex-1 min-w-0 pt-0.5">
                        <div
                          className="text-ink font-sans text-sm font-bold leading-snug"
                          style={{
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}>
                          {r.title}
                        </div>
                        <div className="text-ink/60 font-sans text-xs mt-1.5 flex items-center gap-1">
                          {/* Channel icon */}
                          <span
                            className="w-4 h-4 rounded-sm bg-red-500 border-2 border-ink inline-flex items-center justify-center text-cloud flex-shrink-0"
                            style={{ fontSize: 6 }}>
                            <Play
                              className="w-2.5 h-2.5 text-cloud"
                              strokeWidth={2.5}
                              fill="currentColor"
                            />
                          </span>
                          <span className="overflow-hidden text-ellipsis whitespace-nowrap">
                            {r.channel}
                          </span>
                        </div>
                        <div
                          className="mt-2 inline-block bg-sunny border-2 border-ink text-ink font-pixel rounded-sm px-2 py-0.5"
                          style={{ fontSize: 8, letterSpacing: 1 }}>
                          PLAY
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Empty state */}
              {!searching && searchResults.length === 0 && (
                <div className="text-center py-10">
                  {searchQuery && !searching ? (
                    <>
                      <div className="mb-3 flex justify-center">
                        <Meh
                          className="w-10 h-10 text-ink/60"
                          strokeWidth={2}
                        />
                      </div>
                      <div className="text-ink/60 font-sans text-sm">
                        No results for "{searchQuery}"
                      </div>
                      <div className="text-ink/40 font-sans text-xs mt-1.5">
                        Try different keywords
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Music icon block */}
                      <div className="w-16 h-16 rounded-sm border-4 border-ink bg-red-500 shadow-neo mx-auto mb-4 flex items-center justify-center text-cloud text-2xl">
                        <Play
                          className="w-8 h-8 text-cloud"
                          strokeWidth={2.5}
                          fill="currentColor"
                        />
                      </div>
                      <div className="text-ink font-pixel text-xs">
                        Search YouTube
                      </div>
                      <div className="text-ink/50 font-sans text-sm mt-2">
                        Find any song, music video, or playlist
                      </div>
                      <div className="text-ink/50 font-sans text-sm mt-0.5">
                        and listen together in sync
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── NOW PLAYING TAB ─────────────────────────────────────────── */}
          {tab === "playing" && (
            <div className="grid gap-5">
              {videoId ? (
                <>
                  {/* Track card */}
                  <div className="border-4 border-ink rounded-sm overflow-hidden bg-cloud shadow-neo">
                    {/* Thumbnail */}
                    <div className="relative border-b-4 border-ink">
                      <img
                        src={
                          nowPlaying?.thumbnail ||
                          `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`
                        }
                        alt=""
                        className="w-full block object-cover"
                        style={{ aspectRatio: "16/9" }}
                      />
                      {/* Gradient overlay */}
                      <div
                        className="absolute inset-0"
                        style={{
                          background:
                            "linear-gradient(to top, rgba(0,0,0,0.45) 0%, transparent 55%)",
                        }}
                      />
                      {/* Loading bar when player not ready */}
                      {!playerReady && (
                        <div className="absolute bottom-0 left-0 right-0 h-1 bg-ink/30 overflow-hidden">
                          <div
                            className="h-full bg-action animate-pulse"
                            style={{ width: "60%" }}
                          />
                        </div>
                      )}
                      {/* Playing indicator badge */}
                      {playerReady && isPlaying && (
                        <div className="absolute top-2 left-2 flex items-center gap-1 bg-ink/70 px-1.5 py-0.5 border border-white/20">
                          <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                          <span className="font-pixel text-[6px] text-cloud uppercase">Live</span>
                        </div>
                      )}
                    </div>

                    {/* Info + controls */}
                    <div className="p-4">
                      <div className="text-ink font-pixel text-xs leading-relaxed whitespace-nowrap overflow-hidden text-ellipsis">
                        {nowPlaying?.title || "Loading…"}
                      </div>
                      <div className="text-ink/50 font-sans text-xs mt-1">
                        {nowPlaying?.channel || "YouTube"}
                      </div>

                      {/* Seek bar */}
                      <div className="mt-4">
                        <div
                          className="relative border-4 border-ink bg-ink/10 overflow-hidden"
                          style={{ height: 18 }}
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-action"
                            style={{
                              width: duration > 0 ? `${(position / duration) * 100}%` : "0%",
                              transition: "width 0.5s linear",
                            }}
                          />
                          <input
                            type="range"
                            min={0}
                            max={duration || 1}
                            step={500}
                            value={position}
                            onChange={handleSeek}
                            disabled={!playerReady}
                            className="absolute inset-0 w-full h-full opacity-0 m-0 p-0"
                            style={{ cursor: playerReady ? "pointer" : "default" }}
                          />
                        </div>
                        <div className="flex justify-between mt-1.5 px-0.5">
                          <span className="text-ink/50 font-retro text-sm leading-none">
                            {fmtMs(position)}
                          </span>
                          <span className="text-ink/50 font-retro text-sm leading-none">
                            {fmtMs(duration)}
                          </span>
                        </div>
                      </div>

                      {/* Playback controls */}
                      <div className="flex items-center justify-center gap-3 mt-4">
                        <button
                          onClick={handleSeekBackward}
                          disabled={!playerReady}
                          className={`w-12 h-12 border-4 border-ink rounded-sm flex items-center justify-center text-xl transition-all ${
                            playerReady
                              ? "bg-sunny text-ink shadow-neo cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none"
                              : "bg-ink/10 text-ink/30 cursor-not-allowed"
                          }`}
                          aria-label="Skip backward 5 seconds"
                          title="Back 5s">
                          <SkipBack
                            className="w-5 h-5"
                            strokeWidth={2.5}
                          />
                        </button>
                        <button
                          onClick={handlePlayPause}
                          disabled={!playerReady}
                          className={`w-12 h-12 border-4 border-ink rounded-sm flex items-center justify-center text-xl transition-all ${
                            playerReady
                              ? "bg-sunny text-ink shadow-neo cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none"
                              : "bg-ink/10 text-ink/30 cursor-not-allowed"
                          }`}>
                          {playerReady ? (
                            isPlaying ? (
                              <Pause
                                className="w-5 h-5"
                                strokeWidth={2.5}
                              />
                            ) : (
                              <Play
                                className="w-5 h-5"
                                strokeWidth={2.5}
                                fill="currentColor"
                              />
                            )
                          ) : (
                            <Loader2
                              className="w-5 h-5 animate-spin"
                              strokeWidth={2.5}
                            />
                          )}
                        </button>
                        <button
                          onClick={handleSeekForward}
                          disabled={!playerReady}
                          className={`w-12 h-12 border-4 border-ink rounded-sm flex items-center justify-center text-xl transition-all ${
                            playerReady
                              ? "bg-sunny text-ink shadow-neo cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none"
                              : "bg-ink/10 text-ink/30 cursor-not-allowed"
                          }`}
                          aria-label="Skip forward 5 seconds"
                          title="Forward 5s">
                          <SkipForward
                            className="w-5 h-5"
                            strokeWidth={2.5}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-10">
                  <div className="w-16 h-16 border-4 border-ink shadow-neo mx-auto mb-4 flex items-center justify-center bg-cloud">
                    <Music2 className="w-8 h-8 text-ink/25" strokeWidth={2} />
                  </div>
                  <div className="font-pixel text-[9px] text-ink/35 uppercase">Nothing playing</div>
                  <div className="text-ink/40 font-sans text-sm mt-2">
                    Search for a song to get started
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isHelpOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(e) =>
              e.target === e.currentTarget && setIsHelpOpen(false)
            }>
            <div className="mobile-modal-panel max-w-xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden md:max-h-[calc(100vh-120px)] md:overflow-y-auto">
              <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                <h3 className="font-pixel text-ink text-xs">How to use</h3>
                <button
                  onClick={() => setIsHelpOpen(false)}
                  className="w-8 h-8 bg-cloud border-4 border-ink rounded-sm shadow-neo-sm font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  aria-label="Close music help">
                  X
                </button>
              </div>

              <div className="px-4 py-4 space-y-3 text-ink font-sans text-sm leading-relaxed bg-cloud">
                <p>
                  1. Open the <strong>Search</strong> tab and type in the field
                  labeled <strong>Search YouTube…</strong>.
                </p>
                <p>
                  2. Press <strong>Enter</strong> or click the search button.
                  During request, it shows <strong>Searching…</strong>.
                </p>
                <p>
                  3. Pick any result card and click <strong>PLAY</strong>. The
                  player switches to <strong>Now Playing</strong>.
                </p>
                <p>
                  4. In <strong>Now Playing</strong>, use back/forward buttons
                  for <strong>5s</strong> jumps, use the center button for
                  play/pause, or drag the seek bar.
                </p>
                <p>
                  5. Keyboard shortcuts work when not typing:{" "}
                  <strong>Space</strong> for play/pause,{" "}
                  <strong>ArrowLeft</strong> for back 5s,{" "}
                  <strong>ArrowRight</strong> for forward 5s.
                </p>
                <p>
                  6. If nothing is loaded yet, you will see{" "}
                  <strong>Nothing playing yet — search for a song</strong>.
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
          </div>,
          document.body,
        )}
    </div>
  );
});

export default MusicPlayer;
