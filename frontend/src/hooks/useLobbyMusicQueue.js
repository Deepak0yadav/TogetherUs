import { useCallback, useEffect, useState } from 'react';

/**
 * Manages the shared lobby jukebox queue.
 *
 * Queue item shape:
 *   { id, videoId, title, channel, thumbnail, duration,
 *     addedBy, addedByName, votes, voters, addedAt }
 */
export function useLobbyMusicQueue(socket, lobbyJoined = false) {
  const [queue, setQueue] = useState([]);
  const [queueError, setQueueError] = useState(null);

  useEffect(() => {
    if (!socket) return;
    // Always listen for real-time updates regardless of join state
    const onUpdated = ({ queue: next }) => setQueue(next || []);
    socket.on('lobby:music:queue:updated', onUpdated);
    return () => socket.off('lobby:music:queue:updated', onUpdated);
  }, [socket]);

  useEffect(() => {
    // Wait for lobby:join ACK before fetching — socket.roomId is not set until then,
    // so calling queue:state earlier always returns an empty queue from the server.
    if (!socket || !lobbyJoined) return;
    socket.emit('lobby:music:queue:state', null, (res) => {
      if (Array.isArray(res?.queue)) setQueue(res.queue);
    });
  }, [socket, lobbyJoined]);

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

  const clearQueueError = useCallback(() => setQueueError(null), []);

  return { queue, queueError, addToQueue, upvote, clearQueueError };
}
