import { useEffect, useRef, useCallback, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';
import { SOCKET_ORIGIN } from '../lib/runtimeConfig';

export function useLobbySocket({ onSnapshot, onUserJoined, onUserMoved, onUserLeft, onInviteReceived, onInviteAccepted, onInviteDeclined, onInviteExpired, onTrialRoomStarted }) {
  const token = useAuthStore((s) => s.token);
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);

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

    socket.on('lobby:snapshot', ({ users }) => onSnapshot?.(users));
    socket.on('lobby:user_joined', (data) => onUserJoined?.(data));
    socket.on('lobby:user_moved', (data) => onUserMoved?.(data));
    socket.on('lobby:user_left', ({ userId }) => onUserLeft?.(userId));
    socket.on('lobby:invite_received', (data) => onInviteReceived?.(data));
    socket.on('lobby:invite_accepted', ({ roomId }) => onInviteAccepted?.(roomId));
    socket.on('lobby:invite_declined', ({ roomId }) => onInviteDeclined?.(roomId));
    socket.on('lobby:invite_expired', ({ roomId }) => onInviteExpired?.(roomId));
    socket.on('lobby:trial_room_started', ({ roomId }) => onTrialRoomStarted?.(roomId));

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [token]);

  const joinLobby = useCallback(({ avatarId, x, y } = {}) => {
    return new Promise((resolve, reject) => {
      socketRef.current?.emit('lobby:join', { avatarId, x, y }, (res) => {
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

  return { connected, joinLobby, leaveLobby, sendMove, getProfile, sendInvite, respondToInvite };
}
