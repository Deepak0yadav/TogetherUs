import { useEffect, useRef, useCallback, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';
import { SOCKET_ORIGIN } from '../lib/runtimeConfig';

export function useLobbySocket({
  onSnapshot,
  onUserJoined,
  onUserMoved,
  onUserLeft,
  onInviteReceived,
  onInviteAccepted,
  onInviteDeclined,
  onInviteExpired,
  onInviteBlocked,
  onTrialRoomStarted,
  onProfileLikeUpdated,
}) {
  const token = useAuthStore((s) => s.token);
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);

  // Keep callbacks in a ref so socket listeners never close over stale values.
  const cbRef = useRef({});
  useEffect(() => {
    cbRef.current = {
      onSnapshot,
      onUserJoined,
      onUserMoved,
      onUserLeft,
      onInviteReceived,
      onInviteAccepted,
      onInviteDeclined,
      onInviteExpired,
      onInviteBlocked,
      onTrialRoomStarted,
      onProfileLikeUpdated,
    };
  });

  useEffect(() => {
    if (!token) return;

    const socket = io(SOCKET_ORIGIN || window.location.origin, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket'],
    });

    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('lobby:snapshot', ({ users }) => {
      try { console.debug && console.debug('socket:lobby:snapshot', (users || []).map(u => u.userId)); } catch { }
      cbRef.current.onSnapshot?.(users);
    });
    socket.on('lobby:user_joined', (data) => {
      try { console.debug && console.debug('socket:lobby:user_joined', data?.userId); } catch { }
      cbRef.current.onUserJoined?.(data);
    });
    socket.on('lobby:user_moved', (data) => {
      try { console.debug && console.debug('socket:lobby:user_moved', data?.userId); } catch { }
      cbRef.current.onUserMoved?.(data);
    });
    socket.on('lobby:user_left', ({ userId }) => {
      try { console.debug && console.debug('socket:lobby:user_left', userId); } catch { }
      cbRef.current.onUserLeft?.(userId);
    });
    socket.on('lobby:invite_received', (data) => cbRef.current.onInviteReceived?.(data));
    socket.on('lobby:invite_accepted', ({ roomId }) => cbRef.current.onInviteAccepted?.(roomId));
    socket.on('lobby:invite_declined', ({ roomId }) => cbRef.current.onInviteDeclined?.(roomId));
    socket.on('lobby:invite_expired', ({ roomId }) => cbRef.current.onInviteExpired?.(roomId));
    socket.on('invite_blocked', (payload) => cbRef.current.onInviteBlocked?.(payload));
    socket.on('lobby:trial_room_started', ({ roomId }) => cbRef.current.onTrialRoomStarted?.(roomId));
    socket.on('lobby:profile_like_updated', (data) => cbRef.current.onProfileLikeUpdated?.(data));

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [token]);

  const joinLobby = useCallback(({ avatarId, x, y, lobbyId } = {}) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:join', { avatarId, x, y, lobbyId }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  const leaveLobby = useCallback(() => {
    socketRef.current?.emit('lobby:leave');
  }, []);

  const sendMove = useCallback(({ x, y, direction }) => {
    socketRef.current?.emit('lobby:move', { x, y, direction });
  }, []);

  const sendHeartbeat = useCallback(() => {
    socketRef.current?.emit('lobby:heartbeat');
  }, []);

  const getProfile = useCallback((targetUserId) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:get_profile', { targetUserId }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res.profile);
      });
    });
  }, []);

  const sendInvite = useCallback((toUserId) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:invite', { toUserId }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  const respondToInvite = useCallback((roomId, accept) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:invite_respond', { roomId, accept }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  const blockInviteSender = useCallback((roomId, senderId) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:invite_block', { roomId, senderId }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  // On-demand snapshot: mirrors room:positions for periodic lobby recovery
  const getLobbyPositions = useCallback(() => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:positions', {}, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res?.users || []);
      });
    });
  }, []);

  return {
    connected,
    joinLobby,
    leaveLobby,
    sendMove,
    sendHeartbeat,
    getProfile,
    sendInvite,
    respondToInvite,
    blockInviteSender,
    getLobbyPositions,
    socket: socketRef.current,
  };
}
