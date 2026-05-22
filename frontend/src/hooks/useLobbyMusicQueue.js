import { useCallback, useEffect, useState } from 'react';

/**
 * Manages the shared lobby jukebox queue.
 *
 * Queue item shape:
 *   { id, videoId, title, channel, thumbnail, duration,
 *     addedBy, addedByName, votes, voters, addedAt }
 */
export function useLobbyMusicQueue(socket) {
  const [queue, setQueue] = useState([]);
  const [queueError, setQueueError] = useState(null);

  useEffect(() => {
    if (!socket) return;

    // Hydrate queue state on mount
    socket.emit('lobby:music:queue:state', null, (res) => {
      if (res?.queue) setQueue(res.queue);
    });

    const onUpdated = ({ queue: next }) => {
      setQueue(next || []);
    };

    socket.on('lobby:music:queue:updated', onUpdated);
    return () => {
      socket.off('lobby:music:queue:updated', onUpdated);
    };
  }, [socket]);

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
