import { useCallback, useEffect, useRef, useState } from "react";
import jioHotstarIcon from "../../assets/icons/jiohotstar.jpg";
import netMirrorIcon from "../../assets/icons/netmirror.jpg";
import netflixIcon from "../../assets/icons/netflix.png";
import primeVideoIcon from "../../assets/icons/primevideo.png";
import youtubeIcon from "../../assets/icons/youtube.png";
import { createPortal } from "react-dom";
import { Loader2, Maximize, Pause, Play, Search } from "lucide-react";
import { createSession } from "../api/client";
import { API_ORIGIN } from "../lib/runtimeConfig";
import {
  createRtcConfiguration,
  warnIfMissingTurn,
} from "../lib/webrtcConfig";

const API = API_ORIGIN;
const NETMIRROR_ICON_URL = netMirrorIcon;
const NETFLIX_ICON_URL = netflixIcon;
const YOUTUBE_ICON_URL = youtubeIcon;
const HOTSTAR_ICON_URL = jioHotstarIcon;
const PRIME_ICON_URL = primeVideoIcon;
const DESKTOP_ONLY_WATCH_PROVIDERS = new Set([
  "netmirror",
  "hotstar",
  "prime",
  "netflix",
]);
const WATCH_PROVIDER_CONFIG = {
  netmirror: {
    label: "NetMirror",
    icon: NETMIRROR_ICON_URL,
    launchUrl: "https://netmirror.gg/",
  },
  youtube: {
    label: "YouTube",
    icon: YOUTUBE_ICON_URL,
    launchUrl: "https://www.youtube.com/",
  },
  hotstar: {
    label: "JioHotstar",
    icon: HOTSTAR_ICON_URL,
    launchUrl: "https://www.hotstar.com/",
  },
  prime: {
    label: "Prime Video",
    icon: PRIME_ICON_URL,
    launchUrl: "https://www.amazon.com/prime",
  },
  netflix: {
    label: "Netflix",
    icon: NETFLIX_ICON_URL,
    launchUrl: "https://www.netflix.com/",
  },
};

function ProviderIcon({ src, alt, label, size = 16 }) {
  return (
    <span
      style={{
        minWidth: size,
        width: size,
        height: size,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}>
      <img
        src={src}
        alt={alt}
        style={{ width: size, height: size, objectFit: "contain" }}
        onError={(event) => {
          event.currentTarget.style.display = "none";
          const fallback = event.currentTarget.nextElementSibling;
          if (fallback) fallback.style.display = "inline-flex";
        }}
      />
      <span
        aria-hidden="true"
        style={{
          display: "none",
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 4,
          border: "1px solid #111827",
          background: "#ffffff",
          color: "#111827",
          fontFamily: "'Nunito', monospace",
          fontSize: Math.max(7, Math.floor(size * 0.45)),
          lineHeight: 1,
        }}>
        {String(label || "?").slice(0, 1).toUpperCase()}
      </span>
    </span>
  );
}

// ─── YouTube IFrame API loader (shared singleton) ──────────────────────────
let _ytState = "idle";
let _ytCbs = [];
function loadYouTubeAPI(cb) {
  if (window.YT?.Player) {
    _ytState = "ready";
    cb();
    return;
  }
  if (_ytState === "ready") {
    cb();
    return;
  }
  _ytCbs.push(cb);
  if (_ytState === "loading") return;
  _ytState = "loading";
  window.onYouTubeIframeAPIReady = () => {
    _ytState = "ready";
    _ytCbs.forEach((f) => f());
    _ytCbs = [];
  };
  const s = document.createElement("script");
  s.src = "https://www.youtube.com/iframe_api";
  s.onerror = () => {
    _ytState = "idle";
    _ytCbs = [];
  };
  document.head.appendChild(s);
}

function parseYouTubeId(input) {
  if (!input?.trim()) return null;
  const t = input.trim();
  const m1 = t.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (m1) return m1[1];
  const m2 = t.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (m2) return m2[1];
  if (/^[a-zA-Z0-9_-]{11}$/.test(t)) return t;
  return null;
}

function fmtSec(s) {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

// ─── YouTubeWatchPlayer ────────────────────────────────────────────────────
const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SUPPRESS_MS = 400;
// YouTube quality levels: label → API value, ordered lowest to highest
const QUALITY_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "tiny", label: "144p" },
  { value: "small", label: "240p" },
  { value: "medium", label: "360p" },
  { value: "large", label: "480p" },
  { value: "hd720", label: "720p" },
  { value: "hd1080", label: "1080p" },
  { value: "hd1440", label: "1440p" },
  { value: "highres", label: "4K" },
];

const TOLERANCE_SEC = 2.5;
const HEARTBEAT_INTERVAL_MS = 4000;
const CATCH_UP_COOLDOWN_MS = 15000;

