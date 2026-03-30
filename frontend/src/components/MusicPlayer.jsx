import { useCallback, useEffect, useRef, useState } from "react";
import { useMusicSync } from "../hooks/useMusicSync";
import { API_ORIGIN } from "../lib/runtimeConfig";

const API = API_ORIGIN;

// ─── YouTube IFrame API loader (singleton) ───────────────────────────────────
let _ytState = "idle";
let _ytCbs = [];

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

const RECOMMENDATION_BANK = [
  { label: "Lo-fi beats", hint: "Study and chill together" },
  { label: "Romantic songs", hint: "Couple playlist vibes" },
  { label: "Bollywood hits", hint: "Popular sing-along picks" },
  { label: "Acoustic covers", hint: "Soft evening listening" },
  { label: "90s pop mix", hint: "Throwback favorites" },
  { label: "Instrumental piano", hint: "Calm background music" },
  { label: "Trending hindi songs", hint: "Fresh popular picks" },
  { label: "Indie love songs", hint: "Warm late-night mood" },
  { label: "Chill electronic mix", hint: "Relaxed background energy" },
  { label: "Coffeehouse playlist", hint: "Easy listening together" },
  { label: "Punjabi hits", hint: "High-energy sing-along picks" },
  { label: "Soft pop playlist", hint: "Light and familiar songs" },
];

