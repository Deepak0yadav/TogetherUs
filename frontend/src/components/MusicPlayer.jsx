import { useCallback, useEffect, useRef, useState } from 'react';
import { useMusicSync } from '../hooks/useMusicSync';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4001';

// ─── YouTube IFrame API loader (singleton) ───────────────────────────────────
let _ytState = 'idle';
let _ytCbs = [];

function loadYouTubeAPI(cb) {
  if (window.YT?.Player) { cb(); return; }
  _ytCbs.push(cb);
  if (_ytState !== 'idle') return;
  _ytState = 'loading';
  const prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => {
    prev?.();
    _ytState = 'ready';
    _ytCbs.forEach((fn) => fn());
    _ytCbs = [];
  };
  if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function fmtMs(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function disablePhaser() {
  window.__phaserGame?.scene?.getScene?.('RoomScene')?.input?.keyboard &&
    (window.__phaserGame.scene.getScene('RoomScene').input.keyboard.enabled = false);
}
function enablePhaser() {
  window.__phaserGame?.scene?.getScene?.('RoomScene')?.input?.keyboard &&
    (window.__phaserGame.scene.getScene('RoomScene').input.keyboard.enabled = true);
}

// ─── MusicPlayer ─────────────────────────────────────────────────────────────
export default function MusicPlayer({ socket, onClose }) {
  const [videoId, setVideoId]         = useState(null);
  const [nowPlaying, setNowPlaying]   = useState(null); // { videoId, title, channel, thumbnail }
  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying]     = useState(false);
  const [duration, setDuration]       = useState(0);
  const [position, setPosition]       = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching]     = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [tab, setTab]                 = useState('search'); // 'search' | 'playing'

  const playerRef   = useRef(null);
  const suppressRef = useRef(false);
  const videoIdRef  = useRef(null);

  const { roomState, remoteEvent, clearRemoteEvent, emitLoad, emitPlay, emitPause, emitSeek } =
    useMusicSync(socket);

  useEffect(() => { videoIdRef.current = videoId; }, [videoId]);

  // ── Create / recreate YT player when videoId changes ─────────────────────
  useEffect(() => {
    if (!videoId) return;
    setPlayerReady(false);
    setIsPlaying(false);
    setPosition(0);
    setDuration(0);
    setTab('playing');

    loadYouTubeAPI(() => {
      playerRef.current?.destroy();
      playerRef.current = null;

      playerRef.current = new window.YT.Player('music-yt-hidden', {
        videoId,
        height: '270',
        width: '480',
        playerVars: { autoplay: 0, controls: 0, playsinline: 1 },
        events: {
          onReady(e) {
            setPlayerReady(true);
            // getDuration() may return 0 until video metadata loads; poll briefly
            const tryDuration = () => {
              const d = e.target.getDuration();
              if (d > 0) { setDuration(d * 1000); }
              else { setTimeout(tryDuration, 300); }
            };
            tryDuration();
          },
          onStateChange(e) {
            if (suppressRef.current) return;
            const S = window.YT.PlayerState;
            if (e.data === S.PLAYING) setIsPlaying(true);
            else if (e.data === S.PAUSED || e.data === S.ENDED) setIsPlaying(false);
          },
        },
      });
    });

    return () => { playerRef.current?.destroy(); playerRef.current = null; };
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

  // ── Remote socket events ──────────────────────────────────────────────────
  useEffect(() => {
    if (!remoteEvent) return;
    const { type, payload } = remoteEvent;

    suppressRef.current = true;
    setTimeout(() => { suppressRef.current = false; }, 500);

    if (type === 'load') {
      setVideoId(payload.trackUri);
    } else if (type === 'sync') {
      if (!payload.trackUri) { clearRemoteEvent(); return; }
      const elapsed = payload.isPlaying ? (Date.now() - (payload.updatedAt || Date.now())) : 0;
      const seekSec = (payload.position + elapsed) / 1000;
      if (payload.trackUri !== videoIdRef.current) {
        setVideoId(payload.trackUri);
      } else if (playerReady) {
        playerRef.current?.seekTo(seekSec, true);
        payload.isPlaying ? playerRef.current?.playVideo() : playerRef.current?.pauseVideo();
      }
    } else if (type === 'play' && playerReady) {
      const elapsed = Date.now() - (payload.updatedAt || Date.now());
      playerRef.current?.seekTo(Math.max(0, payload.position + elapsed) / 1000, true);
      playerRef.current?.playVideo();
      setIsPlaying(true);
    } else if (type === 'pause' && playerReady) {
      playerRef.current?.pauseVideo();
      playerRef.current?.seekTo(payload.position / 1000, true);
      setIsPlaying(false);
      setPosition(payload.position);
    } else if (type === 'seek' && playerReady) {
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
  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`${API}/api/music/search?q=${encodeURIComponent(searchQuery)}`);
      if (!res.ok) throw new Error('Search failed');
      const data = await res.json();
      setSearchResults(data);
    } catch (e) {
      setSearchError(e.message);
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  // ── Pick a track ──────────────────────────────────────────────────────────
  const handlePickTrack = useCallback((track) => {
    setNowPlaying(track);
    setVideoId(track.videoId);
    emitLoad(track.videoId);
    setSearchResults([]);
    setSearchQuery('');
  }, [emitLoad]);

  // ── Controls ──────────────────────────────────────────────────────────────
  const handlePlayPause = useCallback(() => {
    if (!playerReady) return;
    suppressRef.current = true;
    setTimeout(() => { suppressRef.current = false; }, 300);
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

  const handleSeek = useCallback((e) => {
    const pos = Number(e.target.value);
    suppressRef.current = true;
    setTimeout(() => { suppressRef.current = false; }, 300);
    playerRef.current?.seekTo(pos / 1000, true);
    setPosition(pos);
    emitSeek(pos);
  }, [emitSeek]);

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        background: 'rgba(0,0,0,0.88)', backdropFilter: 'blur(10px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      {/* Off-screen YouTube player — needs real dimensions to load audio */}
      <div id="music-yt-hidden" style={{ position: 'fixed', left: '-9999px', top: 0, width: 480, height: 270, pointerEvents: 'none' }} />

      <div style={{
        background: '#0f0f0f',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 20,
        width: '92%', maxWidth: 540,
        maxHeight: '88vh',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 80px rgba(0,0,0,0.9)',
        overflow: 'hidden',
      }}>

        {/* ── Header ────────────────────────────────────────────────────── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 18px',
          background: 'linear-gradient(135deg, rgba(255,0,0,0.1), rgba(255,0,0,0.03))',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* YouTube Music icon */}
            <div style={{
              width: 32, height: 32, borderRadius: 8,
              background: 'linear-gradient(135deg, #ff0000, #cc0000)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 16,
            }}>🎵</div>
            <div>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Listen Together</div>
              <div style={{ color: '#6b7280', fontSize: 11 }}>YouTube Music · no account needed</div>
            </div>
          </div>
          <button onClick={onClose} style={{
            background: 'rgba(255,255,255,0.07)', border: 'none',
            color: '#9ca3af', borderRadius: 8, width: 32, height: 32,
            cursor: 'pointer', fontSize: 15,
          }}>✕</button>
        </div>

        {/* ── Tabs ──────────────────────────────────────────────────────── */}
        <div style={{
          display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', flexShrink: 0,
        }}>
          {['search', 'playing'].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                flex: 1, padding: '11px 0', background: 'none', border: 'none',
                color: tab === t ? '#fff' : '#6b7280',
                fontWeight: tab === t ? 700 : 400, fontSize: 13, cursor: 'pointer',
                borderBottom: tab === t ? '2px solid #ff0000' : '2px solid transparent',
                transition: 'all 0.15s',
              }}
            >
              {t === 'search' ? '🔍 Search' : '▶ Now Playing'}
            </button>
          ))}
        </div>

        {/* ── Content ───────────────────────────────────────────────────── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>

          {/* ── SEARCH TAB ──────────────────────────────────────────────── */}
          {tab === 'search' && (
            <div style={{ display: 'grid', gap: 14 }}>
              {/* Search bar */}
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  placeholder="Search songs, artists, albums…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') handleSearch(); }}
                  onFocus={disablePhaser}
                  onBlur={enablePhaser}
                  style={{
                    flex: 1, background: 'rgba(255,255,255,0.07)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 10, padding: '11px 14px',
                    color: '#fff', fontSize: 13, outline: 'none',
                  }}
                />
                <button
                  onClick={handleSearch}
                  disabled={searching}
                  style={{
                    background: '#ff0000', border: 'none', borderRadius: 10,
                    padding: '11px 18px', color: '#fff', fontWeight: 700,
                    fontSize: 13, cursor: searching ? 'not-allowed' : 'pointer',
                    opacity: searching ? 0.7 : 1, whiteSpace: 'nowrap',
                  }}
                >
                  {searching ? '…' : 'Search'}
                </button>
              </div>

              {/* Search error */}
              {searchError && (
                <div style={{ color: '#f87171', fontSize: 12, textAlign: 'center' }}>{searchError}</div>
              )}

              {/* Results */}
              {searchResults.length > 0 && (
                <div style={{ display: 'grid', gap: 2 }}>
                  {searchResults.map((r) => (
                    <button
                      key={r.videoId}
                      onClick={() => handlePickTrack(r)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12,
                        background: 'none', border: 'none',
                        borderRadius: 10, padding: '8px 10px',
                        cursor: 'pointer', textAlign: 'left', width: '100%',
                        transition: 'background 0.12s',
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.06)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                    >
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <img
                          src={r.thumbnail}
                          alt=""
                          style={{ width: 72, height: 48, borderRadius: 6, objectFit: 'cover', display: 'block' }}
                        />
                        {r.duration && (
                          <span style={{
                            position: 'absolute', bottom: 3, right: 3,
                            background: 'rgba(0,0,0,0.8)', color: '#fff',
                            fontSize: 9, padding: '1px 4px', borderRadius: 3,
                          }}>{r.duration}</span>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          color: '#fff', fontSize: 13, fontWeight: 600,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }}>{r.title}</div>
                        <div style={{ color: '#9ca3af', fontSize: 11, marginTop: 2 }}>{r.channel}</div>
                      </div>
                      <span style={{ color: '#ff0000', fontSize: 18, flexShrink: 0 }}>▶</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Empty state */}
              {!searching && searchResults.length === 0 && !searchQuery && (
                <div style={{ textAlign: 'center', padding: '32px 0', color: '#374151' }}>
                  <div style={{ fontSize: 40, marginBottom: 10 }}>🎵</div>
                  <div style={{ color: '#6b7280', fontSize: 13 }}>
                    Search for any song to start listening together
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── NOW PLAYING TAB ─────────────────────────────────────────── */}
          {tab === 'playing' && (
            <div style={{ display: 'grid', gap: 20 }}>
              {videoId ? (
                <>
                  {/* Track card */}
                  <div style={{
                    borderRadius: 16, overflow: 'hidden',
                    background: 'rgba(255,255,255,0.04)',
                  }}>
                    {/* Thumbnail */}
                    <div style={{ position: 'relative' }}>
                      <img
                        src={nowPlaying?.thumbnail || `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`}
                        alt=""
                        style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', display: 'block' }}
                      />
                      {/* Play overlay */}
                      <div style={{
                        position: 'absolute', inset: 0,
                        background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, transparent 60%)',
                      }} />
                    </div>

                    {/* Info + controls */}
                    <div style={{ padding: '14px 16px' }}>
                      <div style={{
                        color: '#fff', fontWeight: 700, fontSize: 15,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      }}>
                        {nowPlaying?.title || 'Loading…'}
                      </div>
                      <div style={{ color: '#9ca3af', fontSize: 12, marginTop: 3 }}>
                        {nowPlaying?.channel || 'YouTube'}
                      </div>

                      {roomState?.trackUri && (
                        <div style={{
                          display: 'inline-block', marginTop: 8,
                          background: 'rgba(255,0,0,0.15)', border: '1px solid rgba(255,0,0,0.3)',
                          color: '#ff4444', borderRadius: 4, padding: '2px 8px', fontSize: 10, fontWeight: 700,
                        }}>
                          IN SYNC
                        </div>
                      )}

                      {/* Seek bar */}
                      <div style={{ marginTop: 14 }}>
                        <input
                          type="range" min={0} max={duration || 1} step={500}
                          value={position}
                          onChange={handleSeek}
                          disabled={!playerReady}
                          style={{
                            width: '100%', accentColor: '#ff0000',
                            cursor: playerReady ? 'pointer' : 'default', height: 4,
                          }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                          <span style={{ color: '#6b7280', fontSize: 10 }}>{fmtMs(position)}</span>
                          <span style={{ color: '#6b7280', fontSize: 10 }}>{fmtMs(duration)}</span>
                        </div>
                      </div>

                      {/* Play / Pause */}
                      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
                        <button
                          onClick={handlePlayPause}
                          disabled={!playerReady}
                          style={{
                            background: playerReady ? '#ff0000' : 'rgba(255,0,0,0.25)',
                            border: 'none', borderRadius: '50%',
                            width: 56, height: 56,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            cursor: playerReady ? 'pointer' : 'not-allowed',
                            fontSize: 22, color: '#fff',
                            boxShadow: playerReady ? '0 4px 24px rgba(255,0,0,0.45)' : 'none',
                            transition: 'all 0.15s',
                          }}
                        >
                          {playerReady ? (isPlaying ? '⏸' : '▶') : '…'}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: '48px 0', color: '#374151' }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>🎵</div>
                  <div style={{ color: '#6b7280', fontSize: 13 }}>
                    Nothing playing yet — search for a song
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Bottom bar ────────────────────────────────────────────────── */}
        <div style={{
          padding: '10px 18px', borderTop: '1px solid rgba(255,255,255,0.05)',
          color: '#374151', fontSize: 10, textAlign: 'center', flexShrink: 0,
        }}>
          Sync via WebSocket · audio plays locally for each person
        </div>
      </div>
    </div>
  );
}