function YouTubeWatchPlayer({ socket }) {
  const divRef = useRef(null);
  const ytRef = useRef(null);
  const playerContainerRef = useRef(null);
  const socketRef = useRef(socket);
  socketRef.current = socket;

  const [ytReady, setYtReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasVideo, setHasVideo] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [currentQuality, setCurrentQuality] = useState("auto");
  const [availableQualities, setAvailableQualities] = useState([]);
  const [disconnectNotice, setDisconnectNotice] = useState(null);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [showFullscreenTimeline, setShowFullscreenTimeline] = useState(false);
  const isNarrowViewport =
    typeof window !== "undefined" ? window.innerWidth <= 360 : false;

  const suppressRef = useRef(false);
  const lastStateRef = useRef(null);
  const disconnectNoticeTimerRef = useRef(null);
  const fullscreenTimelineTimerRef = useRef(null);
  const hasVideoRef = useRef(false);
  const lastCatchUpAtRef = useRef(0);
  const playingRef = useRef(false);
  const pendingSyncRef = useRef(null);
  const playerReadyRef = useRef(false);
  hasVideoRef.current = hasVideo;
  playingRef.current = playing;

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [nowPlaying, setNowPlaying] = useState(null);
  const nowPlayingRef = useRef(null);
  const currentVideoIdRef = useRef(null);
  const autoNextInFlightRef = useRef(false);

  useEffect(() => {
    nowPlayingRef.current = nowPlaying;
  }, [nowPlaying]);

  useEffect(() => {
    loadYouTubeAPI(() => setYtReady(true));
  }, []);

  const applySyncState = useCallback((state) => {
    if (!state?.url) return;
    const id = parseYouTubeId(state.url);
    if (!id) return;
    currentVideoIdRef.current = id;
    if (state?.meta) setNowPlaying(state.meta);
    if (!ytRef.current || !playerReadyRef.current) {
      pendingSyncRef.current = state;
      return;
    }
    pendingSyncRef.current = null;
    const startSec = Number(state.time) || 0;
    // cueVideoById loads without autoplay (avoids browser autoplay blocks); loadVideoById auto-plays
    ytRef.current.cueVideoById({ videoId: id, startSeconds: startSec });
    if (state.playing) ytRef.current.playVideo();
    else ytRef.current.pauseVideo();
    const rate =
      typeof state.playbackRate === "number" ? state.playbackRate : 1;
    try {
      ytRef.current.setPlaybackRate?.(rate);
    } catch (_) {}
    autoNextInFlightRef.current = false;
    setPlaybackRate(rate);
    setHasVideo(true);
  }, []);

  useEffect(() => {
    if (!ytReady || !divRef.current || ytRef.current) return;
    playerReadyRef.current = false;
    const ENDED = 0;
    const PLAYING = 1;
    // PAUSED=2, BUFFERING=3, CUED=5
    const PAUSED = 2;
    const BUFFERING = 3;
    const CUED = 5;

    ytRef.current = new window.YT.Player(divRef.current, {
      height: "100%",
      width: "100%",
      videoId: "",
      playerVars: {
        controls: 0,
        disablekb: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        enablejsapi: 1,
        autoplay: 0,
        fs: 0,
        iv_load_policy: 3,
      },
      events: {
        onReady() {
          playerReadyRef.current = true;
          const pending = pendingSyncRef.current;
          if (pending) applySyncState(pending);
        },
        onStateChange(e) {
          const prev = lastStateRef.current;
          lastStateRef.current = e.data;

          if (e.data === PLAYING) {
            setPlaying(true);
            setDuration(ytRef.current?.getDuration() || 0);
            if (prev === BUFFERING && hasVideoRef.current) {
              socketRef.current?.emit(
                "watch:get-room-time",
                null,
                ({ roomTime }) => {
                  const myTime = ytRef.current?.getCurrentTime?.() ?? 0;
                  const drift = (roomTime ?? 0) - myTime;
                  if (
                    drift > TOLERANCE_SEC &&
                    Date.now() - lastCatchUpAtRef.current > CATCH_UP_COOLDOWN_MS
                  ) {
                    lastCatchUpAtRef.current = Date.now();
                    suppressRef.current = true;
                    setTimeout(() => {
                      suppressRef.current = false;
                    }, SUPPRESS_MS);
                    ytRef.current?.seekTo?.(roomTime, true);
                  }
                },
              );
            }
            if (!suppressRef.current && prev !== BUFFERING && prev !== CUED) {
              const t = ytRef.current?.getCurrentTime?.() ?? 0;
              socketRef.current?.emit("watch:play", { time: t });
            }
          } else if (e.data === PAUSED || e.data === ENDED) {
            setPlaying(false);
            if (!suppressRef.current && e.data === PAUSED) {
              const t = ytRef.current?.getCurrentTime?.() ?? 0;
              socketRef.current?.emit("watch:pause", { time: t });
            }
            if (e.data === ENDED && !autoNextInFlightRef.current) {
              autoNextInFlightRef.current = true;
              const current = {
                videoId: currentVideoIdRef.current,
                title: nowPlayingRef.current?.title || "",
                channel: nowPlayingRef.current?.channel || "",
              };
              socketRef.current?.emit("watch:auto-next", { current }, (res) => {
                if (!res?.ok && !res?.skipped) {
                  autoNextInFlightRef.current = false;
                }
                if (res?.skipped) {
                  setTimeout(() => {
                    autoNextInFlightRef.current = false;
                  }, 4500);
                }
              });
            }
          }
        },
      },
    });

    return () => {
      try {
        ytRef.current?.destroy?.();
      } catch (_) {}
      ytRef.current = null;
      playerReadyRef.current = false;
      pendingSyncRef.current = null;
    };
  }, [ytReady, applySyncState]);

  // Poll time
  useEffect(() => {
    const id = setInterval(() => {
      if (ytRef.current?.getCurrentTime) {
        setCurrentTime(ytRef.current.getCurrentTime() || 0);
        setDuration(ytRef.current.getDuration() || 0);
      }
    }, 500);
    return () => clearInterval(id);
  }, []);

  // Heartbeat + periodic drift check (elastic sync)
  useEffect(() => {
    if (!socket || !hasVideo) return;
    const interval = setInterval(() => {
      if (!ytRef.current?.getCurrentTime || !hasVideoRef.current) return;
      const t = ytRef.current.getCurrentTime();
      const isPlaying = playingRef.current;
      socket.emit("watch:heartbeat", { time: t, playing: isPlaying });

      if (!isPlaying) return;
      if (Date.now() - lastCatchUpAtRef.current < CATCH_UP_COOLDOWN_MS) return;

      socket.emit("watch:get-room-time", null, ({ roomTime }) => {
        if (roomTime == null) return;
        const drift = roomTime - t;
        if (drift > TOLERANCE_SEC) {
          lastCatchUpAtRef.current = Date.now();
          suppressRef.current = true;
          setTimeout(() => {
            suppressRef.current = false;
          }, SUPPRESS_MS);
          try {
            ytRef.current?.seekTo?.(roomTime, true);
          } catch (err) {}
        }
      });
    }, HEARTBEAT_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [socket, hasVideo]);

  // Socket events
  useEffect(() => {
    if (!socket) return;
    socket.emit("watch:sync", null, applySyncState);

    const onLoad = ({ url, meta }) => {
      if (!url) return;
      applySyncState({
        url,
        meta: meta || null,
        time: 0,
        playing: false,
        playbackRate: 1,
      });
    };
    const onPlay = ({ time }) => {
      if (suppressRef.current) return;
      suppressRef.current = true;
      setTimeout(() => {
        suppressRef.current = false;
      }, SUPPRESS_MS);
      try {
        ytRef.current?.seekTo?.(time, true);
        ytRef.current?.playVideo?.();
      } catch (err) {}
    };
    const onPause = ({ time }) => {
      if (suppressRef.current) return;
      suppressRef.current = true;
      setTimeout(() => {
        suppressRef.current = false;
      }, SUPPRESS_MS);
      try {
        ytRef.current?.seekTo?.(time, true);
        ytRef.current?.pauseVideo?.();
      } catch (err) {}
    };
    const onSeek = ({ time }) => {
      if (suppressRef.current) return;
      suppressRef.current = true;
      setTimeout(() => {
        suppressRef.current = false;
      }, SUPPRESS_MS);
      try {
        ytRef.current?.seekTo?.(time, true);
      } catch (err) {}
    };
    const onSpeed = ({ rate }) => {
      if (typeof rate !== "number" || rate < 0.25 || rate > 2) return;
      setPlaybackRate(rate);
      try {
        ytRef.current?.setPlaybackRate?.(rate);
      } catch (_) {}
    };
    const onPeerDisconnected = ({ userName, remaining }) => {
      setDisconnectNotice({ userName: userName || "A partner", remaining });
      clearTimeout(disconnectNoticeTimerRef.current);
      disconnectNoticeTimerRef.current = setTimeout(
        () => setDisconnectNotice(null),
        5000,
      );
    };

    socket.on("watch:load", onLoad);
    socket.on("watch:play", onPlay);
    socket.on("watch:pause", onPause);
    socket.on("watch:seek", onSeek);
    socket.on("watch:speed", onSpeed);
    socket.on("watch:peer-disconnected", onPeerDisconnected);
    return () => {
      socket.off("watch:load", onLoad);
      socket.off("watch:play", onPlay);
      socket.off("watch:pause", onPause);
      socket.off("watch:seek", onSeek);
      socket.off("watch:speed", onSpeed);
      socket.off("watch:peer-disconnected", onPeerDisconnected);
    };
  }, [socket, applySyncState]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("together:watch-media-state", {
        detail: { playing: Boolean(hasVideo && playing) },
      }),
    );

    return () => {
      window.dispatchEvent(
        new CustomEvent("together:watch-media-state", {
          detail: { playing: false },
        }),
      );
    };
  }, [hasVideo, playing]);

  useEffect(() => () => clearTimeout(disconnectNoticeTimerRef.current), []);

  useEffect(() => {
    function onFullscreenChange() {
      const inFullscreen =
        document.fullscreenElement &&
        document.fullscreenElement === playerContainerRef.current;
      setIsPlayerFullscreen(Boolean(inFullscreen));

      if (inFullscreen) {
        setShowFullscreenTimeline(true);
        clearTimeout(fullscreenTimelineTimerRef.current);
        fullscreenTimelineTimerRef.current = setTimeout(() => {
          setShowFullscreenTimeline(false);
        }, 2200);
      } else {
        setShowFullscreenTimeline(false);
        clearTimeout(fullscreenTimelineTimerRef.current);
      }
    }

    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      clearTimeout(fullscreenTimelineTimerRef.current);
    };
  }, []);

  function revealFullscreenTimeline() {
    if (!isPlayerFullscreen) return;
    setShowFullscreenTimeline(true);
    clearTimeout(fullscreenTimelineTimerRef.current);
    fullscreenTimelineTimerRef.current = setTimeout(() => {
      setShowFullscreenTimeline(false);
    }, 2200);
  }

  function handlePlayerMouseMove(event) {
    if (!isPlayerFullscreen) return;
    if (!event) return;
    revealFullscreenTimeline();
  }

  function suppress(ms = SUPPRESS_MS) {
    suppressRef.current = true;
    setTimeout(() => {
      suppressRef.current = false;
    }, ms);
  }

  function loadVideoById(id, meta) {
    const url = `https://www.youtube.com/watch?v=${id}`;
    const normalizedMeta = meta
      ? {
          videoId: id,
          title: meta.title || "",
          channel: meta.channel || "",
          thumbnail: meta.thumbnail || "",
          duration: meta.duration || "",
        }
      : null;
    socket?.emit("watch:load", { url, meta: normalizedMeta });
    const state = {
      url,
      meta: normalizedMeta,
      time: 0,
      playing: false,
      playbackRate,
    };
    currentVideoIdRef.current = id;
    autoNextInFlightRef.current = false;
    if (!ytRef.current || !playerReadyRef.current) {
      pendingSyncRef.current = state;
      setHasVideo(true);
      if (normalizedMeta) setNowPlaying(normalizedMeta);
      return;
    }
    pendingSyncRef.current = null;
    ytRef.current.cueVideoById({ videoId: id, startSeconds: 0 });
    ytRef.current.pauseVideo();
    try {
      ytRef.current.setPlaybackRate?.(playbackRate);
    } catch (_) {}
    setHasVideo(true);
    if (normalizedMeta) setNowPlaying(normalizedMeta);
  }

  async function handleSearchOrLoad() {
    const query = searchQuery.trim();
    if (!query) return;
    const id = parseYouTubeId(query);
    const looksLikeYouTubeLink = /(?:youtube\.com|youtu\.be)/i.test(query);

    setSearchError(null);

    if (id) {
      loadVideoById(id, null);
      setSearchResults([]);
      setSearchQuery("");
      return;
    }

    if (looksLikeYouTubeLink) {
      setSearchResults([]);
      setSearchError(
        "Invalid YouTube link. Paste a full watch URL or video ID.",
      );
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(
        `${API}/api/music/search?q=${encodeURIComponent(query)}`,
      );
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      setSearchResults(data);
    } catch (e) {
      setSearchError(e.message);
    } finally {
      setSearching(false);
    }
  }

  function handlePickResult(r) {
    loadVideoById(r.videoId, {
      title: r.title,
      thumbnail: r.thumbnail,
      channel: r.channel,
    });
    setSearchResults([]);
    setSearchQuery("");
  }

  function handlePlayPause() {
    if (!ytRef.current || !hasVideo) return;
    const time = ytRef.current.getCurrentTime?.() ?? 0;
    suppress();
    if (playing) {
      ytRef.current.pauseVideo();
      socket?.emit("watch:pause", { time });
    } else {
      ytRef.current.playVideo();
      socket?.emit("watch:play", { time });
    }
  }

  function handleSeekBar(e) {
    const time = parseFloat(e.target.value);
    suppress();
    ytRef.current?.seekTo?.(time, true);
    setCurrentTime(time);
    socket?.emit("watch:seek", { time });
  }

  function handleRelativeSeek(deltaSec) {
    if (!ytRef.current || !hasVideo) return;
    const now = ytRef.current.getCurrentTime?.() ?? 0;
    const totalFromPlayer = ytRef.current.getDuration?.();
    const total = totalFromPlayer ?? duration ?? 0;
    const targetTime = now + deltaSec;
    const cappedTarget = total > 0 ? Math.min(total, targetTime) : targetTime;
    const next = Math.max(0, cappedTarget);
    suppress();
    ytRef.current?.seekTo?.(next, true);
    setCurrentTime(next);
    socket?.emit("watch:seek", { time: next });
  }

  useEffect(() => {
    function onKeyDown(e) {
      const target = e.target;
      const tag = target?.tagName?.toLowerCase?.();
      const isTypingContext =
        tag === "input" || tag === "textarea" || target?.isContentEditable;

      if (isTypingContext || !hasVideo) return;

      if (e.code === "Space") {
        e.preventDefault();
        handlePlayPause();
        return;
      }

      if (e.code === "ArrowRight") {
        e.preventDefault();
        handleRelativeSeek(10);
        return;
      }

      if (e.code === "ArrowLeft") {
        e.preventDefault();
        handleRelativeSeek(-10);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasVideo, playing, duration]);

  function handleQualityChange(quality) {
    setShowQualityMenu(false);
    if (!ytRef.current) return;
    setCurrentQuality(quality);
    try {
      if (quality === "auto") {
        ytRef.current.setPlaybackQuality?.("default");
      } else {
        ytRef.current.setPlaybackQuality?.(quality);
      }
    } catch (_) {}
  }

  // Poll current quality + available levels from YouTube player
  useEffect(() => {
    if (!hasVideo) return;
    const id = setInterval(() => {
      if (!ytRef.current?.getPlaybackQuality) return;
      try {
        const q = ytRef.current.getPlaybackQuality();
        if (q && currentQuality === "auto") {
          // don't override user's explicit choice, just track for display
        }
        const avail = ytRef.current.getAvailableQualityLevels?.() || [];
        if (avail.length > 0) setAvailableQualities(avail);
      } catch (_) {}
    }, 2000);
    return () => clearInterval(id);
  }, [hasVideo, currentQuality]);

  function handleSpeedChange(rate) {
    setShowSpeedMenu(false);
    setPlaybackRate(rate);
    try {
      ytRef.current?.setPlaybackRate?.(Number(rate));
    } catch (_) {}
    socket?.emit("watch:speed", { rate: Number(rate) });
  }

  function handleFullscreen(e) {
    e?.stopPropagation?.();
    const el = playerContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.();
    }
  }

  function disablePhaser() {
    const s = window.__phaserGame?.scene?.getScene?.("RoomScene");
    if (s?.input?.keyboard) s.input.keyboard.enabled = false;
  }
  function enablePhaser() {
    const s = window.__phaserGame?.scene?.getScene?.("RoomScene");
    if (s?.input?.keyboard) s.input.keyboard.enabled = true;
  }

  useEffect(() => {
    return () => {
      enablePhaser();
    };
  }, []);

  return (
    <div
      style={{
        display: "grid",
        gap: 8,
        background: "#ffffff",
        border: "3px solid #000",
        padding: 8,
        boxShadow: "4px 4px 0 rgba(0,0,0,0.85)",
      }}>
      {/* Player — proper 16:9 */}
      <div
        ref={playerContainerRef}
        onMouseMove={handlePlayerMouseMove}
        onMouseLeave={() => {
          if (!isPlayerFullscreen) return;
          clearTimeout(fullscreenTimelineTimerRef.current);
          fullscreenTimelineTimerRef.current = setTimeout(() => {
            setShowFullscreenTimeline(false);
          }, 600);
        }}
        style={{
          background: "#000",
          position: "relative",
          width: "min(100%, 620px)",
          aspectRatio: "16/9",
          margin: "0 auto",
          border: "3px solid #000",
          boxShadow: "2px 2px 0 rgba(0,0,0,0.9)",
          overflow: "hidden",
        }}>
        <div
          ref={divRef}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            minWidth: isNarrowViewport ? 0 : 320,
            minHeight: isNarrowViewport ? 0 : 180,
            zIndex: hasVideo ? 1 : 0,
            pointerEvents: hasVideo ? "auto" : "none",
          }}
        />
        {!hasVideo && (
          <div
            className="relative"
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 2,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              pointerEvents: "none",
              background: "#000",
            }}>
            <span style={{ fontSize: 14, color: "#6b7280", fontWeight: 500 }}>
              Search or paste a link to start watching
            </span>
          </div>
        )}
        {hasVideo && nowPlaying && (
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              background:
                "linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 100%)",
              padding: "24px 14px 10px",
              pointerEvents: "none",
            }}>
            <div
              style={{
                color: "#f1f1f1",
                fontSize: 13,
                fontWeight: 600,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}>
              {nowPlaying.title}
            </div>
            <div style={{ color: "#aaa", fontSize: 11, marginTop: 2 }}>
              {nowPlaying.channel}
            </div>
          </div>
        )}

        {isPlayerFullscreen && hasVideo && (
          <div
            onMouseMove={revealFullscreenTimeline}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              padding: "12px 16px 14px",
              background:
                "linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0) 100%)",
              opacity: showFullscreenTimeline ? 1 : 0,
              pointerEvents: showFullscreenTimeline ? "auto" : "none",
              transition: "opacity 0.2s ease",
              zIndex: 3,
            }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  color: "#e5e7eb",
                  fontSize: 11,
                  minWidth: 38,
                  fontVariantNumeric: "tabular-nums",
                }}>
                {fmtSec(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.5}
                value={currentTime}
                onChange={handleSeekBar}
                style={{
                  flex: 1,
                  accentColor: "#ef4444",
                  height: 4,
                  cursor: "pointer",
                }}
              />
              <span
                style={{
                  color: "#e5e7eb",
                  fontSize: 11,
                  minWidth: 38,
                  textAlign: "right",
                  fontVariantNumeric: "tabular-nums",
                }}>
                {fmtSec(duration)}
              </span>
            </div>
          </div>
        )}
      </div>

      {disconnectNotice && (
        <div
          style={{
            background: "#fee2e2",
            border: "3px solid #ef4444",
            color: "#991b1b",
            padding: "10px 12px",
            fontSize: 12,
            fontWeight: 600,
          }}>
          {disconnectNotice.userName} left. {disconnectNotice.remaining}{" "}
          {disconnectNotice.remaining === 1 ? "person" : "people"} watching.
        </div>
      )}

      {/* Seek bar + controls row */}
      <div
        style={{
          display: "grid",
          gap: 6,
          border: "2px solid #000",
          padding: 8,
          background: "#f8fafc",
        }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              color: "#334155",
              fontSize: 10,
              minWidth: 34,
              fontVariantNumeric: "tabular-nums",
            }}>
            {fmtSec(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.5}
            value={currentTime}
            onChange={handleSeekBar}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            disabled={!hasVideo}
            style={{
              flex: 1,
              accentColor: "#3b82f6",
              cursor: hasVideo ? "pointer" : "default",
              height: 4,
            }}
          />
          <span
            style={{
              color: "#334155",
              fontSize: 10,
              minWidth: 34,
              textAlign: "right",
              fontVariantNumeric: "tabular-nums",
            }}>
            {fmtSec(duration)}
          </span>
        </div>
        {/* Play / Pause + Fullscreen + Speed */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: 8,
            paddingBottom: 2,
            flexWrap: "wrap",
          }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handlePlayPause();
            }}
            disabled={!hasVideo}
            style={{
              background: hasVideo ? "#3b82f6" : "#93c5fd",
              border: "3px solid #000",
              width: 46,
              height: 46,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: hasVideo ? "pointer" : "not-allowed",
              fontSize: 17,
              color: "#fff",
              boxShadow: hasVideo ? "2px 2px 0 rgba(0,0,0,0.85)" : "none",
              transition: "all 0.15s",
            }}>
            {playing ? <Pause size={17} fill="currentColor" strokeWidth={0} /> : <Play size={17} fill="currentColor" strokeWidth={0} />}
          </button>
          <button
            onClick={handleFullscreen}
            disabled={!hasVideo}
            title="Fullscreen"
            style={{
              background: hasVideo ? "#ffffff" : "#e2e8f0",
              border: "3px solid #000",
              width: 38,
              height: 38,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: hasVideo ? "pointer" : "not-allowed",
              fontSize: 14,
              color: hasVideo ? "#111827" : "#64748b",
              transition: "all 0.15s",
            }}>
            <Maximize size={14} />
          </button>
          <div style={{ position: "relative" }}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (hasVideo) setShowSpeedMenu((v) => !v);
              }}
              disabled={!hasVideo}
              title="Playback speed"
              style={{
                background: hasVideo ? "#ffffff" : "#e2e8f0",
                border: "3px solid #000",
                minWidth: 46,
                height: 38,
                padding: "0 10px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: hasVideo ? "pointer" : "not-allowed",
                fontSize: 11,
                fontWeight: 600,
                color: hasVideo ? "#111827" : "#64748b",
                transition: "all 0.15s",
              }}>
              {playbackRate}x
            </button>
            {showSpeedMenu && hasVideo && (
              <>
                <div
                  style={{ position: "fixed", inset: 0, zIndex: 1 }}
                  onClick={() => setShowSpeedMenu(false)}
                  aria-hidden
                />
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    bottom: "100%",
                    marginBottom: 6,
                    zIndex: 2,
                    background: "#fff",
                    border: "3px solid #000",
                    padding: 6,
                    boxShadow: "3px 3px 0 rgba(0,0,0,0.9)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                  }}>
                  {PLAYBACK_SPEEDS.map((r) => (
                    <button
                      key={r}
                      onClick={() => handleSpeedChange(r)}
                      style={{
                        background:
                          playbackRate === r ? "#dbeafe" : "transparent",
                        border: "2px solid #000",
                        padding: "8px 14px",
                        cursor: "pointer",
                        fontSize: 13,
                        color: "#0f172a",
                        textAlign: "left",
                        whiteSpace: "nowrap",
                      }}>
                      {r}x
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div style={{ position: "relative" }}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (hasVideo) setShowQualityMenu((v) => !v);
              }}
              disabled={!hasVideo}
              title="Video quality"
              style={{
                background: hasVideo ? "#ffffff" : "#e2e8f0",
                border: "3px solid #000",
                minWidth: 40,
                height: 38,
                padding: "0 8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                cursor: hasVideo ? "pointer" : "not-allowed",
                fontSize: 11,
                fontWeight: 600,
                color: hasVideo ? "#111827" : "#64748b",
                transition: "all 0.15s",
              }}>
              <span style={{ fontSize: 12 }}>⚙</span>
              <span style={{ fontSize: 10, color: "#a78bfa" }}>
                {currentQuality === "auto"
                  ? "Auto"
                  : QUALITY_OPTIONS.find((q) => q.value === currentQuality)
                      ?.label || currentQuality}
              </span>
            </button>
            {showQualityMenu && hasVideo && (
              <>
                <div
                  style={{ position: "fixed", inset: 0, zIndex: 1 }}
                  onClick={() => setShowQualityMenu(false)}
                  aria-hidden
                />
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    bottom: "100%",
                    marginBottom: 6,
                    zIndex: 2,
                    background: "#fff",
                    border: "3px solid #000",
                    padding: 6,
                    boxShadow: "3px 3px 0 rgba(0,0,0,0.9)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                    minWidth: 140,
                  }}>
                  <div
                    style={{
                      padding: "4px 14px 6px",
                      color: "#334155",
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: 1,
                      textTransform: "uppercase",
                    }}>
                    Quality
                  </div>
                  {QUALITY_OPTIONS.filter(
                    (q) =>
                      q.value === "auto" ||
                      availableQualities.length === 0 ||
                      availableQualities.includes(q.value),
                  ).map((q) => {
                    const isActive = currentQuality === q.value;
                    return (
                      <button
                        key={q.value}
                        onClick={() => handleQualityChange(q.value)}
                        style={{
                          background: isActive ? "#dbeafe" : "transparent",
                          border: isActive
                            ? "2px solid #1d4ed8"
                            : "2px solid transparent",
                          padding: "8px 14px",
                          cursor: "pointer",
                          fontSize: 13,
                          color: isActive ? "#1d4ed8" : "#0f172a",
                          textAlign: "left",
                          whiteSpace: "nowrap",
                          fontWeight: isActive ? 600 : 400,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}>
                        <span>{q.label}</span>
                        {isActive && (
                          <span style={{ fontSize: 10, color: "#1d4ed8" }}>
                            ●
                          </span>
                        )}
                      </button>
                    );
                  })}
                  <div
                    style={{
                      padding: "6px 14px 4px",
                      color: "#64748b",
                      fontSize: 10,
                      lineHeight: 1.3,
                    }}>
                    Lower quality = less buffering on slow networks
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── YouTube Search bar ── */}
      <div
        style={{ display: "flex", gap: 8, order: -1, pointerEvents: "auto" }}>
        <div style={{ flex: 1, position: "relative", pointerEvents: "auto" }}>
          <span
            style={{
              position: "absolute",
              left: 12,
              top: "50%",
              transform: "translateY(-50%)",
              color: "#475569",
              pointerEvents: "none",
            }}>
            <Search size={14} />
          </span>
          <input
            type="text"
            placeholder="Search for video or paste YouTube link..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") handleSearchOrLoad();
            }}
            onFocus={(e) => {
              disablePhaser();
              e.target.parentNode.style.borderColor = "#065fd4";
            }}
            onBlur={(e) => {
              enablePhaser();
              e.target.parentNode.style.borderColor = "#000";
            }}
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: "#fff",
              border: `3px solid ${searchError ? "#ef4444" : "#000"}`,
              padding: "8px 12px 8px 34px",
              color: "#111827",
              fontSize: 12,
              outline: "none",
              transition: "border-color 0.15s",
            }}
          />
        </div>
        <button
          onClick={handleSearchOrLoad}
          disabled={searching}
          style={{
            background: "#3b82f6",
            border: "3px solid #000",
            padding: "8px 12px",
            color: "#fff",
            fontSize: 12,
            cursor: searching ? "not-allowed" : "pointer",
            opacity: searching ? 0.6 : 1,
            boxShadow: "2px 2px 0 rgba(0,0,0,0.85)",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}>
          {searching ? (
            <>
              <Loader2
                size={14}
                className="animate-spin"
              />
              Searching
            </>
          ) : (
            <>
              <Search size={14} />
              Go
            </>
          )}
        </button>
      </div>
      {searching && (
        <div
          style={{
            color: "#1e3a8a",
            fontSize: 11,
            fontWeight: 600,
            order: -1,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}>
          <Loader2
            size={12}
            className="animate-spin"
          />
          Searching videos...
        </div>
      )}
      {searchError && (
        <div
          style={{ color: "#f87171", fontSize: 11, marginTop: -6, order: -1 }}>
          {searchError}
        </div>
      )}

      {/* Search results — YouTube style */}
      {searchResults.length > 0 && (
        <div
          style={{
            display: "grid",
            gap: 12,
            maxHeight: 320,
            overflowY: "auto",
            paddingRight: 2,
            order: -1,
          }}>
          {searchResults.map((r) => (
            <button
              key={r.videoId}
              onClick={() => handlePickResult(r)}
              style={{
                display: "flex",
                gap: 10,
                background: "#fff",
                border: "2px solid #000",
                padding: "6px 8px",
                cursor: "pointer",
                textAlign: "left",
                width: "100%",
                transition: "transform 0.1s, box-shadow 0.1s",
                alignItems: "flex-start",
                boxShadow: "2px 2px 0 rgba(0,0,0,0.6)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translate(-1px, -1px)";
                e.currentTarget.style.boxShadow = "3px 3px 0 rgba(0,0,0,0.75)";
                e.currentTarget.querySelector(
                  ".wt-play-overlay",
                ).style.opacity = "1";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "translate(0, 0)";
                e.currentTarget.style.boxShadow = "2px 2px 0 rgba(0,0,0,0.6)";
                e.currentTarget.querySelector(
                  ".wt-play-overlay",
                ).style.opacity = "0";
              }}>
              {/* Thumbnail 16:9 */}
              <div
                style={{
                  position: "relative",
                  flexShrink: 0,
                  width: 140,
                  borderRadius: 6,
                  overflow: "hidden",
                }}>
                <img
                  src={r.thumbnail}
                  alt=""
                  style={{
                    width: 140,
                    height: 79,
                    objectFit: "cover",
                    display: "block",
                  }}
                />
                <div
                  className="wt-play-overlay"
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "rgba(0,0,0,0.5)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: 0,
                    transition: "opacity 0.15s",
                  }}>
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      background: "rgba(255,0,0,0.9)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 13,
                      color: "#fff",
                      paddingLeft: 2,
                    }}>
                    <Play size={13} fill="currentColor" strokeWidth={0} />
                  </div>
                </div>
                {r.duration && (
                  <span
                    style={{
                      position: "absolute",
                      bottom: 3,
                      right: 3,
                      background: "rgba(0,0,0,0.85)",
                      color: "#fff",
                      fontSize: 9,
                      fontWeight: 700,
                      padding: "2px 4px",
                      borderRadius: 3,
                    }}>
                    {r.duration}
                  </span>
                )}
              </div>
              {/* Info */}
              <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                <div
                  style={{
                    color: "#0f172a",
                    fontSize: 12,
                    fontWeight: 600,
                    lineHeight: "1.4",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}>
                  {r.title}
                </div>
                <div
                  style={{
                    color: "#475569",
                    fontSize: 10,
                    marginTop: 4,
                    display: "flex",
                    alignItems: "center",
                    gap: 3,
                  }}>
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #ff0000, #cc0000)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 7,
                      color: "#fff",
                      flexShrink: 0,
                    }}>
                    <Play size={7} fill="currentColor" strokeWidth={0} />
                  </span>
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}>
                    {r.channel}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Search empty state */}
      {!searching &&
        searchResults.length === 0 &&
        !searchQuery &&
        !hasVideo && (
          <div
            style={{
              textAlign: "center",
              padding: "16px 0",
              color: "#4b5563",
              order: -1,
            }}>
            <div style={{ fontSize: 12 }}>
              Search for any YouTube video to watch together in sync
            </div>
          </div>
        )}
    </div>
  );
}
import {
  CONTROL_ACTIONS,
  WATCH_TOGETHER_EVENTS,
  emitControl,
  emitReady,
  joinWatchTogetherRoom,
  leaveWatchTogetherRoom,
} from "../api/watchTogether";

