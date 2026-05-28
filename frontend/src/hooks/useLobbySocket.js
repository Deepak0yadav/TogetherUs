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
  onInviteFailed,
  onPrivateRoomJoinFailed,
  onProfileLikeUpdated,
  onDirectoryUpdate,
  // DM consent callbacks
  onDmRequestReceived,
  onDmRequestAccepted,
  onDmRequestDeclined,
  onDmRequestBlocked,
  onDmBlocked,
  onDmReceived,
  onPairsCountUpdated,
}) {
  const token = useAuthStore((s) => s.token);
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const lastInviteRef = useRef({ roomId: null, at: 0 });
  const lastJoinRef = useRef({ roomId: null, at: 0 });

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
      onInviteFailed,
      onPrivateRoomJoinFailed,
      onProfileLikeUpdated,
      onDirectoryUpdate,
      onDmRequestReceived,
      onDmRequestAccepted,
      onDmRequestDeclined,
      onDmRequestBlocked,
      onDmBlocked,
      onDmReceived,
      onPairsCountUpdated,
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
    const onInvite = (data, ack) => {
      const roomId = data?.roomId || null;
      const now = Date.now();
      const isDuplicate = roomId
        && lastInviteRef.current.roomId === roomId
        && now - lastInviteRef.current.at < 1200;

      if (typeof ack === 'function') ack({ ok: true, roomId, receivedAt: now });
      if (isDuplicate) return;

      lastInviteRef.current = { roomId, at: now };
      try { console.debug && console.debug('socket:invite_received', data); } catch { }
      cbRef.current.onInviteReceived?.(data);
    };

    const onJoinPrivateRoom = ({ roomId, roomUrl, spawnData }) => {
      const now = Date.now();
      const isDuplicate = roomId
        && lastJoinRef.current.roomId === roomId
        && now - lastJoinRef.current.at < 1200;
      if (isDuplicate) return;

      lastJoinRef.current = { roomId, at: now };
      if (spawnData && typeof spawnData === 'object') {
        try {
          if (spawnData.position) {
            sessionStorage.setItem('lobbyInviteSpawn', JSON.stringify({ position: spawnData.position }));
          }
          if (spawnData.character) {
            sessionStorage.setItem('lobbyInviteCharacter', JSON.stringify(spawnData.character));
          }
        } catch { }
      }
      try { console.debug && console.debug('socket:join_private_room', { roomId, roomUrl, spawnData }); } catch { }
      cbRef.current.onTrialRoomStarted?.(roomId, roomUrl, spawnData);
    };

    socket.on('lobby:invite_received', onInvite);
    socket.on('room_invite', onInvite);
    socket.on('lobby:invite_accepted', ({ roomId }) => cbRef.current.onInviteAccepted?.(roomId));
    socket.on('lobby:invite_declined', ({ roomId }) => cbRef.current.onInviteDeclined?.(roomId));
    socket.on('lobby:invite_expired', ({ roomId }) => cbRef.current.onInviteExpired?.(roomId));
    socket.on('invite_blocked', (payload) => cbRef.current.onInviteBlocked?.(payload));
    socket.on('lobby:trial_room_started', ({ roomId, roomUrl, spawnData }) => onJoinPrivateRoom({ roomId, roomUrl, spawnData }));
    socket.on('join_private_room', ({ roomId, roomUrl, spawnData }) => onJoinPrivateRoom({ roomId, roomUrl, spawnData }));
    socket.on('invite_failed', (payload) => cbRef.current.onInviteFailed?.(payload));
    socket.on('lobby:invite_failed', (payload) => cbRef.current.onInviteFailed?.(payload));
    socket.on('join_private_room_failed', (payload) => cbRef.current.onPrivateRoomJoinFailed?.(payload));
    socket.on('lobby:join_private_room_failed', (payload) => cbRef.current.onPrivateRoomJoinFailed?.(payload));
    socket.on('lobby:profile_like_updated', (data) => cbRef.current.onProfileLikeUpdated?.(data));
    socket.on('lobby:pairs_count', ({ count }) => cbRef.current.onPairsCountUpdated?.(count));

    // DM consent events
    socket.on('lobby:dm:request:recv', (data) => cbRef.current.onDmRequestReceived?.(data));
    socket.on('lobby:dm:request:accepted', (data) => cbRef.current.onDmRequestAccepted?.(data));
    socket.on('lobby:dm:request:declined', (data) => cbRef.current.onDmRequestDeclined?.(data));
    socket.on('lobby:dm:request:blocked', (data) => cbRef.current.onDmRequestBlocked?.(data));
    socket.on('lobby:dm:blocked', (data) => cbRef.current.onDmBlocked?.(data));
    socket.on('lobby:directory_update', () => {
      cbRef.current.onDirectoryUpdate?.();
      try { window.dispatchEvent(new CustomEvent('togetherus:lobby-directory-update')); } catch { }
    });
    socket.on('lobby:dm:recv', (data) => {
      cbRef.current.onDmReceived?.(data);
      try {
        window.dispatchEvent(new CustomEvent('togetherus:lobby-dm-recv', { detail: data }));
      } catch { }
    });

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
        try { console.debug && console.debug('socket:invite_sent', res); } catch { }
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

  const sendDmRequest = useCallback((toUserId) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:dm:request', { toUserId }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  const respondToDmRequest = useCallback(({ requesterId, accept }) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:dm:request:respond', { requesterId, accept }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  const blockDmRequester = useCallback((requesterId) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:dm:request:block', { requesterId }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  const sendDmBlock = useCallback((toUserId) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:dm:block', { toUserId }, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res);
      });
    });
  }, []);

  // Notify backend of an avatar (character) change so Redis posData and
  // other clients' displays update without requiring a full lobby rejoin.
  const updateAvatar = useCallback((avatarId) => {
    socketRef.current?.emit('lobby:update_avatar', { avatarId });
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
    sendDmRequest,
    respondToDmRequest,
    blockDmRequester,
    sendDmBlock,
    updateAvatar,
    socket: socketRef.current,
  };
}
