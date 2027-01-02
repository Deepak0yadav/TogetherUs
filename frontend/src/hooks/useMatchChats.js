import { useCallback, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { api } from "../api/client";
import { SOCKET_ORIGIN } from "../lib/runtimeConfig";
import { useAuthStore } from "../store/authStore";

export default function useMatchChats(user, showChats) {
  const token = useAuthStore(s => s.token);
  const owner = user?.id;
  const enabled = Boolean(user?.hasProfile && token);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const refresh = useCallback(() => setRevision(n => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const socket = io(SOCKET_ORIGIN, { auth: { token }, transports: ["websocket", "polling"] });
    function sync() {
      if (!document.hidden) refresh();
    }
    socket.on("connect", sync);
    socket.on("match-chat:changed", sync);
    document.addEventListener("visibilitychange", sync);
    // Recover missed events after a network interruption or a visibility change.
    const timer = setInterval(sync, 30000);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      socket.disconnect();
    };
  }, [token, enabled, refresh]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    api.get(showChats ? "/discovery/chats" : "/discovery/chats/unread")
      .then(result => {
        if (!active) return;
        setData({ ...result, owner });
        setError(false);
      })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [enabled, owner, showChats, revision]);

  const current = enabled && data?.owner === owner ? data : null;
  return { chats: current?.chats, unread: current?.unread || 0, revision, refresh, error };
}