function seededShuffle(items, seed) {
  const list = [...items];
  let state = Math.max(1, seed);
  for (let i = list.length - 1; i > 0; i -= 1) {
    state = (state * 1664525 + 1013904223) % 4294967296;
    const j = state % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function buildRecommendationSeeds(recentSearches) {
  const now = new Date();
  const hour = now.getHours();
  const daySeed = Number(
    `${now.getFullYear()}${now.getMonth() + 1}${now.getDate()}${hour}`,
  );
  const themed = [];

  if (hour < 11) {
    themed.push(
      { label: "Morning acoustic songs", hint: "Fresh start vibes" },
      { label: "Focus music playlist", hint: "Smooth productive listening" },
    );
  } else if (hour < 18) {
    themed.push(
      { label: "Afternoon chill mix", hint: "Easy daytime listening" },
      { label: "Trending pop music", hint: "Popular daytime picks" },
    );
  } else {
    themed.push(
      { label: "Late night love songs", hint: "Evening couple mood" },
      { label: "Night drive playlist", hint: "Moody after-hours picks" },
    );
  }

  const fromHistory = recentSearches
    .filter(Boolean)
    .slice(0, 3)
    .map((query) => ({
      label: query,
      hint: "Based on your recent searches",
    }));

  const rotated = seededShuffle(RECOMMENDATION_BANK, daySeed);
  const merged = [];
  const seen = new Set();

  [...fromHistory, ...themed, ...rotated].forEach((item) => {
    const key = item.label.trim().toLowerCase();
    if (!key || seen.has(key) || merged.length >= 6) return;
    seen.add(key);
    merged.push(item);
  });

  return merged;
}

// ─── MusicPlayer ─────────────────────────────────────────────────────────────
export default function MusicPlayer({ socket, onClose, isFullscreen = false }) {
  const [likedTracks, setLikedTracks] = useState(() => {
    try {
      const stored = window.localStorage.getItem("togetheros-liked-tracks");
      const parsed = stored ? JSON.parse(stored) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  });
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      const stored = window.localStorage.getItem("togetheros-recent-searches");
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed.filter(Boolean).slice(0, 8) : [];
    } catch {
      return [];
    }
  });
  const [videoId, setVideoId] = useState(null);
  const [nowPlaying, setNowPlaying] = useState(null); // { videoId, title, channel, thumbnail }
  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [recommendedTracks, setRecommendedTracks] = useState([]);
  const [recommendationSeeds, setRecommendationSeeds] = useState(() =>
    buildRecommendationSeeds([]),
  );
  const [searchSuggestions, setSearchSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [tab, setTab] = useState("search"); // 'search' | 'playing'

  const playerRef = useRef(null);
  const suppressRef = useRef(false);
  const videoIdRef = useRef(null);
  const suggestionAbortRef = useRef(null);
  const recommendationAbortRef = useRef(null);

  const {
    roomState,
    remoteEvent,
    clearRemoteEvent,
    emitLoad,
    emitPlay,
    emitPause,
    emitSeek,
  } = useMusicSync(socket);

  useEffect(() => {
    videoIdRef.current = videoId;
  }, [videoId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "togetheros-liked-tracks",
        JSON.stringify(Array.from(likedTracks)),
      );
    } catch {
      // Ignore localStorage failures in restricted environments.
    }
  }, [likedTracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "togetheros-recent-searches",
        JSON.stringify(recentSearches),
      );
    } catch {
      // Ignore localStorage failures in restricted environments.
    }
  }, [recentSearches]);

  useEffect(() => {
    setRecommendationSeeds(buildRecommendationSeeds(recentSearches));
  }, [recentSearches]);

  useEffect(() => {
    setRecommendedTracks([]);
  }, [recommendationSeeds]);

  // ── Create / recreate YT player when videoId changes ─────────────────────
  useEffect(() => {
    if (!videoId) return;
    setPlayerReady(false);
    setIsPlaying(false);
    setPosition(0);
    setDuration(0);
    setTab("playing");

    loadYouTubeAPI(() => {
      playerRef.current?.destroy();
      playerRef.current = null;

      playerRef.current = new window.YT.Player("music-yt-hidden", {
        videoId,
        height: "270",
        width: "480",
        playerVars: { autoplay: 0, controls: 0, playsinline: 1 },
        events: {
          onReady(e) {
            setPlayerReady(true);
            // getDuration() may return 0 until video metadata loads; poll briefly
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
          },
        },
      });
    });

    return () => {
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [videoId]);

  // ── Poll position ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!playerReady) return;
    const id = setInterval(() => {
      const t = playerRef.current?.getCurrentTime?.();
      if (t !== undefined) setPosition(t * 1000);
    }, 500);
    return () => clearInterval(id);
  }, [playerReady]);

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

    suppressRef.current = true;
    setTimeout(() => {
      suppressRef.current = false;
    }, 500);

    if (type === "load") {
      setVideoId(payload.trackUri);
    } else if (type === "sync") {
      if (!payload.trackUri) {
        clearRemoteEvent();
        return;
      }
      const elapsed = payload.isPlaying
        ? Date.now() - (payload.updatedAt || Date.now())
        : 0;
      const seekSec = (payload.position + elapsed) / 1000;
      if (payload.trackUri !== videoIdRef.current) {
        setVideoId(payload.trackUri);
      } else if (playerReady) {
        playerRef.current?.seekTo(seekSec, true);
        payload.isPlaying
          ? playerRef.current?.playVideo()
          : playerRef.current?.pauseVideo();
      }
    } else if (type === "play" && playerReady) {
      const elapsed = Date.now() - (payload.updatedAt || Date.now());
      playerRef.current?.seekTo(
        Math.max(0, payload.position + elapsed) / 1000,
        true,
      );
      playerRef.current?.playVideo();
      setIsPlaying(true);
    } else if (type === "pause" && playerReady) {
      playerRef.current?.pauseVideo();
      playerRef.current?.seekTo(payload.position / 1000, true);
      setIsPlaying(false);
      setPosition(payload.position);
    } else if (type === "seek" && playerReady) {
      playerRef.current?.seekTo(payload.position / 1000, true);
      setPosition(payload.position);
    }
    clearRemoteEvent();
  }, [remoteEvent, playerReady, clearRemoteEvent]);

  // ── Auto-load room track on open ──────────────────────────────────────────
  useEffect(() => {
    if (roomState?.trackUri && !videoId) setVideoId(roomState.trackUri);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Search ────────────────────────────────────────────────────────────────
  const handleSearch = useCallback(async (queryOverride) => {
    const query = String(queryOverride ?? searchQuery).trim();
    if (!query) return;
    setSearching(true);
    setSearchError(null);
    setShowSuggestions(false);
    setRecentSearches((current) => {
      const next = [query, ...current.filter((item) => item !== query)];
      return next.slice(0, 8);
    });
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
  }, [searchQuery]);

  // ── Pick a track ──────────────────────────────────────────────────────────
  const handlePickTrack = useCallback(
    (track) => {
      setNowPlaying(track);
      setVideoId(track.videoId);
      emitLoad(track.videoId);
      setSearchResults([]);
      setSearchSuggestions([]);
      setSearchQuery("");
      setShowSuggestions(false);
    },
    [emitLoad],
  );

  useEffect(() => {
    if (tab !== "search" || searchQuery.trim()) return;
    if (recommendedTracks.length > 0) return;

    const controller = new AbortController();
    recommendationAbortRef.current = controller;

    (async () => {
      try {
        const buckets = await Promise.all(
          recommendationSeeds.slice(0, 4).map(async (item) => {
            const res = await fetch(
              `${API}/api/music/search?q=${encodeURIComponent(item.label)}`,
              { signal: controller.signal },
            );
            if (!res.ok) return [];
            const data = await res.json();
            return data.slice(0, 2).map((track) => ({
              ...track,
              recommendationLabel: item.label,
              recommendationHint: item.hint,
            }));
          }),
        );

        const merged = [];
        const seen = new Set();
        for (const bucket of buckets) {
          for (const track of bucket) {
            if (!track?.videoId || seen.has(track.videoId)) continue;
            seen.add(track.videoId);
            merged.push(track);
            if (merged.length >= 6) break;
          }
          if (merged.length >= 6) break;
        }

        setRecommendedTracks(merged);
      } catch (error) {
        if (error?.name !== "AbortError") {
          setRecommendedTracks([]);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [recommendedTracks.length, recommendationSeeds, searchQuery, tab]);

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

  const isCurrentTrackLiked = Boolean(videoId && likedTracks.has(videoId));

  const handleToggleLike = useCallback(() => {
    if (!videoId) return;

    setLikedTracks((current) => {
      const next = new Set(current);
      if (next.has(videoId)) next.delete(videoId);
      else next.add(videoId);
      return next;
    });
  }, [videoId]);

  useEffect(() => {
    const query = searchQuery.trim();

    if (suggestionAbortRef.current) {
      suggestionAbortRef.current.abort();
      suggestionAbortRef.current = null;
    }

    if (tab !== "search" || !query) {
      setSearchSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const controller = new AbortController();
    suggestionAbortRef.current = controller;

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `${API}/api/music/search?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error("Suggestion fetch failed");
        const data = await res.json();
        const normalized = [];
        const seen = new Set();

        for (const item of data) {
          if (!item?.title) continue;
          const key = item.title.trim().toLowerCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          normalized.push(item);
          if (normalized.length >= 6) break;
        }

        setSearchSuggestions(normalized);
        setShowSuggestions(true);
      } catch (error) {
        if (error?.name !== "AbortError") {
          setSearchSuggestions([]);
          setShowSuggestions(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, tab]);

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div
      style={{
        position: "fixed",
        top: isFullscreen ? 0 : 48,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 500,
        background: "rgba(0,0,0,0.88)",
        backdropFilter: "blur(10px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      {/* Off-screen YouTube player — needs real dimensions to load audio */}
      <div
        id="music-yt-hidden"
        style={{
          position: "fixed",
          left: "-9999px",
          top: 0,
          width: 480,
          height: 270,
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          background: "#0f0f0f",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 16,
          width: tab === "search" ? "92%" : "94%",
          maxWidth: tab === "search" ? 1120 : 580,
          maxHeight: "86vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 20px 80px rgba(0,0,0,0.9)",
          overflow: "hidden",
        }}>
        {/* ── Header ────────────────────────────────────────────────────── */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 18px",
            background:
              "linear-gradient(135deg, rgba(255,0,0,0.1), rgba(255,0,0,0.03))",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
            flexShrink: 0,
          }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {/* YouTube Music icon */}
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "linear-gradient(135deg, #ff0000, #cc0000)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 16,
              }}>
              🎵
            </div>
            <div>
              <div style={{ color: "#fff", fontWeight: 700, fontSize: 15 }}>
                Listen Together
              </div>
              <div style={{ color: "#6b7280", fontSize: 11 }}>
                YouTube Music · no account needed
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.07)",
              border: "none",
              color: "#9ca3af",
              borderRadius: 8,
              width: 32,
              height: 32,
              cursor: "pointer",
              fontSize: 15,
            }}>
            ✕
          </button>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────────────── */}
        <div
          style={{
            display: "flex",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
            flexShrink: 0,
          }}>
          {["search", "playing"].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                flex: 1,
                padding: "11px 0",
                background: "none",
                border: "none",
                color: tab === t ? "#fff" : "#6b7280",
                fontWeight: tab === t ? 700 : 400,
                fontSize: 13,
                cursor: "pointer",
                borderBottom:
                  tab === t ? "2px solid #ff0000" : "2px solid transparent",
                transition: "all 0.15s",
              }}>
              {t === "search" ? "🔍 Search" : "▶ Now Playing"}
            </button>
          ))}
        </div>

        {/* ── Content ───────────────────────────────────────────────────── */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: tab === "search" ? 18 : 14,
          }}>
          {/* ── SEARCH TAB ──────────────────────────────────────────────── */}
          {tab === "search" && (
            <div style={{ display: "grid", gap: 18 }}>
              {/* Search bar — YouTube style */}
              <div style={{ display: "flex", gap: 0 }}>
                <div style={{ flex: 1, position: "relative" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: 12,
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "#aaa",
                      fontSize: 14,
                      pointerEvents: "none",
                    }}>
                    🔍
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
                      if (searchSuggestions.length > 0) {
                        setShowSuggestions(true);
                      }
                    }}
                    onBlur={(e) => {
                      enablePhaser();
                      e.target.parentNode.style.borderColor =
                        "rgba(255,255,255,0.15)";
                      window.setTimeout(() => setShowSuggestions(false), 120);
                    }}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      background: "#121212",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRight: "none",
                      borderRadius: "24px 0 0 24px",
                      padding: "11px 14px 11px 38px",
                      color: "#fff",
                      fontSize: 14,
                      outline: "none",
                      transition: "border-color 0.15s",
                    }}
                  />
                  {showSuggestions && searchSuggestions.length > 0 && (
                    <div
                      style={{
                        position: "absolute",
                        top: "calc(100% + 8px)",
                        left: 0,
                        right: 0,
                        zIndex: 8,
                        borderRadius: 18,
                        overflow: "hidden",
                        border: "1px solid rgba(255,255,255,0.08)",
                        background: "#171717",
                        boxShadow: "0 20px 40px rgba(0,0,0,0.45)",
                      }}>
                      {searchSuggestions.map((item, index) => (
                        <button
                          key={`${item.videoId}-${index}`}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setSearchQuery(item.title);
                            setShowSuggestions(false);
                            setSearchResults([]);
                            handleSearch(item.title);
                          }}
                          style={{
                            width: "100%",
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "11px 14px",
                            border: "none",
                            borderBottom:
                              index === searchSuggestions.length - 1
                                ? "none"
                                : "1px solid rgba(255,255,255,0.05)",
                            background: "transparent",
                            color: "#f3f4f6",
                            cursor: "pointer",
                            textAlign: "left",
                          }}>
                          <span style={{ color: "#9ca3af", fontSize: 13 }}>
                            🔍
                          </span>
                          <span
                            style={{
                              flex: 1,
                              minWidth: 0,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              fontSize: 13,
                              fontWeight: 500,
                            }}>
                            {item.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  onClick={handleSearch}
                  disabled={searching}
                  style={{
                    background: "#272727",
                    border: "1px solid rgba(255,255,255,0.15)",
                    borderLeft: "none",
                    borderRadius: "0 24px 24px 0",
                    padding: "11px 20px",
                    color: "#fff",
                    fontSize: 15,
                    cursor: searching ? "not-allowed" : "pointer",
                    opacity: searching ? 0.7 : 1,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}>
                  {searching ? (
                    <span style={{ fontSize: 12, color: "#aaa" }}>
                      Searching…
                    </span>
                  ) : (
                    <span>🔍</span>
                  )}
                </button>
              </div>

              {/* Search error */}
              {searchError && (
                <div
                  style={{
                    color: "#f87171",
                    fontSize: 12,
                    textAlign: "center",
                  }}>
                  {searchError}
                </div>
              )}

              {/* Results — YouTube-style cards */}
              {searchResults.length > 0 && (
                <div style={{ display: "grid", gap: 16 }}>
                  {searchResults.map((r) => (
                    <button
                      key={r.videoId}
                      onClick={() => handlePickTrack(r)}
                      style={{
                        display: "flex",
                        gap: 12,
                        background: "none",
                        border: "none",
                        borderRadius: 12,
                        padding: "8px",
                        cursor: "pointer",
                        textAlign: "left",
                        width: "100%",
                        transition: "background 0.15s",
                        alignItems: "flex-start",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background =
                          "rgba(255,255,255,0.06)";
                        e.currentTarget.querySelector(
                          ".yt-play-overlay",
                        ).style.opacity = "1";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "none";
                        e.currentTarget.querySelector(
                          ".yt-play-overlay",
                        ).style.opacity = "0";
                      }}>
                      {/* Thumbnail — 16:9 like YouTube */}
                      <div
                        style={{
                          position: "relative",
                          flexShrink: 0,
                          width: 160,
                          borderRadius: 8,
                          overflow: "hidden",
                        }}>
                        <img
                          src={r.thumbnail}
                          alt=""
                          style={{
                            width: 160,
                            height: 90,
                            objectFit: "cover",
                            display: "block",
                          }}
                        />
                        {/* Play overlay on hover */}
                        <div
                          className="yt-play-overlay"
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
                              width: 36,
                              height: 36,
                              borderRadius: "50%",
                              background: "rgba(255,0,0,0.9)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 14,
                              color: "#fff",
                              paddingLeft: 3,
                            }}>
                            ▶
                          </div>
                        </div>
                        {/* Duration badge */}
                        {r.duration && (
                          <span
                            style={{
                              position: "absolute",
                              bottom: 4,
                              right: 4,
                              background: "rgba(0,0,0,0.85)",
                              color: "#fff",
                              fontSize: 10,
                              fontWeight: 700,
                              padding: "2px 5px",
                              borderRadius: 4,
                              letterSpacing: "0.3px",
                            }}>
                            {r.duration}
                          </span>
                        )}
                      </div>

                      {/* Text info */}
                      <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            marginBottom: 6,
                          }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLikedTracks((current) => {
                                const next = new Set(current);
                                if (next.has(r.videoId)) next.delete(r.videoId);
                                else next.add(r.videoId);
                                return next;
                              });
                            }}
                            title={
                              likedTracks.has(r.videoId)
                                ? "Remove from liked songs"
                                : "Add to liked songs"
                            }
                            aria-label={
                              likedTracks.has(r.videoId)
                                ? "Remove from liked songs"
                                : "Add to liked songs"
                            }
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: "50%",
                              border: likedTracks.has(r.videoId)
                                ? "1px solid rgba(255, 84, 122, 0.38)"
                                : "1px solid rgba(255,255,255,0.1)",
                              background: likedTracks.has(r.videoId)
                                ? "linear-gradient(135deg, rgba(255, 84, 122, 0.22), rgba(255, 0, 102, 0.12))"
                                : "rgba(255,255,255,0.04)",
                              color: likedTracks.has(r.videoId)
                                ? "#ff5a84"
                                : "#d1d5db",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 16,
                              cursor: "pointer",
                              flexShrink: 0,
                            }}>
                            {likedTracks.has(r.videoId) ? "♥" : "♡"}
                          </button>
                        </div>
                        <div
                          style={{
                            color: "#f1f1f1",
                            fontSize: 13,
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
                            color: "#aaa",
                            fontSize: 11,
                            marginTop: 5,
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                          }}>
                          {/* Channel icon dot */}
                          <span
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: "50%",
                              background:
                                "linear-gradient(135deg, #ff0000, #cc0000)",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 8,
                              color: "#fff",
                              flexShrink: 0,
                            }}>
                            ▶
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
                        <div
                          style={{
                            marginTop: 8,
                            display: "inline-block",
                            background: "rgba(255,0,0,0.1)",
                            border: "1px solid rgba(255,0,0,0.25)",
                            color: "#ff4444",
                            borderRadius: 4,
                            padding: "2px 8px",
                            fontSize: 9,
                            fontWeight: 700,
                            letterSpacing: 1,
                          }}>
                          PLAY
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {/* Empty state */}
              {!searching && searchResults.length === 0 && (
                <div style={{ textAlign: "center", padding: "12px 0 28px" }}>
                  {searchQuery && !searching ? (
                    <>
                      <div style={{ fontSize: 36, marginBottom: 10 }}>😶</div>
                      <div style={{ color: "#aaa", fontSize: 13 }}>
                        No results for "{searchQuery}"
                      </div>
                      <div
                        style={{ color: "#555", fontSize: 11, marginTop: 6 }}>
                        Try different keywords
                      </div>
                    </>
                  ) : (
                    <>
                      <div
                        style={{
                          display: "grid",
                          gap: 18,
                          textAlign: "left",
                        }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 16,
                            flexWrap: "wrap",
                          }}>
                          <div>
                            <div
                              style={{
                                color: "#f8fafc",
                                fontSize: 18,
                                fontWeight: 700,
                              }}>
                              Recommended
                            </div>
                            <div
                              style={{
                                color: "#8b8b8b",
                                fontSize: 13,
                                marginTop: 4,
                              }}>
                              Start with something popular, then listen together in sync
                            </div>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                              flexWrap: "wrap",
                            }}>
                            {recommendationSeeds.slice(0, 4).map((item) => (
                              <button
                                key={item.label}
                                type="button"
                                onClick={() => {
                                  setSearchQuery(item.label);
                                  handleSearch(item.label);
                                }}
                                style={{
                                  borderRadius: 999,
                                  border: "1px solid rgba(255,255,255,0.08)",
                                  background: "rgba(255,255,255,0.04)",
                                  color: "#d1d5db",
                                  padding: "8px 12px",
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}>
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns:
                              "repeat(auto-fit, minmax(280px, 1fr))",
                            gap: 22,
                          }}>
                          {recommendedTracks.length > 0
                            ? recommendedTracks.map((track) => (
                                <button
                                  key={track.videoId}
                                  type="button"
                                  onClick={() => handlePickTrack(track)}
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    cursor: "pointer",
                                    padding: 0,
                                    textAlign: "left",
                                    minWidth: 0,
                                  }}
                                >
                                  <div
                                    style={{
                                      borderRadius: 20,
                                      overflow: "hidden",
                                      background:
                                        "linear-gradient(180deg, #191919 0%, #141414 100%)",
                                      border: "1px solid rgba(255,255,255,0.05)",
                                      boxShadow: "0 14px 34px rgba(0,0,0,0.3)",
                                    }}
                                  >
                                    <div style={{ position: "relative" }}>
                                      <img
                                        src={track.thumbnail}
                                        alt=""
                                        style={{
                                          width: "100%",
                                          aspectRatio: "16/9",
                                          objectFit: "cover",
                                          display: "block",
                                        }}
                                      />
                                      <div
                                        style={{
                                          position: "absolute",
                                          inset: 0,
                                          background:
                                            "linear-gradient(to top, rgba(0,0,0,0.55) 0%, transparent 55%)",
                                        }}
                                      />
                                      {track.duration && (
                                        <span
                                          style={{
                                            position: "absolute",
                                            right: 10,
                                            bottom: 10,
                                            borderRadius: 6,
                                            background: "rgba(0,0,0,0.82)",
                                            color: "#fff",
                                            fontSize: 10,
                                            fontWeight: 700,
                                            padding: "3px 6px",
                                          }}
                                        >
                                          {track.duration}
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ padding: "14px 14px 16px" }}>
                                      <div
                                        style={{
                                          display: "flex",
                                          alignItems: "flex-start",
                                          gap: 10,
                                        }}>
                                        <div
                                          style={{
                                            width: 36,
                                            height: 36,
                                            borderRadius: "50%",
                                            background:
                                              "linear-gradient(135deg, rgba(255,0,76,0.92), rgba(255,127,80,0.9))",
                                            color: "#fff",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            fontSize: 13,
                                            fontWeight: 800,
                                            flexShrink: 0,
                                            boxShadow:
                                              "0 8px 20px rgba(255,0,76,0.2)",
                                          }}>
                                          {(track.channel ||
                                            track.recommendationLabel ||
                                            "Y")
                                            .trim()
                                            .charAt(0)
                                            .toUpperCase()}
                                        </div>
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                          <div
                                            style={{
                                              color: "#f3f4f6",
                                              fontSize: 15,
                                              fontWeight: 700,
                                              lineHeight: 1.4,
                                              display: "-webkit-box",
                                              WebkitLineClamp: 2,
                                              WebkitBoxOrient: "vertical",
                                              overflow: "hidden",
                                              minHeight: 42,
                                            }}
                                          >
                                            {track.title}
                                          </div>
                                          <div
                                            style={{
                                              color: "#9ca3af",
                                              fontSize: 12,
                                              marginTop: 6,
                                              whiteSpace: "nowrap",
                                              overflow: "hidden",
                                              textOverflow: "ellipsis",
                                            }}
                                          >
                                            {track.channel ||
                                              track.recommendationLabel}
                                          </div>
                                          <div
                                            style={{
                                              color: "#6b7280",
                                              fontSize: 11,
                                              marginTop: 5,
                                            }}
                                          >
                                            {track.recommendationHint ||
                                              "Recommended for listening together"}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </button>
                              ))
                            : recommendationSeeds.map((item) => (
                                <button
                                  key={item.label}
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery(item.label);
                                    handleSearch(item.label);
                                  }}
                                  style={{
                                    borderRadius: 18,
                                    border: "1px solid rgba(255,255,255,0.08)",
                                    background:
                                      "linear-gradient(180deg, rgba(255,255,255,0.05), rgba(255,255,255,0.02))",
                                    padding: "18px 14px",
                                    cursor: "pointer",
                                    textAlign: "left",
                                  }}
                                >
                                  <div
                                    style={{
                                      color: "#f9fafb",
                                      fontSize: 13,
                                      fontWeight: 700,
                                      marginBottom: 4,
                                    }}
                                  >
                                    {item.label}
                                  </div>
                                  <div
                                    style={{
                                      color: "#9ca3af",
                                      fontSize: 11,
                                      lineHeight: 1.4,
                                    }}
                                  >
                                    {item.hint}
                                  </div>
                                </button>
                              ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── NOW PLAYING TAB ─────────────────────────────────────────── */}
          {tab === "playing" && (
            <div style={{ display: "grid", gap: 20 }}>
              {videoId ? (
                <>
                  {/* Track card */}
                  <div
                    style={{
                      borderRadius: 16,
                      overflow: "hidden",
                      background: "rgba(255,255,255,0.04)",
                    }}>
                    {/* Thumbnail */}
                    <div style={{ position: "relative" }}>
                      <img
                        src={
                          nowPlaying?.thumbnail ||
                          `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`
                        }
                        alt=""
                        style={{
                          width: "100%",
                          aspectRatio: "16/9",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                      {/* Play overlay */}
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          background:
                            "linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 60%)",
                        }}
                      />
                    </div>

                    {/* Info + controls */}
                    <div style={{ padding: "14px 16px" }}>
                      <div
                        style={{
                          color: "#fff",
                          fontWeight: 700,
                          fontSize: 15,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}>
                        {nowPlaying?.title || "Loading…"}
                      </div>
                      <div
                        style={{
                          color: "#9ca3af",
                          fontSize: 12,
                          marginTop: 3,
                        }}>
                        {nowPlaying?.channel || "YouTube"}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          marginTop: 10,
                          marginBottom: 2,
                        }}>
                        <button
                          type="button"
                          onClick={handleToggleLike}
                          title={
                            isCurrentTrackLiked
                              ? "Remove from liked songs"
                              : "Add to liked songs"
                          }
                          aria-label={
                            isCurrentTrackLiked
                              ? "Remove from liked songs"
                              : "Add to liked songs"
                          }
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: "50%",
                            border: isCurrentTrackLiked
                              ? "1px solid rgba(255, 84, 122, 0.42)"
                              : "1px solid rgba(255,255,255,0.12)",
                            background: isCurrentTrackLiked
                              ? "linear-gradient(135deg, rgba(255, 84, 122, 0.22), rgba(255, 0, 102, 0.12))"
                              : "rgba(255,255,255,0.05)",
                            color: isCurrentTrackLiked ? "#ff5a84" : "#e5e7eb",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 18,
                            cursor: "pointer",
                            boxShadow: isCurrentTrackLiked
                              ? "0 10px 24px rgba(255, 84, 122, 0.18)"
                              : "none",
                            transition: "all 0.18s ease",
                          }}>
                          {isCurrentTrackLiked ? "♥" : "♡"}
                        </button>
                      </div>

                      {roomState?.trackUri && (
                        <div
                          style={{
                            display: "inline-block",
                            marginTop: 8,
                            background: "rgba(255,0,0,0.15)",
                            border: "1px solid rgba(255,0,0,0.3)",
                            color: "#ff4444",
                            borderRadius: 4,
                            padding: "2px 8px",
                            fontSize: 10,
                            fontWeight: 700,
                          }}>
                          IN SYNC
                        </div>
                      )}

                      {/* Seek bar */}
                      <div style={{ marginTop: 14 }}>
                        <input
                          type="range"
                          min={0}
                          max={duration || 1}
                          step={500}
                          value={position}
                          onChange={handleSeek}
                          disabled={!playerReady}
                          style={{
                            width: "100%",
                            accentColor: "#ff0000",
                            cursor: playerReady ? "pointer" : "default",
                            height: 4,
                          }}
                        />
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginTop: 4,
                          }}>
                          <span style={{ color: "#6b7280", fontSize: 10 }}>
                            {fmtMs(position)}
                          </span>
                          <span style={{ color: "#6b7280", fontSize: 10 }}>
                            {fmtMs(duration)}
                          </span>
                        </div>
                      </div>

                      {/* Play / Pause */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "center",
                          marginTop: 14,
                        }}>
                        <button
                          onClick={handlePlayPause}
                          disabled={!playerReady}
                          style={{
                            background: playerReady
                              ? "#ff0000"
                              : "rgba(255,0,0,0.25)",
                            border: "none",
                            borderRadius: "50%",
                            width: 56,
                            height: 56,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: playerReady ? "pointer" : "not-allowed",
                            fontSize: 22,
                            color: "#fff",
                            boxShadow: playerReady
                              ? "0 4px 24px rgba(255,0,0,0.45)"
                              : "none",
                            transition: "all 0.15s",
                          }}>
                          {playerReady ? (isPlaying ? "⏸" : "▶") : "…"}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div
                  style={{
                    textAlign: "center",
                    padding: "48px 0",
                    color: "#374151",
                  }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>🎵</div>
                  <div style={{ color: "#6b7280", fontSize: 13 }}>
                    Nothing playing yet — search for a song
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Bottom bar ────────────────────────────────────────────────── */}
        <div
          style={{
            padding: "10px 18px",
            borderTop: "1px solid rgba(255,255,255,0.05)",
            color: "#374151",
            fontSize: 10,
            textAlign: "center",
            flexShrink: 0,
          }}>
          Sync via WebSocket · audio plays locally for each person
        </div>
      </div>
    </div>
  );
}
