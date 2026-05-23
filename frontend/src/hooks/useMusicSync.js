import { useCallback, useEffect, useState } from 'react';

/**
 * Manages all music: socket events for a room.
 *
 * roomState shape: { trackUri, trackMeta, isPlaying, position, updatedAt }
 *   position is in milliseconds (Spotify units)
 *
 * remoteEvent: { type: 'sync'|'load'|'play'|'pause'|'seek', payload }
 *   consumed by MusicPlayer to drive the Spotify player
 */
export function useMusicSync(socket) {
  const [roomState, setRoomState] = useState(null);
  const [remoteEvent, setRemoteEvent] = useState(null);
  const [syncInitialized, setSyncInitialized] = useState(false);

  const clearRemoteEvent = useCallback(() => setRemoteEvent(null), []);

  useEffect(() => {
    if (!socket) return;

    // Hydrate on mount — catch up if a track is already playing
    socket.emit('music:sync', null, (state) => {
      if (state) {
        setRoomState(state);
        setRemoteEvent({ type: 'sync', payload: state });
      }
      setSyncInitialized(true);
    });

    const onLoad = ({ trackUri, trackMeta }) => {
      try { console.debug && console.debug('music:load', trackUri); } catch {}
      setRoomState((prev) => ({ ...(prev || {}), trackUri, trackMeta: trackMeta || null, isPlaying: false, position: 0 }));
      setRemoteEvent({ type: 'load', payload: { trackUri, trackMeta: trackMeta || null } });
    };

    const onPlay = ({ position, updatedAt }) => {
      try { console.debug && console.debug('music:play', position, updatedAt); } catch {}
      setRoomState((prev) => prev ? { ...prev, isPlaying: true, position, updatedAt } : null);
      setRemoteEvent({ type: 'play', payload: { position, updatedAt } });
    };

    const onPause = ({ position }) => {
      try { console.debug && console.debug('music:pause', position); } catch {}
      setRoomState((prev) => prev ? { ...prev, isPlaying: false, position } : null);
      setRemoteEvent({ type: 'pause', payload: { position } });
    };

    const onSeek = ({ position }) => {
      try { console.debug && console.debug('music:seek', position); } catch {}
      setRoomState((prev) => prev ? { ...prev, position } : null);
      setRemoteEvent({ type: 'seek', payload: { position } });
    };

    socket.on('music:load', onLoad);
    socket.on('music:play', onPlay);
    socket.on('music:pause', onPause);
    socket.on('music:seek', onSeek);

    return () => {
      socket.off('music:load', onLoad);
      socket.off('music:play', onPlay);
      socket.off('music:pause', onPause);
      socket.off('music:seek', onSeek);
      setSyncInitialized(false);
    };
  }, [socket]);

  // ── Emitters ────────────────────────────────────────────────────────────
  const emitLoad = useCallback((trackUri, trackMeta = null) => {
    socket?.emit('music:load', { trackUri, trackMeta });
    // Sender is excluded from the broadcast, so update local state here
    setRoomState({ trackUri, trackMeta, isPlaying: false, position: 0, updatedAt: Date.now() });
  }, [socket]);

  const emitPlay = useCallback((position) => {
    socket?.emit('music:play', { position });
    setRoomState((prev) => prev ? { ...prev, isPlaying: true, position, updatedAt: Date.now() } : null);
  }, [socket]);

  const emitPause = useCallback((position) => {
    socket?.emit('music:pause', { position });
    setRoomState((prev) => prev ? { ...prev, isPlaying: false, position } : null);
  }, [socket]);

  const emitSeek = useCallback((position) => {
    socket?.emit('music:seek', { position });
    setRoomState((prev) => prev ? { ...prev, position } : null);
  }, [socket]);

  return { roomState, remoteEvent, clearRemoteEvent, emitLoad, emitPlay, emitPause, emitSeek, syncInitialized };
}
