import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Manages all music: socket events for a room.
 *
 * roomState shape: { trackUri, trackMeta, isPlaying, position, updatedAt, revision }
 *   position is in milliseconds (Spotify/YouTube units)
 *
 * remoteEvent: { type: 'sync'|'load'|'play'|'pause'|'seek', payload }
 *   consumed by MusicPlayer to drive the player
 *
 * readyFlag – optional boolean (default true). When false, the initial
 *   music:sync hydration is deferred until it becomes true. Use this in
 *   lobby context by passing `lobbyJoined` so the sync only fires after
 *   socket.lobbyRoomName is guaranteed to be set on the server.
 *
 * isLobby – when true the server broadcasts to ALL room members including the
 *   sender (io.to instead of socket.to). In that mode emitters suppress the
 *   server echo so MusicPlayer doesn't double-apply its own actions.
 */
export function useMusicSync(socket, readyFlag = true, isLobby = false) {
  const [roomState, setRoomState] = useState(null);
  const [remoteEvent, setRemoteEvent] = useState(null);
  const [syncInitialized, setSyncInitialized] = useState(false);

  const clearRemoteEvent = useCallback(() => setRemoteEvent(null), []);

  // Monotonically increasing revision from the server. Used to reject
  // out-of-order events (two concurrent users hitting play at the same ms).
  const revisionRef = useRef(0);

  // In lobby mode the server echoes our own actions back to us. Suppress
  // the remoteEvent (which would trigger a double-seek in MusicPlayer) while
  // still accepting the server's canonical updatedAt/revision into roomState.
  const suppressEchoRef = useRef(false);
  const suppressTimerRef = useRef(null);

  const markSuppressed = useCallback(() => {
    if (!isLobby) return;
    suppressEchoRef.current = true;
    clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => {
      suppressEchoRef.current = false;
    }, 700);
  }, [isLobby]);

  useEffect(() => {
    if (!socket || !readyFlag) return;

    // Reset revision tracking on each connect/readyFlag cycle.
    revisionRef.current = 0;

    let settled = false;
    const settle = (state) => {
      if (settled) return;
      settled = true;
      if (state && !state.error && state.trackUri) {
        revisionRef.current = state.revision || state.updatedAt || 0;
        setRoomState(state);
        setRemoteEvent({ type: 'sync', payload: state });
      }
      setSyncInitialized(true);
    };

    const timeout = setTimeout(() => settle(null), 5000);

    socket.emit('music:sync', null, (state) => {
      clearTimeout(timeout);
      settle(state);
    });

    const onLoad = ({ trackUri, trackMeta, revision, updatedAt }) => {
      const rev = revision || updatedAt || 0;
      if (trackUri) {
        setRoomState((prev) => ({
          ...(prev || {}),
          trackUri,
          trackMeta: trackMeta || null,
          isPlaying: false,
          position: 0,
          updatedAt: updatedAt || Date.now(),
          revision: rev,
        }));
      } else {
        setRoomState(null);
      }
      if (rev > revisionRef.current) revisionRef.current = rev;
      // Load events always fire remoteEvent — they initiate a new track.
      // Suppress only prevents double-seek for play/pause/seek echoes.
      setRemoteEvent({ type: 'load', payload: { trackUri: trackUri || null, trackMeta: trackMeta || null, revision: rev, updatedAt } });
    };

    const onPlay = ({ position, updatedAt, revision }) => {
      const rev = revision || updatedAt || 0;
      // Reject truly stale events (e.g. out-of-order network delivery).
      // Allow equal revision (same-ms server stamp is fine to apply).
      if (rev > 0 && rev < revisionRef.current) return;
      if (rev > revisionRef.current) revisionRef.current = rev;
      setRoomState((prev) => prev ? { ...prev, isPlaying: true, position, updatedAt: updatedAt || Date.now(), revision: rev } : null);
      if (!suppressEchoRef.current) {
        setRemoteEvent({ type: 'play', payload: { position, updatedAt, revision: rev } });
      }
    };

    const onPause = ({ position, updatedAt, revision }) => {
      const rev = revision || updatedAt || 0;
      if (rev > 0 && rev < revisionRef.current) return;
      if (rev > revisionRef.current) revisionRef.current = rev;
      setRoomState((prev) => prev ? { ...prev, isPlaying: false, position, updatedAt: updatedAt || Date.now(), revision: rev } : null);
      if (!suppressEchoRef.current) {
        setRemoteEvent({ type: 'pause', payload: { position, updatedAt, revision: rev } });
      }
    };

    const onSeek = ({ position, updatedAt, revision }) => {
      const rev = revision || updatedAt || 0;
      if (rev > 0 && rev < revisionRef.current) return;
      if (rev > revisionRef.current) revisionRef.current = rev;
      setRoomState((prev) => prev ? { ...prev, position, updatedAt: updatedAt || Date.now(), revision: rev } : null);
      if (!suppressEchoRef.current) {
        setRemoteEvent({ type: 'seek', payload: { position, updatedAt, revision: rev } });
      }
    };

    socket.on('music:load', onLoad);
    socket.on('music:play', onPlay);
    socket.on('music:pause', onPause);
    socket.on('music:seek', onSeek);

    // Re-hydrate on socket reconnect while readyFlag is still true.
    // LobbyPage resets readyFlag on disconnect, so normally the outer
    // [socket, readyFlag] effect handles it. This covers the edge case where
    // the socket object reference is stable across a very brief drop.
    const onReconnect = () => {
      settled = false;
      revisionRef.current = 0;
      setSyncInitialized(false);
      const t2 = setTimeout(() => settle(null), 5000);
      socket.emit('music:sync', null, (state) => {
        clearTimeout(t2);
        settle(state);
      });
    };
    socket.on('connect', onReconnect);

    return () => {
      clearTimeout(timeout);
      clearTimeout(suppressTimerRef.current);
      socket.off('music:load', onLoad);
      socket.off('music:play', onPlay);
      socket.off('music:pause', onPause);
      socket.off('music:seek', onSeek);
      socket.off('connect', onReconnect);
      setSyncInitialized(false);
    };
  }, [socket, readyFlag]);

  // ── Emitters ────────────────────────────────────────────────────────────
  const emitLoad = useCallback((trackUri, trackMeta = null) => {
    socket?.emit('music:load', { trackUri, trackMeta });
    markSuppressed();
    setRoomState({ trackUri, trackMeta, isPlaying: false, position: 0, updatedAt: Date.now(), revision: revisionRef.current });
  }, [socket, markSuppressed]);

  const emitPlay = useCallback((position) => {
    socket?.emit('music:play', { position });
    markSuppressed();
    setRoomState((prev) => prev ? { ...prev, isPlaying: true, position, updatedAt: Date.now() } : null);
  }, [socket, markSuppressed]);

  const emitPause = useCallback((position) => {
    socket?.emit('music:pause', { position });
    markSuppressed();
    setRoomState((prev) => prev ? { ...prev, isPlaying: false, position } : null);
  }, [socket, markSuppressed]);

  const emitSeek = useCallback((position) => {
    socket?.emit('music:seek', { position });
    markSuppressed();
    setRoomState((prev) => prev ? { ...prev, position } : null);
  }, [socket, markSuppressed]);

  return { roomState, remoteEvent, clearRemoteEvent, emitLoad, emitPlay, emitPause, emitSeek, syncInitialized };
}