const SCREEN_SHARE_VIDEO_CONSTRAINTS = {
  displaySurface: "browser",
  frameRate: { ideal: 30, max: 60 },
  width: { ideal: 1920, max: 3840 },
  height: { ideal: 1080, max: 2160 },
};

const overlayStyle = {
  position: "fixed",
  top: 48,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 50,
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "center",
  padding: "0 12px 12px",
  boxSizing: "border-box",
  background:
    "linear-gradient(180deg, rgba(76,168,255,0.28) 0%, rgba(0,0,0,0.78) 100%)",
  backdropFilter: "blur(6px)",
  overflow: "auto",
};

const panelStyle = {
  background: "#ffffff",
  borderRadius: 0,
  padding: 0,
  width: "100%",
  maxWidth: 1100,
  height: "calc(100vh - 48px - 24px)",
  maxHeight: "calc(100vh - 48px - 24px)",
  overflow: "hidden",
  border: "4px solid #000000",
  boxShadow: "8px 8px 0 rgba(0,0,0,0.95)",
  display: "flex",
  flexDirection: "column",
  flexShrink: 0,
};

function getWatchCache(socket) {
  if (!socket) return {};
  if (!socket._watchTogetherCache) {
    socket._watchTogetherCache = {};
  }
  return socket._watchTogetherCache;
}

