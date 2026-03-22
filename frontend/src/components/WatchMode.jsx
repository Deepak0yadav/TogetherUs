import { useCallback, useEffect, useRef, useState } from 'react';
import { createSession } from '../api/client';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4001';

// ─── YouTube IFrame API loader (shared singleton) ──────────────────────────
let _ytState = 'idle';
let _ytCbs = [];
function loadYouTubeAPI(cb) {
  if (_ytState === 'ready' && window.YT?.Player) { cb(); return; }
  _ytCbs.push(cb);
  if (_ytState === 'loading') return;
  _ytState = 'loading';
  window.onYouTubeIframeAPIReady = () => { _ytState = 'ready'; _ytCbs.forEach((f) => f()); _ytCbs = []; };
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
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
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

// ─── YouTubeWatchPlayer ────────────────────────────────────────────────────
function YouTubeWatchPlayer({ socket }) {
  const divRef = useRef(null);
  const ytRef = useRef(null);
  const [ytReady, setYtReady] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasVideo, setHasVideo] = useState(false);
  const suppressRef = useRef(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [nowPlaying, setNowPlaying] = useState(null); // { title, thumbnail, channel }

  // Load YT API
  useEffect(() => { loadYouTubeAPI(() => setYtReady(true)); }, []);

  // Create player
  useEffect(() => {
    if (!ytReady || !divRef.current || ytRef.current) return;
    ytRef.current = new window.YT.Player(divRef.current, {
      height: '100%', width: '100%', videoId: '',
      playerVars: { controls: 0, disablekb: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady() {},
        onStateChange(e) {
          const { PLAYING, PAUSED, ENDED } = window.YT.PlayerState;
          if (e.data === PLAYING) { setPlaying(true); setDuration(ytRef.current?.getDuration() || 0); }
          else if (e.data === PAUSED || e.data === ENDED) setPlaying(false);
        },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytReady]);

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

  // Socket events
  useEffect(() => {
    if (!socket) return;
    socket.emit('watch:sync', null, (state) => {
      if (!state?.url) return;
      const id = parseYouTubeId(state.url);
      if (!id || !ytRef.current) return;
      ytRef.current.loadVideoById({ videoId: id, startSeconds: state.time || 0 });
      if (!state.playing) ytRef.current.pauseVideo();
      setHasVideo(true);
    });

    const onLoad = ({ url }) => {
      const id = parseYouTubeId(url);
      if (!id || !ytRef.current) return;
      ytRef.current.loadVideoById({ videoId: id, startSeconds: 0 });
      ytRef.current.pauseVideo();
      setHasVideo(true);
    };
    const onPlay = ({ time }) => {
      if (suppressRef.current) return;
      ytRef.current?.seekTo?.(time, true);
      ytRef.current?.playVideo?.();
    };
    const onPause = ({ time }) => {
      if (suppressRef.current) return;
      ytRef.current?.pauseVideo?.();
      ytRef.current?.seekTo?.(time, true);
    };
    const onSeek = ({ time }) => {
      if (suppressRef.current) return;
      ytRef.current?.seekTo?.(time, true);
    };

    socket.on('watch:load', onLoad);
    socket.on('watch:play', onPlay);
    socket.on('watch:pause', onPause);
    socket.on('watch:seek', onSeek);
    return () => {
      socket.off('watch:load', onLoad);
      socket.off('watch:play', onPlay);
      socket.off('watch:pause', onPause);
      socket.off('watch:seek', onSeek);
    };
  }, [socket]);

  function suppress(ms = 250) {
    suppressRef.current = true;
    setTimeout(() => { suppressRef.current = false; }, ms);
  }

  function loadVideoById(id, meta) {
    const url = `https://www.youtube.com/watch?v=${id}`;
    socket?.emit('watch:load', { url });
    ytRef.current?.loadVideoById({ videoId: id, startSeconds: 0 });
    ytRef.current?.pauseVideo();
    setHasVideo(true);
    if (meta) setNowPlaying(meta);
  }

  function handleLoad() {
    const id = parseYouTubeId(urlInput);
    if (!id) { setUrlError('Invalid YouTube URL or video ID'); return; }
    setUrlError('');
    loadVideoById(id, null);
    setUrlInput('');
    setShowUrlInput(false);
  }

  async function handleSearch() {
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
  }

  function handlePickResult(r) {
    loadVideoById(r.videoId, { title: r.title, thumbnail: r.thumbnail, channel: r.channel });
    setSearchResults([]);
    setSearchQuery('');
  }

  function handlePlayPause() {
    if (!ytRef.current || !hasVideo) return;
    const time = ytRef.current.getCurrentTime?.() || 0;
    suppress();
    if (playing) {
      ytRef.current.pauseVideo();
      socket?.emit('watch:pause', { time });
    } else {
      ytRef.current.playVideo();
      socket?.emit('watch:play', { time });
    }
  }

  function handleSeekBar(e) {
    const time = parseFloat(e.target.value);
    suppress();
    ytRef.current?.seekTo?.(time, true);
    setCurrentTime(time);
    socket?.emit('watch:seek', { time });
  }

  function disablePhaser() { const s = window.__phaserGame?.scene?.getScene?.('RoomScene'); if (s?.input?.keyboard) s.input.keyboard.enabled = false; }
  function enablePhaser()  { const s = window.__phaserGame?.scene?.getScene?.('RoomScene'); if (s?.input?.keyboard) s.input.keyboard.enabled = true; }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {/* Player — proper 16:9 */}
      <div style={{ background: '#000', position: 'relative', paddingTop: '56.25%', borderRadius: 14, overflow: 'hidden', boxShadow: '0 8px 40px rgba(0,0,0,0.8)' }}>
        <div ref={divRef} style={{ position: 'absolute', inset: 0 }} />
        {!hasVideo && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', gap: 12 }}>
            <div style={{
              width: 64, height: 64, borderRadius: 16,
              background: 'linear-gradient(135deg, #ff0000, #cc0000)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 26, color: '#fff',
              boxShadow: '0 8px 32px rgba(255,0,0,0.35)',
            }}>▶</div>
            <span style={{ fontSize: 14, color: '#6b7280', fontWeight: 500 }}>Search or paste a link to start watching</span>
          </div>
        )}
        {hasVideo && nowPlaying && (
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0,
            background: 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 100%)',
            padding: '24px 14px 10px', pointerEvents: 'none',
          }}>
            <div style={{ color: '#f1f1f1', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {nowPlaying.title}
            </div>
            <div style={{ color: '#aaa', fontSize: 11, marginTop: 2 }}>{nowPlaying.channel}</div>
          </div>
        )}
      </div>

      {/* Seek bar + controls row */}
      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ color: '#6b7280', fontSize: 11, minWidth: 38, fontVariantNumeric: 'tabular-nums' }}>{fmtSec(currentTime)}</span>
          <input type="range" min={0} max={duration || 1} step={0.5} value={currentTime} onChange={handleSeekBar} disabled={!hasVideo}
            style={{ flex: 1, accentColor: '#ff0000', cursor: hasVideo ? 'pointer' : 'default', height: 4 }} />
          <span style={{ color: '#6b7280', fontSize: 11, minWidth: 38, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtSec(duration)}</span>
        </div>
        {/* Play / Pause centred */}
        <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 4 }}>
          <button onClick={handlePlayPause} disabled={!hasVideo} style={{
            background: hasVideo ? '#ff0000' : 'rgba(255,0,0,0.15)',
            border: 'none', borderRadius: '50%',
            width: 54, height: 54, display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: hasVideo ? 'pointer' : 'not-allowed', fontSize: 21, color: '#fff',
            boxShadow: hasVideo ? '0 4px 24px rgba(255,0,0,0.5)' : 'none', transition: 'all 0.15s',
          }}>
            {playing ? '⏸' : '▶'}
          </button>
        </div>
      </div>

      {/* ── YouTube Search bar ── */}
      <div style={{ display: 'flex', gap: 0 }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#aaa', fontSize: 14, pointerEvents: 'none' }}>🔍</span>
          <input
            type="text"
            placeholder="Search YouTube…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') handleSearch(); }}
            onFocus={(e) => { disablePhaser(); e.target.parentNode.style.borderColor = '#065fd4'; }}
            onBlur={(e) => { enablePhaser(); e.target.parentNode.style.borderColor = 'rgba(255,255,255,0.15)'; }}
            style={{
              width: '100%', boxSizing: 'border-box',
              background: '#121212',
              border: '1px solid rgba(255,255,255,0.15)',
              borderRight: 'none',
              borderRadius: '24px 0 0 24px',
              padding: '10px 14px 10px 36px',
              color: '#fff', fontSize: 13, outline: 'none',
              transition: 'border-color 0.15s',
            }}
          />
        </div>
        <button
          onClick={handleSearch}
          disabled={searching}
          style={{
            background: '#272727',
            border: '1px solid rgba(255,255,255,0.15)',
            borderLeft: 'none',
            borderRadius: '0 24px 24px 0',
            padding: '10px 18px', color: '#fff',
            fontSize: 15, cursor: searching ? 'not-allowed' : 'pointer',
            opacity: searching ? 0.6 : 1,
          }}
        >🔍</button>
      </div>
      {searchError && <div style={{ color: '#f87171', fontSize: 11, marginTop: -6 }}>{searchError}</div>}

      {/* Search results — YouTube style */}
      {searchResults.length > 0 && (
        <div style={{ display: 'grid', gap: 12, maxHeight: 320, overflowY: 'auto', paddingRight: 2 }}>
          {searchResults.map((r) => (
            <button
              key={r.videoId}
              onClick={() => handlePickResult(r)}
              style={{
                display: 'flex', gap: 10, background: 'none', border: 'none',
                borderRadius: 10, padding: '6px 8px',
                cursor: 'pointer', textAlign: 'left', width: '100%',
                transition: 'background 0.15s', alignItems: 'flex-start',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255,255,255,0.06)';
                e.currentTarget.querySelector('.wt-play-overlay').style.opacity = '1';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'none';
                e.currentTarget.querySelector('.wt-play-overlay').style.opacity = '0';
              }}
            >
              {/* Thumbnail 16:9 */}
              <div style={{ position: 'relative', flexShrink: 0, width: 140, borderRadius: 6, overflow: 'hidden' }}>
                <img src={r.thumbnail} alt="" style={{ width: 140, height: 79, objectFit: 'cover', display: 'block' }} />
                <div
                  className="wt-play-overlay"
                  style={{
                    position: 'absolute', inset: 0,
                    background: 'rgba(0,0,0,0.5)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    opacity: 0, transition: 'opacity 0.15s',
                  }}
                >
                  <div style={{
                    width: 32, height: 32, borderRadius: '50%',
                    background: 'rgba(255,0,0,0.9)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 13, color: '#fff', paddingLeft: 2,
                  }}>▶</div>
                </div>
                {r.duration && (
                  <span style={{
                    position: 'absolute', bottom: 3, right: 3,
                    background: 'rgba(0,0,0,0.85)', color: '#fff',
                    fontSize: 9, fontWeight: 700,
                    padding: '2px 4px', borderRadius: 3,
                  }}>{r.duration}</span>
                )}
              </div>
              {/* Info */}
              <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
                <div style={{
                  color: '#f1f1f1', fontSize: 12, fontWeight: 600, lineHeight: '1.4',
                  display: '-webkit-box', WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}>{r.title}</div>
                <div style={{ color: '#aaa', fontSize: 10, marginTop: 4, display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{
                    width: 14, height: 14, borderRadius: '50%',
                    background: 'linear-gradient(135deg, #ff0000, #cc0000)',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 7, color: '#fff', flexShrink: 0,
                  }}>▶</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.channel}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Search empty state */}
      {!searching && searchResults.length === 0 && !searchQuery && !hasVideo && (
        <div style={{ textAlign: 'center', padding: '16px 0', color: '#4b5563' }}>
          <div style={{ fontSize: 12 }}>Search for any YouTube video to watch together in sync</div>
        </div>
      )}

      {/* ── URL paste (small, collapsible) ── */}
      <div>
        <button
          onClick={() => setShowUrlInput((v) => !v)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: '#555', fontSize: 11, padding: 0, display: 'flex', alignItems: 'center', gap: 4,
          }}
        >
          <span style={{ fontSize: 10 }}>{showUrlInput ? '▲' : '▼'}</span>
          Paste a direct YouTube link instead
        </button>
        {showUrlInput && (
          <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
            <input
              type="text"
              placeholder="youtube.com/watch?v=… or video ID"
              value={urlInput}
              onChange={(e) => { setUrlInput(e.target.value); setUrlError(''); }}
              onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') handleLoad(); }}
              onFocus={disablePhaser} onBlur={enablePhaser}
              style={{
                flex: 1, background: 'rgba(255,255,255,0.05)',
                border: `1px solid ${urlError ? 'rgba(239,68,68,0.55)' : 'rgba(255,255,255,0.1)'}`,
                borderRadius: 8, padding: '8px 12px', color: '#e8e8f0', fontSize: 12, outline: 'none',
              }}
            />
            <button
              onClick={handleLoad}
              style={{
                background: '#333', border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 8, padding: '8px 14px',
                color: '#fff', fontWeight: 600, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap',
              }}
            >Load</button>
          </div>
        )}
        {urlError && <div style={{ color: '#f87171', fontSize: 11, marginTop: 4 }}>{urlError}</div>}
      </div>

      <div style={{ color: '#2d2d3d', fontSize: 11, textAlign: 'center' }}>
        Sync is command-only · each user streams from their own connection
      </div>
    </div>
  );
}
import {
  CONTROL_ACTIONS,
  WATCH_TOGETHER_EVENTS,
  emitControl,
  emitReady,
  grantControl,
  joinWatchTogetherRoom,
  leaveWatchTogetherRoom,
  requestControl,
} from '../api/watchTogether';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  zIndex: 500,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(0,0,0,0.88)',
  backdropFilter: 'blur(12px)',
};

const panelStyle = {
  background: '#0d0d1a',
  borderRadius: 20,
  padding: 0,
  width: '96%',
  maxWidth: 1100,
  maxHeight: '95vh',
  overflowY: 'auto',
  boxShadow: '0 24px 80px rgba(0,0,0,0.9), 0 0 0 1px rgba(124,58,237,0.2)',
  display: 'flex',
  flexDirection: 'column',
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
  if (action.type === CONTROL_ACTIONS.PLAY) return 'Play';
  if (action.type === CONTROL_ACTIONS.PAUSE) return 'Pause';
  return action.type;
}

function forwardControlToPage(action) {
  if (typeof window === 'undefined' || !action) return;
  window.dispatchEvent(new CustomEvent('together:watch-together-control', { detail: action }));
  window.postMessage(
    {
      source: 'together-watch-together',
      type: 'watch-together:control',
      action,
    },
    '*'
  );
}

function getNetflixWindowFeatures() {
  if (typeof window === 'undefined') {
    return 'popup=yes,width=1280,height=820';
  }

  const width = Math.min(1280, Math.max(960, window.screen.availWidth - 120));
  const height = Math.min(820, Math.max(720, window.screen.availHeight - 120));
  const left = Math.max(40, Math.round((window.screen.availWidth - width) / 2));
  const top = Math.max(40, Math.round((window.screen.availHeight - height) / 2));

  return [
    'popup=yes',
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
    'resizable=yes',
    'scrollbars=yes',
  ].join(',');
}

export default function WatchMode({ socket, roomId, onClose }) {
  const watchRoomId = `netflix:${roomId}`;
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
  const [pendingControlRequest, setPendingControlRequest] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [seekSeconds, setSeekSeconds] = useState('');
  const [lastActionLabel, setLastActionLabel] = useState(null);
  const [statusMessage, setStatusMessage] = useState('Join the room and open Netflix in a separate window to start watching together.');
  const [watchSource, setWatchSource] = useState('netflix');
  const [netflixOpened, setNetflixOpened] = useState(false);

  useEffect(() => {
    hasJoinedRef.current = hasJoined;
  }, [hasJoined]);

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
    [socket, watchRoomId]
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
    [socket, updateCachedRoomState]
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
      } catch (error) {
        console.error('[watch-together] queued ice error', error);
      }
    }
  }, []);

  const createPeerConnection = useCallback((receiveOnly = false) => {
    peerConnectionRef.current?.close();

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    if (receiveOnly) {
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });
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
        setStatusMessage('Receiving your partner\'s Netflix stream.');
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setStatusMessage('Watch together stream connected.');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setStatusMessage('Stream disconnected. Ask the sharer to start again.');
      }
    };

    peerConnectionRef.current = pc;
    return pc;
  }, [socket, watchRoomId]);

  const offerCurrentShare = useCallback(async () => {
    if (!socket || !localStreamRef.current) return;

    const pc = createPeerConnection(false);
    localStreamRef.current.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current));

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit(WATCH_TOGETHER_EVENTS.OFFER, { roomId: watchRoomId, data: pc.localDescription });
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
      setStatusMessage(response.isHost
        ? 'You are the host. Share your Netflix browser tab with audio to begin.'
        : 'Joined the Netflix room. Wait for your partner to share the tab.');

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
      setJoinError(error.message || 'Failed to join Netflix watch room.');
    }
  }, [hydrateFromCache, roomId, socket, syncRoleState, updateCachedRoomState, watchRoomId]);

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

    socket.on('connect', handleConnect);
    return () => {
      socket.off('connect', handleConnect);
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
      if (localStreamRef.current && socket.id && data.host === socket.id && (data.users || []).length > 1) {
        offerCurrentShare().catch((error) => {
          console.error('[watch-together] re-offer after room join failed', error);
        });
      }
    };

    const onUserJoined = (data) => {
      setUsers((prev) => {
        const next = prev.includes(data.userId) ? prev : [...prev, data.userId];
        updateCachedRoomState({ users: next, controllerId: data.controller || controllerId, hostId: hostId || null });
        return next;
      });
      if (data.controller) {
        setControllerId(data.controller);
        setIsController(Boolean(socket.id && data.controller === socket.id));
      }
      setAllReady(false);
      setLocalReady(false);
      setStatusMessage('Both users are here. Mark ready, then share the Netflix tab.');
      if (localStreamRef.current && isHost) {
        offerCurrentShare().catch((error) => {
          console.error('[watch-together] re-offer after user join failed', error);
        });
      }
    };

    const onUserLeft = (data) => {
      if (data.roomId !== watchRoomId) return;
      const nextUsers = users.filter((userId) => userId !== data.userId);
      syncRoleState(data.host || hostId, data.controller || controllerId, nextUsers);
      setPendingControlRequest((current) =>
        current?.requestFrom === data.userId ? null : current
      );
      setAllReady(false);
      setLocalReady(false);
      setStatusMessage('Your partner left the Netflix watch room.');
    };

    const onAllReady = (data) => {
      if (data.roomId !== watchRoomId) return;
      setAllReady(true);
      setLocalReady(false);
      setStatusMessage('Both users are ready. Start playback on Netflix.');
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
      setPendingControlRequest(null);
      setStatusMessage(data.controller === socket.id ? 'You now control playback.' : 'Playback control changed.');
    };

    const onControlRequestReceived = (data) => {
      if (data.roomId !== watchRoomId) return;
      setPendingControlRequest(data);
      setStatusMessage('Your partner requested playback control.');
    };

    const onOffer = async ({ data }) => {
      try {
        if (!data?.sdp) return;
        pendingIceCandidatesRef.current = [];
        const pc = createPeerConnection(true);
        await pc.setRemoteDescription(new RTCSessionDescription(data));
        await flushPendingIceCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit(WATCH_TOGETHER_EVENTS.ANSWER, { roomId: watchRoomId, data: pc.localDescription });
      } catch (error) {
        console.error('[watch-together] offer error', error);
        setJoinError('Failed to receive shared Netflix stream.');
      }
    };

    const onAnswer = async ({ data }) => {
      try {
        if (!data?.sdp || !peerConnectionRef.current) return;
        await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(data));
        await flushPendingIceCandidates();
      } catch (error) {
        console.error('[watch-together] answer error', error);
        setJoinError('Failed to connect the shared Netflix stream.');
      }
    };

    const onIceCandidate = async ({ data }) => {
      try {
        if (!data) return;
        if (!peerConnectionRef.current || !peerConnectionRef.current.remoteDescription) {
          pendingIceCandidatesRef.current.push(data);
          return;
        }
        await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(data));
      } catch (error) {
        console.error('[watch-together] ice error', error);
      }
    };

    socket.on(WATCH_TOGETHER_EVENTS.ROOM_JOINED, onRoomJoined);
    socket.on(WATCH_TOGETHER_EVENTS.USER_JOINED, onUserJoined);
    socket.on(WATCH_TOGETHER_EVENTS.USER_LEFT, onUserLeft);
    socket.on(WATCH_TOGETHER_EVENTS.ALL_READY, onAllReady);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL, onControl);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL_UPDATED, onControlUpdated);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL_REQUEST_RECEIVED, onControlRequestReceived);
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
      socket.off(WATCH_TOGETHER_EVENTS.CONTROL_REQUEST_RECEIVED, onControlRequestReceived);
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

  useEffect(() => () => {
    if (socket && hasJoinedRef.current) {
      leaveWatchTogetherRoom(socket, watchRoomId).catch(() => {});
      const cache = getWatchCache(socket);
      delete cache[watchRoomId];
    }
  }, [socket, watchRoomId]);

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
          video: {
            displaySurface: 'browser',
            frameRate: { ideal: 30, max: 60 },
          },
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
          preferCurrentTab: false,
          selfBrowserSurface: 'exclude',
          surfaceSwitching: 'include',
          monitorTypeSurfaces: 'exclude',
        });
      } catch {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      }

      destroyPeerConnection(true);
      localStreamRef.current = stream;
      setSharing(true);
      setStatusMessage('Sharing your Netflix tab. Your partner can watch now.');

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      stream.getVideoTracks()[0].onended = () => {
        destroyPeerConnection(true);
        setStatusMessage('Sharing stopped. Start again to resume watch together.');
      };
      await offerCurrentShare();
      return stream;
    } catch (error) {
      console.error('[watch-together] start share error', error);
      setJoinError('Screen sharing was cancelled or blocked.');
      setSharing(false);
      return null;
    }
  }, [destroyPeerConnection, offerCurrentShare]);

  const handleStopSharing = useCallback(() => {
    destroyPeerConnection(true);
    setStatusMessage('Sharing stopped. Start again if you want to continue Netflix together.');
  }, [destroyPeerConnection]);

  const handleOpenNetflixAndShare = useCallback(async () => {
    const netflixTab = window.open('https://www.netflix.com/browse', '_blank', 'noopener,noreferrer');
    if (!netflixTab) {
      setJoinError('Netflix tab could not be opened automatically. Allow pop-ups and try again.');
      return;
    }

    setNetflixOpened(true);
    setStatusMessage('Netflix opened in a normal tab. Sign in there, then come back and click Start Sharing Netflix Tab.');
  }, []);

  const handleStartNetflixTabShare = useCallback(async () => {
    setJoinError(null);
    setStatusMessage('In the picker, choose the Netflix browser tab and enable tab audio before sharing.');

    const stream = await startShareFromPicker();
    if (!stream) {
      return;
    }

    setStatusMessage('Sharing started. Keep Netflix in the shared tab and log in/play from that tab.');
  }, [startShareFromPicker]);

  const handleRequestControl = useCallback(async () => {
    if (!socket) return;
    const response = await requestControl(socket, watchRoomId);
    if (response?.error) {
      setJoinError(response.error);
      return;
    }
    setStatusMessage('Control request sent to the host.');
  }, [socket, watchRoomId]);

  const handleGrantControl = useCallback(async () => {
    if (!socket || !pendingControlRequest?.requestFrom) return;
    try {
      await grantControl(socket, watchRoomId, pendingControlRequest.requestFrom);
      setPendingControlRequest(null);
    } catch (error) {
      setJoinError(error.message || 'Failed to grant playback control.');
    }
  }, [pendingControlRequest, socket, watchRoomId]);

  const sendAction = useCallback(
    async (type, time) => {
      if (!socket) return;
      try {
        const action = { type };
        if (typeof time === 'number' && Number.isFinite(time)) {
          action.time = time;
        }
        await emitControl(socket, watchRoomId, action);
      } catch (error) {
        setJoinError(error.message || 'Failed to send playback control.');
      }
    },
    [socket, watchRoomId]
  );

  const handleClose = useCallback(() => {
    try {
      destroyPeerConnection(true);
      if (socket && hasJoined) {
        leaveWatchTogetherRoom(socket, watchRoomId).catch(() => {});
        const cache = getWatchCache(socket);
        delete cache[watchRoomId];
      }
      if (roomId && hasJoined) {
        const duration = Math.round((Date.now() - sessionStartedAt.current) / 1000);
        createSession(roomId, {
          type: 'watch_together',
          duration,
          metadata: {
            provider: 'netflix',
            room: watchRoomId,
            participantCount: users.length,
          },
        }).catch(() => {});
      }
    } catch (error) {
      console.error('[watch-together] close failed', error);
    } finally {
      onClose?.();
    }
  }, [destroyPeerConnection, hasJoined, onClose, roomId, socket, users.length, watchRoomId]);

  return (
    <div style={overlayStyle} onClick={(event) => event.target === event.currentTarget && handleClose()}>
      <div style={panelStyle}>

        {/* ── Cinematic header ─────────────────────────────────── */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(124,58,237,0.18) 0%, rgba(0,0,0,0) 60%)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          padding: '18px 24px 0',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 40, height: 40, borderRadius: 10,
                background: watchSource === 'netflix'
                  ? 'linear-gradient(135deg, #e50914, #b00710)'
                  : 'linear-gradient(135deg, #7c3aed, #5b21b6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 18, flexShrink: 0,
                boxShadow: watchSource === 'netflix'
                /*
            <button
              onClick={handleClose}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: 'none',
                color: '#9ca3af',
                borderRadius: 8,
                width: 32,
                height: 32,
                cursor: 'pointer',
                fontSize: 16,
                marginLeft: 8,
              }}
              aria-label="Close movie overlay"
            >
              ✕
            </button>
                */
                  ? '0 4px 16px rgba(229,9,20,0.4)'
                  : '0 4px 16px rgba(124,58,237,0.4)',
                transition: 'all 0.3s',
              }}>
                {watchSource === 'netflix' ? '🎬' : '▶'}
              </div>
              <div>
                <h3 style={{ color: '#f1f1f1', fontSize: 18, fontWeight: 700, margin: 0, letterSpacing: '-0.3px' }}>
                  Watch Together
                </h3>
                <p style={{ color: '#6b7280', fontSize: 12, margin: '3px 0 0' }}>
                  {watchSource === 'netflix'
                    ? 'Share your Netflix tab with audio and sync playback'
                    : 'Search or paste a YouTube link — watch in perfect sync'}
                </p>
              </div>
            </div>
            <button
              onClick={handleClose}
              style={{
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.1)',
                color: '#6b7280', borderRadius: 8,
                width: 32, height: 32,
                cursor: 'pointer', fontSize: 14, flexShrink: 0,
                transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; e.currentTarget.style.color = '#fff'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = '#6b7280'; }}
            >✕</button>
          </div>

          {/* ── Source tabs ──────────────────────────────────────── */}
          <div style={{ display: 'flex', gap: 0, marginTop: 16 }}>
            {[
              { key: 'netflix', label: 'Netflix', icon: '🎬', color: '#e50914' },
              { key: 'youtube', label: 'YouTube', icon: '▶', color: '#ff0000' },
            ].map(({ key, label, icon, color }) => (
              <button key={key} onClick={() => setWatchSource(key)} style={{
                background: 'none',
                border: 'none',
                borderBottom: watchSource === key ? `2px solid ${color}` : '2px solid transparent',
                color: watchSource === key ? '#fff' : '#6b7280',
                padding: '10px 20px',
                fontSize: 13, fontWeight: watchSource === key ? 700 : 500,
                cursor: 'pointer', transition: 'all 0.15s',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <span style={{ fontSize: 13 }}>{icon}</span> {label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Body ─────────────────────────────────────────────── */}
        <div style={{ padding: '20px 24px 24px', flex: 1 }}>

        {watchSource === 'netflix' && <>
        {joinError && (
          <div style={{
            background: 'rgba(239,68,68,0.12)',
            border: '1px solid rgba(239,68,68,0.28)',
            color: '#f87171',
            borderRadius: 10,
            padding: '10px 14px',
            fontSize: 13,
          }}>
            {joinError}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: 18 }}>
          <div style={{ background: 'rgba(8,10,20,0.92)', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', padding: 14 }}>
            <div style={{
              minHeight: 420,
              borderRadius: 12,
              overflow: 'hidden',
              background: '#05070d',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}>
              {sharing ? (
                <video ref={localVideoRef} autoPlay muted playsInline style={{ width: '100%', maxHeight: 520, background: '#000' }} />
              ) : remoteStream ? (
                <video ref={remoteVideoRef} autoPlay playsInline style={{ width: '100%', maxHeight: 520, background: '#000' }} />
              ) : (
                <div style={{ padding: 24, textAlign: 'center' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>N</div>
                    <div style={{ color: '#e8e8f0', fontSize: 16, fontWeight: 600 }}>Netflix room is ready</div>
                    <div style={{ color: '#6b7280', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
                      {isHost
                      ? 'Open Netflix in a normal tab, sign in there, then share that Netflix tab with tab audio.'
                      : 'Waiting for the host to share the Netflix window.'}
                    </div>
                  </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
              {isHost && !sharing && (
                <button
                  onClick={handleOpenNetflixAndShare}
                  style={{
                    background: 'rgba(124,58,237,0.22)',
                    color: '#fff',
                    border: '1px solid rgba(124,58,237,0.45)',
                    borderRadius: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Open Netflix Tab
                </button>
              )}
              {isHost && !sharing && (
                <button
                  onClick={handleStartNetflixTabShare}
                  style={{
                    background: '#7c3aed',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                    opacity: netflixOpened ? 1 : 0.92,
                  }}
                >
                  Start Sharing Netflix Tab
                </button>
              )}
              {isHost && sharing && (
                <button
                  onClick={handleStopSharing}
                  style={{
                    background: 'rgba(239,68,68,0.2)',
                    color: '#f87171',
                    border: '1px solid rgba(239,68,68,0.3)',
                    borderRadius: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Stop Sharing
                </button>
              )}
              <button
                onClick={handleReady}
                disabled={!hasJoined || users.length < 2 || localReady || allReady}
                style={{
                  background: !hasJoined || users.length < 2 || localReady || allReady ? 'rgba(20,184,166,0.18)' : '#14b8a6',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '10px 16px',
                  cursor: !hasJoined || users.length < 2 || localReady || allReady ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                }}
              >
                {allReady ? 'Everyone Ready' : localReady ? 'Ready Sent' : 'Mark Ready'}
              </button>
              {!isController && hasJoined && (
                <button
                  onClick={handleRequestControl}
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    color: '#e8e8f0',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Request Control
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#e8e8f0', fontSize: 14, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12 }}>📡</span> Room Status
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {[
                  { label: 'Users', value: `${users.length} / 2` },
                  { label: 'Host', value: isHost ? 'You' : hostId ? 'Partner' : '—' },
                  { label: 'Controller', value: isController ? 'You' : controllerId ? 'Partner' : '—' },
                  { label: 'Ready', value: allReady ? '✅ Synced' : localReady ? '⏳ Waiting' : users.length < 2 ? 'Waiting for partner' : 'Not ready' },
                ].map(({ label, value }) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: '#6b7280' }}>{label}</span>
                    <span style={{ color: '#e8e8f0', fontWeight: 600 }}>{value}</span>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 12, padding: '8px 10px', background: 'rgba(255,255,255,0.04)', borderRadius: 8, color: '#9ca3af', fontSize: 11, lineHeight: 1.6 }}>
                {statusMessage}
              </div>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#e8e8f0', fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Playback Control</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <button
                  onClick={() => sendAction(CONTROL_ACTIONS.PLAY)}
                  disabled={!isController}
                  style={{
                    background: isController ? '#7c3aed' : 'rgba(124,58,237,0.2)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '9px 14px',
                    cursor: isController ? 'pointer' : 'not-allowed',
                    fontWeight: 600,
                  }}
                >
                  Play
                </button>
                <button
                  onClick={() => sendAction(CONTROL_ACTIONS.PAUSE)}
                  disabled={!isController}
                  style={{
                    background: isController ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)',
                    color: '#e8e8f0',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 10,
                    padding: '9px 14px',
                    cursor: isController ? 'pointer' : 'not-allowed',
                    fontWeight: 600,
                  }}
                >
                  Pause
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  min="0"
                  placeholder="Seek seconds"
                  value={seekSeconds}
                  onChange={(event) => setSeekSeconds(event.target.value)}
                  style={{
                    flex: 1,
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 10,
                    padding: '10px 12px',
                    color: '#e8e8f0',
                    fontSize: 13,
                    outline: 'none',
                  }}
                />
                <button
                  onClick={() => {
                    const seconds = Number(seekSeconds);
                    if (Number.isFinite(seconds) && seconds >= 0) {
                      sendAction(CONTROL_ACTIONS.SEEK, seconds);
                    }
                  }}
                  disabled={!isController || seekSeconds === ''}
                  style={{
                    background: isController && seekSeconds !== '' ? '#14b8a6' : 'rgba(20,184,166,0.2)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 14px',
                    cursor: isController && seekSeconds !== '' ? 'pointer' : 'not-allowed',
                    fontWeight: 600,
                  }}
                >
                  Seek
                </button>
              </div>
              <div style={{ marginTop: 10, color: '#9ca3af', fontSize: 12, lineHeight: 1.6 }}>
                {lastActionLabel ? `Last command: ${lastActionLabel}` : 'Incoming play/pause/seek commands are forwarded to the page for the Netflix automation bridge.'}
              </div>
            </div>

            {isHost && pendingControlRequest && (
              <div style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.24)', borderRadius: 14, padding: 14 }}>
                <div style={{ color: '#fbbf24', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Control Request</div>
                <div style={{ color: '#fde68a', fontSize: 13, marginBottom: 10 }}>
                  Your partner requested playback control.
                </div>
                <button
                  onClick={handleGrantControl}
                  style={{
                    background: '#f59e0b',
                    color: '#111827',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 14px',
                    cursor: 'pointer',
                    fontWeight: 700,
                  }}
                >
                  Grant Control
                </button>
              </div>
            )}

            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#e8e8f0', fontSize: 15, fontWeight: 600, marginBottom: 8 }}>How To Use</div>
              <div style={{ color: '#9ca3af', fontSize: 12, lineHeight: 1.7 }}>
                1. Both users enter the movie zone and open this panel.
                <br />
                2. Host clicks <strong>Open Netflix And Share</strong>.
                <br />
                3. The browser opens Netflix in a separate window and shows the share picker.
                <br />
                4. In the share picker, select the Netflix window and include tab audio.
                <br />
                5. Both users press <strong>Mark Ready</strong>.
                <br />
                6. The current controller uses Play, Pause, and Seek here. Incoming commands are also emitted to the page as <code>together:watch-together-control</code>.
              </div>
            </div>
          </div>
        </div>
        </>}

        {watchSource === 'youtube' && <YouTubeWatchPlayer socket={socket} />}
        </div>{/* body */}
      </div>{/* panel */}
    </div>
  );
}
