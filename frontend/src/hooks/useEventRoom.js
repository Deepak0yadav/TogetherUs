import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';
import { SOCKET_ORIGIN } from '../lib/runtimeConfig';

export function useEventRoom(eventId) {
  const token = useAuthStore((s) => s.token);
  const socketRef = useRef(null);

  const [connected, setConnected]   = useState(false);
  const [slots, setSlots]           = useState(null);   // { available, used, registered, joined_count, waitlist_count }
  const [timer, setTimer]           = useState(null);   // { phase, remaining_seconds }
  const [stage, setStage]           = useState(null);   // 'scheduled'|'live'|'ended'|'cancelled'
  const [presence, setPresence]     = useState([]);     // [{ userId, name, gender }]

  useEffect(() => {
    if (!eventId || !token) return;

    const socket = io(SOCKET_ORIGIN, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('event:join', { eventId }, (res) => {
        if (res?.snapshot) {
          setSlots({
            available: res.snapshot.available_slots,
            used:      res.snapshot.used_slots,
            registered: res.snapshot.registered_slots,
            joined_count: res.snapshot.joined_count ?? 0,
            waitlist_count: res.snapshot.waitlist_count ?? 0,
          });
          setStage(res.snapshot.event?.status ?? null);
        }
        if (res?.timer) setTimer(res.timer);
      });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('event:slots:update', (data) => {
      setSlots({
        available: data.available_slots,
        used: data.used_slots,
        registered: data.registered_slots,
        joined_count: data.joined_count ?? 0,
        waitlist_count: data.waitlist_count ?? 0,
      });
    });

    socket.on('event:timer:update', (data) => {
      setTimer(data);
    });

    socket.on('event:stage:update', (data) => {
      setStage(data.status);
    });

    socket.on('event:presence:update', (data) => {
      setPresence(data.users ?? []);
    });

    return () => {
      socket.emit('event:leave', { eventId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [eventId, token]);

  return { socket: socketRef.current, connected, slots, timer, stage, presence };
}
