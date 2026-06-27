import { useCallback, useEffect, useState } from 'react';

/**
 * Manages the shared lobby jukebox queue.
 *
 * Queue item shape:
 *   { id, videoId, title, channel, thumbnail, duration,
 *     addedBy, addedByName, votes, voters, addedAt }
 *
 * skipVotes shape:
 *   { trackUri, votes, voters, needed, totalCount }
 */
export function useLobbyMusicQueue(socket, lobbyJoined = false) {
  const [queue, setQueue] = useState([]);
  const [queueError, setQueueError] = useState(null);
  const [skipVotes, setSkipVotes] = useState({ trackUri: null, votes: 0, voters: [], needed: 1, totalCount: 1 });

  useEffect(() => {
    if (!socket) return;
    const onUpdated = ({ queue: next }) => setQueue(next || []);
    socket.on('lobby:music:queue:updated', onUpdated);
    return () => socket.off('lobby:music:queue:updated', onUpdated);
  }, [socket]);

  useEffect(() => {
    if (!socket) return;
    const onSkipUpdated = (data) => setSkipVotes(data);
    socket.on('lobby:music:skip:updated', onSkipUpdated);
    return () => socket.off('lobby:music:skip:updated', onSkipUpdated);
  }, [socket]);

  // Reset skip votes when a new track loads
  useEffect(() => {
    if (!socket) return;
    const onLoad = ({ trackUri }) => {
      setSkipVotes((prev) => {
        if (!trackUri || trackUri !== prev.trackUri) {
          return { trackUri: trackUri || null, votes: 0, voters: [], needed: prev.needed, totalCount: prev.totalCount };
        }
        return prev;
      });
    };
    socket.on('music:load', onLoad);
    return () => socket.off('music:load', onLoad);
  }, [socket]);

  useEffect(() => {
    if (!socket || !lobbyJoined) return;
    socket.emit('lobby:music:queue:state', null, (res) => {
      if (Array.isArray(res?.queue)) setQueue(res.queue);
    });
    socket.emit('lobby:music:skip:state', null, (res) => {
      if (res && !res.error) setSkipVotes(res);
    });
  }, [socket, lobbyJoined]);

  // Re-hydrate queue and skip state after socket reconnects while still in lobby.
  // LobbyPage resets lobbyJoined to false on disconnect and back to true after
  // rejoin, which already re-triggers the effect above. This listener covers the
  // edge case where the socket reference is stable but the underlying connection
  // was briefly dropped and restored within a single render cycle.
  useEffect(() => {
    if (!socket || !lobbyJoined) return;
    const onReconnect = () => {
      socket.emit('lobby:music:queue:state', null, (res) => {
        if (Array.isArray(res?.queue)) setQueue(res.queue);
      });
      socket.emit('lobby:music:skip:state', null, (res) => {
        if (res && !res.error) setSkipVotes(res);
      });
    };
    socket.on('connect', onReconnect);
    return () => socket.off('connect', onReconnect);
  }, [socket, lobbyJoined]);

  // Optimistically removes itemId from local state immediately so the auto-play
  // effect in LobbyPage doesn't see a stale non-empty queue in the window between
  // the emit and the server's queue:updated broadcast arriving back.
  const popFromQueue = useCallback(
    (itemId) => {
      if (!socket) return;
      setQueue((prev) => prev.filter((item) => item.id !== itemId));
      socket.emit('lobby:music:queue:pop', { itemId }, (res) => {
        if (res?.queue) setQueue(res.queue);
      });
    },
    [socket],
  );

  const addToQueue = useCallback(
    (song) => {
      if (!socket) return;
      setQueueError(null);
      socket.emit('lobby:music:queue:add', { song }, (res) => {
        if (res?.error) {
          setQueueError(res.error);
        } else if (res?.queue) {
          setQueue(res.queue);
        }
      });
    },
    [socket],
  );

  const upvote = useCallback(
    (itemId) => {
      if (!socket) return;
      socket.emit('lobby:music:queue:upvote', { itemId }, (res) => {
        if (res?.queue) setQueue(res.queue);
        if (res?.error && !res?.alreadyVoted) setQueueError(res.error);
      });
    },
    [socket],
  );

  const voteSkip = useCallback(() => {
    if (!socket) return;
    socket.emit('lobby:music:skip:vote', null, (res) => {
      if (res?.error && !res?.alreadyVoted) setQueueError(res.error);
    });
  }, [socket]);

  const clearQueueError = useCallback(() => setQueueError(null), []);

  return { queue, queueError, addToQueue, popFromQueue, upvote, voteSkip, skipVotes, clearQueueError };
}