function formatAction(action) {
  if (!action?.type) return null;
  if (action.type === CONTROL_ACTIONS.SEEK) {
    return `Seek to ${Math.round(action.time || 0)}s`;
  }
  if (action.type === CONTROL_ACTIONS.PLAY) return "Play";
  if (action.type === CONTROL_ACTIONS.PAUSE) return "Pause";
  return action.type;
}

function forwardControlToPage(action) {
  if (typeof window === "undefined" || !action) return;
  window.dispatchEvent(
    new CustomEvent("together:watch-together-control", { detail: action }),
  );
  window.postMessage(
    {
      source: "together-watch-together",
      type: "watch-together:control",
      action,
    },
    "*",
  );
}

function getNetMirrorWindowFeatures() {
  if (typeof window === "undefined") {
    return "popup=yes,width=1280,height=820";
  }

  const width = Math.min(1280, Math.max(960, window.screen.availWidth - 120));
  const height = Math.min(820, Math.max(720, window.screen.availHeight - 120));
  const left = Math.max(40, Math.round((window.screen.availWidth - width) / 2));
  const top = Math.max(
    40,
    Math.round((window.screen.availHeight - height) / 2),
  );

  return [
    "popup=yes",
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
    "resizable=yes",
    "scrollbars=yes",
  ].join(",");
}

export default function WatchMode({
  socket,
  roomId,
  onClose,
  isFullscreen = false,
}) {
  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1200,
  );
  const isMobileViewport = viewportWidth <= 768;
  const isNarrowMobile = viewportWidth <= 360;
  const isCompactMobile = viewportWidth <= 480;
  const topOffset = isFullscreen ? 0 : 48;
  const panelBottomOffset = 0;
  const resolvedOverlayStyle = {
    ...overlayStyle,
    top: topOffset,
    bottom: 0,
    zIndex: 50,
    padding: isCompactMobile ? "0 6px 8px" : overlayStyle.padding,
  };
  const resolvedPanelStyle = {
    ...panelStyle,
    border: isCompactMobile ? "3px solid #000000" : panelStyle.border,
    boxShadow: isCompactMobile
      ? "4px 4px 0 rgba(0,0,0,0.95)"
      : panelStyle.boxShadow,
    height: `calc(100vh - ${topOffset}px - ${panelBottomOffset}px - 12px)`,
    maxHeight: `calc(100vh - ${topOffset}px - ${panelBottomOffset}px - 12px)`,
  };

  const watchRoomId = `netmirror:${roomId}`;
  const mountedRef = useRef(false);
  const sessionStartedAt = useRef(Date.now());
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingIceCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const hasJoinedRef = useRef(false);

  const [hasJoined, setHasJoined] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [isController, setIsController] = useState(false);
  const [hostId, setHostId] = useState(null);
  const [controllerId, setControllerId] = useState(null);
  const [users, setUsers] = useState([]);
  const [localReady, setLocalReady] = useState(false);
  const [allReady, setAllReady] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [seekSeconds, setSeekSeconds] = useState("");
  const [lastActionLabel, setLastActionLabel] = useState(null);
  const [statusMessage, setStatusMessage] = useState(
    "Join the room and open NetMirror in a separate window to start watching together.",
  );
  const [watchSource, setWatchSource] = useState("youtube");
  const [netMirrorOpened, setNetMirrorOpened] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [mobileNetMirrorToast, setMobileNetMirrorToast] = useState(false);
  const [mobileNetMirrorToastMessage, setMobileNetMirrorToastMessage] = useState(
    "Use desktop to access NetMirror.",
  );
  const currentWatchProvider =
    WATCH_PROVIDER_CONFIG[watchSource] || WATCH_PROVIDER_CONFIG.netmirror;

  const mobileNetMirrorToastTimerRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    warnIfMissingTurn("watch-together");
  }, []);

  useEffect(() => {
    hasJoinedRef.current = hasJoined;
  }, [hasJoined]);

  useEffect(() => {
    return () => {
      if (mobileNetMirrorToastTimerRef.current) {
        clearTimeout(mobileNetMirrorToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!socket) return;
    socket.emit("watch:sync-tab", null, ({ tab, provider }) => {
      const nextTab = provider || tab;
      if (
        nextTab === "youtube" ||
        nextTab === "netmirror" ||
        nextTab === "hotstar" ||
        nextTab === "prime" ||
        nextTab === "netflix"
      ) {
        setWatchSource(nextTab);
      }
    });
    const onTabChange = ({ tab, provider }) => {
      const nextTab = provider || tab;
      if (
        nextTab === "youtube" ||
        nextTab === "netmirror" ||
        nextTab === "hotstar" ||
        nextTab === "prime" ||
        nextTab === "netflix"
      ) {
        setWatchSource(nextTab);
      }
    };
    const onVideoLoad = () => setWatchSource("youtube");
    const onWatchBlock = ({ message }) => {
      setWatchSource("youtube");
      showMobileNetMirrorToast(
        message || "Your partner is on phone - can't watch together.",
      );
    };
    const onWatchBlockedMobile = ({ message }) => {
      showMobileNetMirrorToast(message || "This feature works on desktop only.");
    };
    socket.on("watch:tab-change", onTabChange);
    socket.on("watch:load", onVideoLoad);
    socket.on("watch:block", onWatchBlock);
    socket.on("watch:blockedMobile", onWatchBlockedMobile);
    socket.on("netmirror:block", onWatchBlock);
    socket.on("netmirror:blockedMobile", onWatchBlockedMobile);
    return () => {
      socket.off("watch:tab-change", onTabChange);
      socket.off("watch:load", onVideoLoad);
      socket.off("watch:block", onWatchBlock);
      socket.off("watch:blockedMobile", onWatchBlockedMobile);
      socket.off("netmirror:block", onWatchBlock);
      socket.off("netmirror:blockedMobile", onWatchBlockedMobile);
    };
  }, [socket]);

  const updateCachedRoomState = useCallback(
    (patch) => {
      if (!socket) return;
      const cache = getWatchCache(socket);
      cache[watchRoomId] = {
        ...(cache[watchRoomId] || {}),
        ...patch,
        joined: true,
        socketId: socket.id,
      };
    },
    [socket, watchRoomId],
  );

  const syncRoleState = useCallback(
    (nextHostId, nextControllerId, nextUsers) => {
      setHostId(nextHostId || null);
      setControllerId(nextControllerId || null);
      setUsers(Array.isArray(nextUsers) ? nextUsers : []);
      setIsHost(Boolean(socket?.id && nextHostId === socket.id));
      setIsController(Boolean(socket?.id && nextControllerId === socket.id));
      updateCachedRoomState({
        hostId: nextHostId || null,
        controllerId: nextControllerId || null,
        users: Array.isArray(nextUsers) ? nextUsers : [],
      });
    },
    [socket, updateCachedRoomState],
  );

  const destroyPeerConnection = useCallback((stopLocalStream = false) => {
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;
    pendingIceCandidatesRef.current = [];

    if (stopLocalStream) {
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      setSharing(false);
    }

    setRemoteStream(null);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const flushPendingIceCandidates = useCallback(async () => {
    const pc = peerConnectionRef.current;
    if (!pc || !pc.remoteDescription) return;

    const pending = pendingIceCandidatesRef.current.splice(0);
    for (const candidate of pending) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {}
    }
  }, []);

  const createPeerConnection = useCallback(
    (receiveOnly = false) => {
      peerConnectionRef.current?.close();

      const pc = new RTCPeerConnection(createRtcConfiguration());
      if (receiveOnly) {
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });
      }
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket?.emit(WATCH_TOGETHER_EVENTS.ICE_CANDIDATE, {
            roomId: watchRoomId,
            data: event.candidate,
          });
        }
      };
      pc.ontrack = (event) => {
        const [stream] = event.streams || [];
        if (stream) {
          setRemoteStream(stream);
          setStatusMessage("Receiving your partner's NetMirror stream.");
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          setStatusMessage("Watch together stream connected.");
        } else if (
          pc.connectionState === "failed" ||
          pc.connectionState === "disconnected"
        ) {
          setStatusMessage(
            "Stream disconnected. Ask the sharer to start again.",
          );
        }
      };

      peerConnectionRef.current = pc;
      return pc;
    },
    [socket, watchRoomId],
  );

  const offerCurrentShare = useCallback(async () => {
    if (!socket || !localStreamRef.current) return;

    const pc = createPeerConnection(false);
    localStreamRef.current.getTracks().forEach((track) => {
      const sender = pc.addTrack(track, localStreamRef.current);
      if (
        track.kind !== "video" ||
        !sender?.getParameters ||
        !sender?.setParameters
      ) {
        return;
      }

      const senderParams = sender.getParameters() || {};
      senderParams.encodings = senderParams.encodings?.length
        ? senderParams.encodings
        : [{}];
      senderParams.encodings[0].maxBitrate = 6_000_000;
      senderParams.encodings[0].maxFramerate = 60;
      senderParams.degradationPreference = "maintain-resolution";
      sender.setParameters(senderParams).catch(() => {});
    });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit(WATCH_TOGETHER_EVENTS.OFFER, {
      roomId: watchRoomId,
      data: pc.localDescription,
    });
  }, [createPeerConnection, socket, watchRoomId]);

  const hydrateFromCache = useCallback(() => {
    const cached = getWatchCache(socket)[watchRoomId];
    if (!cached || cached.socketId !== socket?.id) return false;

    setHasJoined(Boolean(cached.joined));
    setJoinError(null);
    setHostId(cached.hostId || null);
    setControllerId(cached.controllerId || null);
    setUsers(cached.users || []);
    setIsHost(Boolean(socket?.id && cached.hostId === socket.id));
    setIsController(Boolean(socket?.id && cached.controllerId === socket.id));
    return Boolean(cached.joined);
  }, [socket, watchRoomId]);

  const joinRoom = useCallback(async () => {
    if (!socket || !roomId) return;

    if (hydrateFromCache()) {
      return;
    }

    try {
      const response = await joinWatchTogetherRoom(socket, watchRoomId);
      if (!mountedRef.current) return;

      setHasJoined(true);
      setJoinError(null);
      setLocalReady(false);
      setAllReady(false);
      setStatusMessage(
        response.isHost
          ? "You are the host. Share your NetMirror browser tab with audio to begin."
          : "Joined the NetMirror room. Wait for your partner to share the tab.",
      );

      setUsers(response.users || []);
      setHostId(response.isHost ? socket.id : null);
      setControllerId(response.controller || null);
      setIsHost(Boolean(response.isHost));
      setIsController(Boolean(response.isController));
      updateCachedRoomState({
        hostId: response.isHost ? socket.id : null,
        controllerId: response.controller || null,
        users: response.users || [],
      });
    } catch (error) {
      if (!mountedRef.current) return;
      setJoinError(error.message || "Failed to join NetMirror watch room.");
    }
  }, [
    hydrateFromCache,
    roomId,
    socket,
    syncRoleState,
    updateCachedRoomState,
    watchRoomId,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!socket || !roomId) return;

    if (socket.connected) {
      joinRoom();
    }

    const handleConnect = () => {
      joinRoom();
    };

    socket.on("connect", handleConnect);
    return () => {
      socket.off("connect", handleConnect);
    };
  }, [joinRoom, roomId, socket]);

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [sharing]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play?.().catch(() => {});
    }
  }, [remoteStream]);

  useEffect(() => {
    if (!socket || !hasJoined) return;

    const onRoomJoined = (data) => {
      if (data.roomId !== watchRoomId) return;
      syncRoleState(data.host, data.controller, data.users || []);
      setHasJoined(true);
      setJoinError(null);
      if (
        localStreamRef.current &&
        socket.id &&
        data.host === socket.id &&
        (data.users || []).length > 1
      ) {
        offerCurrentShare().catch((error) => {});
      }
    };

    const onUserJoined = (data) => {
      setUsers((prev) => {
        const next = prev.includes(data.userId) ? prev : [...prev, data.userId];
        updateCachedRoomState({
          users: next,
          controllerId: data.controller || controllerId,
          hostId: hostId || null,
        });
        return next;
      });
      if (data.controller) {
        setControllerId(data.controller);
        setIsController(Boolean(socket.id && data.controller === socket.id));
      }
      setAllReady(false);
      setLocalReady(false);
      setStatusMessage(
        "Both users are here. Mark ready, then share the NetMirror tab.",
      );
      if (localStreamRef.current && isHost) {
        offerCurrentShare().catch((error) => {});
      }
    };

    const onUserLeft = (data) => {
      if (data.roomId !== watchRoomId) return;
      setUsers((prev) => {
        const nextUsers = prev.filter((userId) => userId !== data.userId);
        syncRoleState(
          data.host || hostId,
          data.controller || controllerId,
          nextUsers,
        );
        return nextUsers;
      });
      setAllReady(false);
      setLocalReady(false);
      setStatusMessage("Your partner left the NetMirror watch room.");
    };

    const onAllReady = (data) => {
      if (data.roomId !== watchRoomId) return;
      setAllReady(true);
      setLocalReady(false);
      setStatusMessage("Both users are ready. Start playback on NetMirror.");
    };

    const onControl = ({ roomId: eventRoomId, action }) => {
      if (eventRoomId !== watchRoomId) return;
      setLastActionLabel(formatAction(action));
      forwardControlToPage(action);
    };

    const onControlUpdated = (data) => {
      if (data.roomId !== watchRoomId) return;
      setControllerId(data.controller);
      setIsController(Boolean(socket.id && data.controller === socket.id));
      updateCachedRoomState({ controllerId: data.controller });
      setStatusMessage(
        data.controller === socket.id
          ? "You now control playback."
          : "Playback control changed.",
      );
    };

    const onOffer = async ({ roomId: eventRoomId, data }) => {
      try {
        if (eventRoomId && eventRoomId !== watchRoomId) return;
        if (!data?.sdp) return;
        pendingIceCandidatesRef.current = [];
        const pc = createPeerConnection(true);
        await pc.setRemoteDescription(new RTCSessionDescription(data));
        await flushPendingIceCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit(WATCH_TOGETHER_EVENTS.ANSWER, {
          roomId: watchRoomId,
          data: pc.localDescription,
        });
      } catch (error) {
        setJoinError("Failed to receive shared NetMirror stream.");
      }
    };

    const onAnswer = async ({ roomId: eventRoomId, data }) => {
      try {
        if (eventRoomId && eventRoomId !== watchRoomId) return;
        if (!data?.sdp || !peerConnectionRef.current) return;
        await peerConnectionRef.current.setRemoteDescription(
          new RTCSessionDescription(data),
        );
        await flushPendingIceCandidates();
      } catch (error) {
        setJoinError("Failed to connect the shared NetMirror stream.");
      }
    };

    const onIceCandidate = async ({ roomId: eventRoomId, data }) => {
      try {
        if (eventRoomId && eventRoomId !== watchRoomId) return;
        if (!data) return;
        if (
          !peerConnectionRef.current ||
          !peerConnectionRef.current.remoteDescription
        ) {
          pendingIceCandidatesRef.current.push(data);
          return;
        }
        await peerConnectionRef.current.addIceCandidate(
          new RTCIceCandidate(data),
        );
      } catch (error) {}
    };

    socket.on(WATCH_TOGETHER_EVENTS.ROOM_JOINED, onRoomJoined);
    socket.on(WATCH_TOGETHER_EVENTS.USER_JOINED, onUserJoined);
    socket.on(WATCH_TOGETHER_EVENTS.USER_LEFT, onUserLeft);
    socket.on(WATCH_TOGETHER_EVENTS.ALL_READY, onAllReady);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL, onControl);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL_UPDATED, onControlUpdated);
    socket.on(WATCH_TOGETHER_EVENTS.OFFER, onOffer);
    socket.on(WATCH_TOGETHER_EVENTS.ANSWER, onAnswer);
    socket.on(WATCH_TOGETHER_EVENTS.ICE_CANDIDATE, onIceCandidate);

    return () => {
      socket.off(WATCH_TOGETHER_EVENTS.ROOM_JOINED, onRoomJoined);
      socket.off(WATCH_TOGETHER_EVENTS.USER_JOINED, onUserJoined);
      socket.off(WATCH_TOGETHER_EVENTS.USER_LEFT, onUserLeft);
      socket.off(WATCH_TOGETHER_EVENTS.ALL_READY, onAllReady);
      socket.off(WATCH_TOGETHER_EVENTS.CONTROL, onControl);
      socket.off(WATCH_TOGETHER_EVENTS.CONTROL_UPDATED, onControlUpdated);
      socket.off(WATCH_TOGETHER_EVENTS.OFFER, onOffer);
      socket.off(WATCH_TOGETHER_EVENTS.ANSWER, onAnswer);
      socket.off(WATCH_TOGETHER_EVENTS.ICE_CANDIDATE, onIceCandidate);
    };
  }, [
    controllerId,
    createPeerConnection,
    flushPendingIceCandidates,
    hasJoined,
    hostId,
    isHost,
    offerCurrentShare,
    socket,
    syncRoleState,
    updateCachedRoomState,
    users,
    watchRoomId,
  ]);

  useEffect(() => () => destroyPeerConnection(true), [destroyPeerConnection]);

  useEffect(
    () => () => {
      if (socket && hasJoinedRef.current) {
        leaveWatchTogetherRoom(socket, watchRoomId).catch(() => {});
        const cache = getWatchCache(socket);
        delete cache[watchRoomId];
      }
    },
    [socket, watchRoomId],
  );

  const handleReady = useCallback(async () => {
    if (!socket) return;
    const response = await emitReady(socket, watchRoomId);
    if (response?.error) {
      setJoinError(response.error);
      return;
    }
    setLocalReady(true);
    if (response?.allReady) {
      setAllReady(true);
      setLocalReady(false);
    }
  }, [socket, watchRoomId]);

  const startShareFromPicker = useCallback(async () => {
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: SCREEN_SHARE_VIDEO_CONSTRAINTS,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
          preferCurrentTab: false,
          selfBrowserSurface: "exclude",
          surfaceSwitching: "include",
          monitorTypeSurfaces: "exclude",
        });
      } catch {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
      }

      const sharedVideoTrack = stream?.getVideoTracks?.()[0] || null;
      if (sharedVideoTrack) {
        sharedVideoTrack.contentHint = "detail";
        sharedVideoTrack
          .applyConstraints(SCREEN_SHARE_VIDEO_CONSTRAINTS)
          .catch(() => {});
      }

      destroyPeerConnection(true);
      localStreamRef.current = stream;
      setSharing(true);
      setStatusMessage(
        "Sharing your NetMirror tab. Your partner can watch now.",
      );

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      stream.getVideoTracks()[0].onended = () => {
        destroyPeerConnection(true);
        setStatusMessage(
          "Sharing stopped. Start again to resume watch together.",
        );
      };
      await offerCurrentShare();
      return stream;
    } catch (error) {
      setJoinError("Screen sharing was cancelled or blocked.");
      setSharing(false);
      return null;
    }
  }, [destroyPeerConnection, offerCurrentShare]);

  const handleStopSharing = useCallback(() => {
    destroyPeerConnection(true);
    setStatusMessage(
      "Sharing stopped. Start again if you want to continue NetMirror together.",
    );
  }, [destroyPeerConnection]);

  const handleOpenNetMirrorAndShare = useCallback(async () => {
    if (watchSource === "youtube") return;
    const netMirrorTab = window.open(
      currentWatchProvider.launchUrl,
      "_blank",
      "noopener,noreferrer",
    );
    if (!netMirrorTab) {
      setJoinError(
        "NetMirror tab could not be opened automatically. Allow pop-ups and try again.",
      );
      return;
    }

    setNetMirrorOpened(true);
    setStatusMessage(
      `${currentWatchProvider.label} opened in a normal tab. Sign in there, then come back and click Start Sharing Browser Tab.`,
    );
  }, [currentWatchProvider, watchSource]);

  const handleStartNetMirrorTabShare = useCallback(async () => {
    if (watchSource === "youtube") return;
    setJoinError(null);
    setStatusMessage(
      `In the picker, choose the ${currentWatchProvider.label} browser tab and enable tab audio before sharing.`,
    );

    const stream = await startShareFromPicker();
    if (!stream) {
      return;
    }

    setStatusMessage(
      `Sharing started. Keep ${currentWatchProvider.label} in the shared tab and log in/play from that tab.`,
    );
  }, [currentWatchProvider, startShareFromPicker, watchSource]);

  const handleFullscreenRemote = useCallback(async () => {
    const video = remoteVideoRef.current || localVideoRef.current;
    if (!video) return;

    try {
      if (video.requestFullscreen) {
        await video.requestFullscreen();
      } else if (video.webkitRequestFullscreen) {
        video.webkitRequestFullscreen();
      }
    } catch (error) {
      setJoinError("Failed to open fullscreen mode.");
    }
  }, []);

  const sendAction = useCallback(
    async (type, time) => {
      if (!socket) return;
      try {
        const action = { type };
        if (typeof time === "number" && Number.isFinite(time)) {
          action.time = time;
        }
        await emitControl(socket, watchRoomId, action);
      } catch (error) {
        setJoinError(error.message || "Failed to send playback control.");
      }
    },
    [socket, watchRoomId],
  );

  const handleSeekSubmit = useCallback(async () => {
    const parsed = Number(seekSeconds);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setJoinError("Enter a valid seek time in seconds.");
      return;
    }
    setJoinError(null);
    await sendAction(CONTROL_ACTIONS.SEEK, parsed);
    setSeekSeconds("");
  }, [seekSeconds, sendAction]);

  const handleClose = useCallback(() => {
    try {
      destroyPeerConnection(true);
      if (socket && hasJoined) {
        leaveWatchTogetherRoom(socket, watchRoomId).catch(() => {});
        const cache = getWatchCache(socket);
        delete cache[watchRoomId];
      }
      if (roomId && hasJoined) {
        const duration = Math.round(
          (Date.now() - sessionStartedAt.current) / 1000,
        );
        createSession(roomId, {
          type: "watch_together",
          duration,
          metadata: {
            provider: watchSource,
            room: watchRoomId,
            participantCount: users.length,
          },
        }).catch(() => {});
      }
    } catch (error) {} finally {
      onClose?.();
    }
  }, [
    destroyPeerConnection,
    hasJoined,
    onClose,
    roomId,
    socket,
    watchSource,
    users.length,
    watchRoomId,
  ]);

  const showMobileNetMirrorToast = useCallback((message) => {
    setMobileNetMirrorToastMessage(
      message || "Use desktop to access NetMirror.",
    );
    setMobileNetMirrorToast(true);
    if (mobileNetMirrorToastTimerRef.current) {
      clearTimeout(mobileNetMirrorToastTimerRef.current);
    }
    mobileNetMirrorToastTimerRef.current = setTimeout(() => {
      setMobileNetMirrorToast(false);
      mobileNetMirrorToastTimerRef.current = null;
    }, 2400);
  }, []);

  const handleSourceTabClick = useCallback(
    (key, comingSoon) => {
      if (comingSoon) return;
      if (DESKTOP_ONLY_WATCH_PROVIDERS.has(key) && isMobileViewport) {
        showMobileNetMirrorToast();
        return;
      }
      setWatchSource(key);
      socket?.emit("watch:tab-change", { tab: key, provider: key });
    },
    [isMobileViewport, showMobileNetMirrorToast, socket],
  );

  return (
    <div
      style={resolvedOverlayStyle}
      onClick={(event) =>
        event.target === event.currentTarget && handleClose()
      }>
      <div
        className="feature-mobile-compact"
        style={{ ...resolvedPanelStyle, position: "relative" }}>
        {mobileNetMirrorToast && (
          <div
            style={{
              position: "absolute",
              top: isNarrowMobile ? 8 : 12,
              right: isNarrowMobile ? 8 : 12,
              zIndex: 90,
              maxWidth: isNarrowMobile ? "72%" : "48%",
              background: "#fff6bf",
              border: "3px solid #000",
              boxShadow: "4px 4px 0 rgba(0,0,0,0.9)",
              padding: isNarrowMobile ? "8px 9px" : "9px 12px",
              fontFamily: "'Silkscreen', 'Press Start 2P', 'Pixelify Sans', monospace",
              fontSize: isNarrowMobile ? 8 : 9,
              lineHeight: 1.6,
              letterSpacing: 0,
              color: "#111827",
              textTransform: "uppercase",
            }}>
            {mobileNetMirrorToastMessage}
          </div>
        )}
        {/* ── Pixel header ─────────────────────────────────────── */}
        <div
          style={{
            background:
              "linear-gradient(180deg, rgba(76,168,255,0.18) 0%, rgba(255,255,255,1) 100%)",
            borderBottom: "4px solid #000",
            padding: isCompactMobile ? "8px 10px 0" : "10px 16px 0",
            flexShrink: 0,
          }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: isCompactMobile ? 8 : 12,
            }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: isCompactMobile ? 8 : 12,
                minWidth: 0,
              }}>
              <div
                style={{
                  width: isCompactMobile ? 34 : 42,
                  height: isCompactMobile ? 34 : 42,
                  border: "3px solid #000",
                  background: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  boxShadow: "3px 3px 0 rgba(0,0,0,0.85)",
                }}>
                <ProviderIcon
                  src={currentWatchProvider.icon}
                  alt={currentWatchProvider.label}
                  label={currentWatchProvider.label}
                  size={isCompactMobile ? 18 : 24}
                />
              </div>
              <div>
                <h3
                  style={{
                    color: "#000",
                    fontSize: isCompactMobile ? 11 : 14,
                    fontFamily: "'Silkscreen', 'Press Start 2P', 'Pixelify Sans', monospace",
                    textTransform: "uppercase",
                    letterSpacing: 0,
                    margin: 0,
                    lineHeight: 1.25,
                    whiteSpace: "nowrap",
                  }}>
                  Watch Together
                </h3>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={() => setIsHelpOpen(true)}
                className="w-9 h-9 bg-sunny border-4 border-ink shadow-neo text-ink font-pixel text-[12px] cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                aria-label="Open help"
                title="How to use">
                ?
              </button>
              <button
                onClick={handleClose}
                style={{
                  background: "#fff",
                  border: "3px solid #000",
                  color: "#000",
                  width: 36,
                  height: 36,
                  cursor: "pointer",
                  fontSize: 15,
                  fontWeight: 800,
                  flexShrink: 0,
                  boxShadow: "2px 2px 0 rgba(0,0,0,0.9)",
                  transition: "transform 0.1s, box-shadow 0.1s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translate(-1px, -1px)";
                  e.currentTarget.style.boxShadow = "4px 4px 0 rgba(0,0,0,0.9)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translate(0, 0)";
                  e.currentTarget.style.boxShadow = "2px 2px 0 rgba(0,0,0,0.9)";
                }}>
                ✕
              </button>
            </div>
          </div>

          {/* ── Source tabs ─────────────────────────────────────── */}
          <div
            style={{
              display: "flex",
              gap: isCompactMobile ? 8 : 10,
              marginTop: 10,
              paddingBottom: 8,
              flexWrap: isMobileViewport ? "nowrap" : "wrap",
              overflowX: isMobileViewport ? "auto" : "visible",
              overflowY: "hidden",
              WebkitOverflowScrolling: "touch",
            }}>
            {[
              {
                key: "netmirror",
                label: "NetMirror",
                icon: NETMIRROR_ICON_URL,
                color: "#e50914",
              },
              {
                key: "youtube",
                label: "YouTube",
                icon: YOUTUBE_ICON_URL,
                color: "#ff0000",
              },
              {
                key: "hotstar",
                label: "JioHotstar",
                icon: HOTSTAR_ICON_URL,
                color: "#1f2937",
              },
              {
                key: "prime",
                label: "Prime Video",
                icon: PRIME_ICON_URL,
                color: "#00a8e1",
              },
              {
                key: "netflix",
                label: "Netflix",
                icon: NETFLIX_ICON_URL,
                color: "#e50914",
              },
            ].map(({ key, label, icon, color, comingSoon }) => {
              const isDesktopProviderLockedOnMobile =
                DESKTOP_ONLY_WATCH_PROVIDERS.has(key) && isMobileViewport;
              return (
                <button
                key={key}
                aria-label={label}
                aria-pressed={watchSource === key}
                title={label}
                onClick={() => handleSourceTabClick(key, comingSoon)}
                style={{
                  background:
                    watchSource === key ? "#FFD12B" : "rgba(255,255,255,0.72)",
                  border: `3px solid ${watchSource === key ? "#000" : "rgba(0,0,0,0.65)"}`,
                  color: comingSoon
                    ? "#64748b"
                    : watchSource === key
                      ? "#000"
                      : "#0f172a",
                  padding: isNarrowMobile ? "8px" : "10px 12px",
                  cursor:
                    comingSoon || isDesktopProviderLockedOnMobile
                      ? "not-allowed"
                      : "pointer",
                  transition: "transform 0.1s, box-shadow 0.1s",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "0 0 auto",
                  minWidth: isNarrowMobile ? 54 : 68,
                  minHeight: isNarrowMobile ? 42 : 48,
                  opacity:
                    comingSoon || isDesktopProviderLockedOnMobile ? 0.75 : 1,
                  boxShadow:
                    watchSource === key
                      ? "3px 3px 0 rgba(0,0,0,0.9)"
                      : "2px 2px 0 rgba(0,0,0,0.55)",
                }}>
                <ProviderIcon
                  src={icon}
                  alt={label}
                  label={label}
                  size={isNarrowMobile ? 22 : 28}
                />
                {comingSoon && (
                  <span
                    style={{
                      fontSize: 8,
                      fontWeight: 600,
                      color: "#92400e",
                      background: "#fde68a",
                      border: "2px solid #92400e",
                      padding: "2px 6px",
                      marginLeft: 2,
                    }}>
                    Soon
                  </span>
                )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Body ─────────────────────────────────────────────── */}
        <div
          style={{
            padding:
              watchSource === "youtube"
                ? isCompactMobile
                  ? "8px 10px 10px"
                  : "8px 16px 16px"
                : isCompactMobile
                  ? "10px"
                  : "16px",
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            background:
              "linear-gradient(180deg, rgba(236,253,255,0.8) 0%, rgba(255,255,255,1) 45%)",
          }}>
          {false && (
            <>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "60px 20px",
                  textAlign: "center",
                  flex: 1,
                }}>
                <div
                  style={{
                    width: 80,
                    height: 80,
                    borderRadius: 20,
                    background: "linear-gradient(135deg, #e50914, #b00710)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 36,
                    marginBottom: 20,
                    boxShadow: "0 8px 32px rgba(229,9,20,0.35)",
                  }}>
                  🎬
                </div>
                <h3
                  style={{
                    color: "#e8e8f0",
                    fontSize: 22,
                    fontWeight: 700,
                    margin: "0 0 8px",
                  }}>
                  NetMirror — Coming Soon
                </h3>
                <p
                  style={{
                    color: "#6b7280",
                    fontSize: 14,
                    lineHeight: 1.6,
                    maxWidth: 360,
                    margin: "0 0 20px",
                  }}>
                  Screen share–based NetMirror watch parties are under
                  development. Stay tuned for seamless co-watching with your
                  partner.
                </p>
                <div
                  style={{
                    background: "rgba(245,158,11,0.1)",
                    border: "1px solid rgba(245,158,11,0.25)",
                    borderRadius: 10,
                    padding: "10px 20px",
                    color: "#f59e0b",
                    fontSize: 13,
                    fontWeight: 500,
                  }}>
                  Use the <strong>YouTube</strong> tab to watch videos together
                  right now
                </div>
              </div>
            </>
          )}

          {/* Desktop browser-tab watch flow */}
          {DESKTOP_ONLY_WATCH_PROVIDERS.has(watchSource) && (
            <>
              {joinError && (
                <div
                  style={{
                    background: "#fee2e2",
                    border: "3px solid #ef4444",
                    color: "#991b1b",
                    padding: "10px 12px",
                    fontSize: 12,
                    fontWeight: 600,
                    boxShadow: "3px 3px 0 rgba(0,0,0,0.75)",
                  }}>
                  {joinError}
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr",
                  gap: 18,
                }}>
                <div
                  style={{
                    background: "#ffffff",
                    border: "3px solid #000",
                    padding: 14,
                    boxShadow: "4px 4px 0 rgba(0,0,0,0.85)",
                  }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      marginBottom: 12,
                      flexWrap: "wrap",
                    }}>
                    <div
                      style={{
                        fontFamily: "'Silkscreen', 'Press Start 2P', 'Pixelify Sans', monospace",
                        fontSize: 10,
                        letterSpacing: 0,
                        color: "#0f172a",
                        textTransform: "uppercase",
                      }}>
                      {currentWatchProvider.label} Room
                    </div>
                    <div
                      style={{
                        background: "#dbeafe",
                        border: "2px solid #1e40af",
                        color: "#1e3a8a",
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "4px 8px",
                        textTransform: "uppercase",
                      }}>
                      {users.length} online
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: isCompactMobile ? 8 : 10,
                      marginBottom: 14,
                      flexWrap: "wrap",
                    }}>
                    {isHost && !sharing && (
                      <button
                        onClick={handleOpenNetMirrorAndShare}
                        style={{
                          background: "#dbeafe",
                          color: "#0f172a",
                          border: "3px solid #000",
                          padding: isCompactMobile ? "9px 10px" : "10px 16px",
                          cursor: "pointer",
                          fontWeight: 600,
                          fontSize: isCompactMobile ? 11 : 12,
                          flex: isMobileViewport ? "1 1 160px" : "0 0 auto",
                          boxShadow: "2px 2px 0 rgba(0,0,0,0.85)",
                        }}>
                        Open {currentWatchProvider.label} Tab
                      </button>
                    )}
                    {isHost && !sharing && (
                      <button
                        onClick={handleStartNetMirrorTabShare}
                        style={{
                          background: "#3b82f6",
                          color: "#fff",
                          border: "3px solid #000",
                          padding: isCompactMobile ? "9px 10px" : "10px 16px",
                          cursor: "pointer",
                          fontWeight: 700,
                          fontSize: isCompactMobile ? 11 : 12,
                          opacity: netMirrorOpened ? 1 : 0.92,
                          flex: isMobileViewport ? "1 1 180px" : "0 0 auto",
                          boxShadow: "2px 2px 0 rgba(0,0,0,0.85)",
                        }}>
                        Start Sharing Browser Tab
                      </button>
                    )}
                    {isHost && sharing && (
                      <button
                        onClick={handleStopSharing}
                        style={{
                          background: "#fee2e2",
                          color: "#991b1b",
                          border: "3px solid #991b1b",
                          padding: isCompactMobile ? "9px 10px" : "10px 16px",
                          cursor: "pointer",
                          fontWeight: 600,
                          fontSize: isCompactMobile ? 11 : 12,
                          flex: isMobileViewport ? "1 1 150px" : "0 0 auto",
                          boxShadow: "2px 2px 0 rgba(0,0,0,0.85)",
                        }}>
                        Stop Sharing
                      </button>
                    )}
                    {(remoteStream || sharing) && (
                      <button
                        onClick={handleFullscreenRemote}
                        style={{
                          background: "#bfdbfe",
                          color: "#0f172a",
                          border: "3px solid #1e3a8a",
                          padding: isCompactMobile ? "9px 10px" : "10px 16px",
                          cursor: "pointer",
                          fontWeight: 600,
                          fontSize: isCompactMobile ? 11 : 12,
                          flex: isMobileViewport ? "1 1 140px" : "0 0 auto",
                          boxShadow: "2px 2px 0 rgba(0,0,0,0.85)",
                        }}>
                        Full Screen
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      minHeight: isMobileViewport ? 260 : 420,
                      overflow: "hidden",
                      background: "#05070d",
                      border: "3px solid #000",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      position: "relative",
                    }}>
                    {sharing ? (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        style={{
                          width: "100%",
                          maxHeight: isMobileViewport ? 340 : 520,
                          background: "#000",
                        }}
                      />
                    ) : remoteStream ? (
                      <video
                        ref={remoteVideoRef}
                        autoPlay
                        playsInline
                        style={{
                          width: "100%",
                          maxHeight: isMobileViewport ? 340 : 520,
                          background: "#000",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          padding: isCompactMobile ? 14 : 24,
                          textAlign: "center",
                        }}>
                        <div
                          style={{
                            fontSize: isCompactMobile ? 34 : 48,
                            marginBottom: 12,
                          }}>
                          N
                        </div>
                        <div
                          style={{
                            color: "#e8e8f0",
                            fontSize: isCompactMobile ? 14 : 16,
                            fontWeight: 600,
                          }}>
                          {currentWatchProvider.label} room is ready
                        </div>
                        <div
                          style={{
                            color: "#6b7280",
                            fontSize: isCompactMobile ? 12 : 13,
                            marginTop: 8,
                            lineHeight: 1.6,
                          }}>
                          {isHost
                            ? `Open ${currentWatchProvider.label} in a normal tab, sign in there, then share that browser tab with tab audio.`
                            : `Waiting for the host to share the ${currentWatchProvider.label} window.`}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {watchSource === "youtube" && <YouTubeWatchPlayer socket={socket} />}
        </div>
        {/* body */}
      </div>
      {/* panel */}

      {isHelpOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[13000] flex items-center justify-center bg-ink/60 backdrop-blur-sm p-4"
              onClick={(event) => {
                if (event.target === event.currentTarget) setIsHelpOpen(false);
              }}>
              <div className="mobile-modal-panel max-w-lg bg-cloud border-4 border-ink shadow-neo p-4 sm:p-5 md:max-h-[calc(100vh-120px)] md:overflow-y-auto">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h4 className="m-0 font-pixel text-[10px] text-ink uppercase">
                    How To Use Movie Area
                  </h4>
                  <button
                    type="button"
                    onClick={() => setIsHelpOpen(false)}
                    className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo text-ink font-pixel text-[10px] cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                    aria-label="Close help">
                    X
                  </button>
                </div>

                <div className="font-sans text-sm text-ink leading-relaxed">
                  <p className="mt-0 mb-2">
                    <strong>YouTube:</strong>
                  </p>
                  <ol className="m-0 mb-3 pl-5">
                    <li>
                      Open the <strong>YouTube</strong> tab.
                    </li>
                    <li>
                      Use:{" "}
                      <strong>Search for video or paste YouTube link...</strong>
                    </li>
                    <li>
                      Click <strong>Go</strong> (or press Enter) to load/sync.
                    </li>
                    <li>If needed, use a full watch URL or video ID.</li>
                  </ol>

                  <p className="mt-0 mb-2">
                    <strong>NetMirror:</strong>
                  </p>
                  <ol className="m-0 pl-5">
                    <li>
                      Open the <strong>NetMirror</strong> tab.
                    </li>
                    <li>
                      Host clicks <strong>Open NetMirror Tab</strong>.
                    </li>
                    <li>
                      Then click <strong>Start Sharing NetMirror Tab</strong>.
                    </li>
                    <li>
                      In picker: choose NetMirror browser tab and enable tab
                      audio.
                    </li>
                    <li>Log in/play from the shared NetMirror tab.</li>
                  </ol>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsHelpOpen(false)}
                    className="bg-sunny border-4 border-ink shadow-neo px-3 py-2 text-ink font-pixel text-[9px] uppercase cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all">
                    Got It
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

