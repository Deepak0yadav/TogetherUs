import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  lazy,
  Suspense,
} from "react";
import {
  getMyCouple,
  getMyRoom,
  createCouple,
  joinCouple,
} from "../api/client";
import { useAuthStore } from "../store/authStore";
import { io } from "socket.io-client";
import Game from "../game/Game";
import GameHUD from "../components/GameHUD";
import CharacterSelect from "../components/CharacterSelect";
import ChatPanel from "../components/ChatPanel";
import EmojiReactions from "../components/EmojiReactions";
import ScreenShare from "../components/ScreenShare";
import SettingsPanel from "../components/SettingsPanel";
import MusicPlayer from "../components/MusicPlayer";
import GamePortal from "../components/GamePortal";
import GameInvitePopup from "../components/GameInvitePopup";
import PipVideoCall from "../components/PipVideoCall";
import { useArcadeStore } from "../store/arcadeStore";
import ChatNotification from "../components/ChatNotification";
import { getTogetherMapData } from "../game/tiledMapData";

const WatchMode = lazy(() => import("../components/WatchMode"));
const FocusMode = lazy(() => import("../components/FocusMode"));
const ProximityVideo = lazy(() => import("../components/ProximityVideo"));
const Whiteboard = lazy(() => import("../components/Whiteboard"));
const AIChatPanel = lazy(() => import("../components/AIChatPanel"));
const PDFStudyPanel = lazy(() => import("../components/PDFStudyPanel"));
const GardenVideoCall = lazy(() => import("../components/GardenVideoCall"));

const SOCKET_URL = import.meta.env.VITE_API_URL || "http://localhost:4001";
const MAP_ZONE_FEATURES = (getTogetherMapData().featureZones || [])
  .filter(
    (zone) =>
      Boolean(zone.backendZone) &&
      (zone.feature === "watch" ||
        zone.feature === "study" ||
        zone.feature === "garden-call")
  )
  .reduce((acc, zone) => {
    acc[zone.backendZone] = {
      id: zone.id,
      feature: zone.feature,
      name: zone.name || zone.id,
      source: "zone",
      zone: zone.backendZone,
      backendZone: zone.backendZone,
      objectId: zone.objectId,
    };
    return acc;
  }, {});

const AUTO_ZONE_FEATURES = {
  lounge: {
    id: "watch-movie",
    feature: "watch",
    name: "Watch Movie",
    source: "zone",
    zone: "lounge",
    backendZone: "lounge",
  },
  office: {
    id: "study",
    feature: "study",
    name: "Study",
    source: "zone",
    zone: "office",
    backendZone: "office",
  },
  garden: {
    id: "sitting-area",
    feature: "garden-call",
    name: "Sitting Area",
    source: "zone",
    zone: "garden",
    backendZone: "garden",
  },
  ...MAP_ZONE_FEATURES,
};

function isSyncedZoneFeature(feature) {
  return (
    feature === "watch" || feature === "study" || feature === "garden-call"
  );
}

function buildZoneFeatureFromPayload(payload = {}) {
  const feature =
    typeof payload.feature === "string" ? payload.feature.trim() : "";
  if (!isSyncedZoneFeature(feature)) return null;

  const explicitZone =
    typeof payload.zone === "string" && payload.zone.trim()
      ? payload.zone.trim()
      : typeof payload.backendZone === "string" && payload.backendZone.trim()
        ? payload.backendZone.trim()
        : null;

  const mapped = explicitZone ? AUTO_ZONE_FEATURES[explicitZone] : null;
  const zone = explicitZone || mapped?.zone || mapped?.backendZone || null;

  return {
    id: payload.id || mapped?.id || `${feature}-${zone || "shared"}`,
    feature,
    name: payload.name || mapped?.name || feature,
    source: "zone",
    zone,
    backendZone: zone,
    objectId: payload.objectId ?? mapped?.objectId ?? null,
  };
}

class OverlayErrorBoundary extends React.Component {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err) {
    console.error("[overlay crash]", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            position: "fixed",
            bottom: 100,
            right: 20,
            zIndex: 500,
            background: "#16162a",
            borderRadius: 16,
            padding: 20,
            border: "1px solid rgba(239,68,68,0.3)",
            color: "#f87171",
            fontSize: 13,
          }}>
          Overlay crashed.{" "}
          <button
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onClose?.();
            }}
            style={{
              background: "none",
              border: "none",
              color: "#a78bfa",
              cursor: "pointer",
              textDecoration: "underline",
            }}>
            Close
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Apartment() {
  const [couple, setCouple] = useState(null);
  const [room, setRoom] = useState(null);
  const [spaceCode, setSpaceCode] = useState("");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [character, setCharacter] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("togetheros-character"));
    } catch {
      return null;
    }
  });
  const [socket, setSocket] = useState(null);
  const [activeFeature, setActiveFeature] = useState(null);
  const [localZone, setLocalZone] = useState(null); // zone the local user is confirmed inside
  const localZoneRef = useRef(null); // ref so callbacks always read current zone
  const mediaStreamRef = useRef(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [screenShareOpen, setScreenShareOpen] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [studyTool, setStudyTool] = useState(null);
  const [pipOpen, setPipOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [incomingSharedPdf, setIncomingSharedPdf] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dismissedZoneFeature, setDismissedZoneFeature] = useState(null);
  const dismissedZoneFeatureRef = useRef(null);
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const isArcadeOpen = useArcadeStore((s) => s.isArcadeOpen);
  const closeArcade = useArcadeStore((s) => s.closeArcade);
  const setIncomingGameSelect = useArcadeStore((s) => s.setIncomingGameSelect);

  useEffect(() => {
    if (!room?.id || !token) return;
    const sock = io(SOCKET_URL, {
      path: "/socket.io",
      auth: { token },
      transports: ["websocket", "polling"],
    });

    const joinRoomForRealtime = () => {
      const roomId = String(room.id);
      console.log("[socket][apartment] room:join emit", {
        roomId,
        socketId: sock.id,
        connected: sock.connected,
      });
      sock.emit("room:join", roomId, (res) => {
        if (res?.error) {
          console.error("[socket][apartment] room:join error", {
            roomId,
            socketId: sock.id,
            error: res.error,
          });
          return;
        }
        console.log("[socket][apartment] room:join ack", {
          roomId,
          socketId: sock.id,
          positionEntries: Object.keys(res?.positions || {}).length,
        });
      });
    };

    sock.on("connect", joinRoomForRealtime);
    sock.on("disconnect", (reason) => {
      console.warn("[socket][apartment] disconnected", {
        socketId: sock.id,
        reason,
      });
    });

    if (sock.connected) {
      joinRoomForRealtime();
    }

    const clearDismissedZoneFeatureInSocketEffect = (zone = null) => {
      if (zone && dismissedZoneFeatureRef.current !== zone) return;
      dismissedZoneFeatureRef.current = null;
      setDismissedZoneFeature(null);
    };

    sock.on("zone:state", (data) => {
      const membersInZone =
        data?.membersInZone && typeof data.membersInZone === "object"
          ? data.membersInZone
          : {};
      const localUserId = String(user?.id ?? "");
      const localZoneFromMembers = localUserId
        ? membersInZone[localUserId] || null
        : localZoneRef.current;
      if (localZoneRef.current !== localZoneFromMembers) {
        localZoneRef.current = localZoneFromMembers;
        setLocalZone(localZoneFromMembers);
      }
      if (
        dismissedZoneFeatureRef.current &&
        localZoneFromMembers !== dismissedZoneFeatureRef.current
      ) {
        clearDismissedZoneFeatureInSocketEffect();
      }
      const feature = AUTO_ZONE_FEATURES[data.zone];
      const localUserIsInZone = localZoneFromMembers === data.zone;
      if (!feature) return; // no feature mapped for this zone — nothing to open/close

      if (data.active) {
        if (dismissedZoneFeatureRef.current === data.zone) return;
        if (localUserIsInZone) {
          setActiveFeature((current) => {
            if (
              current?.feature === feature.feature &&
              current?.source === "zone"
            ) {
              return current;
            }
            return feature;
          });
        }
        return;
      }
      // Partner left zone — close the feature if it was zone-triggered
      if (dismissedZoneFeatureRef.current === data.zone) {
        clearDismissedZoneFeatureInSocketEffect(data.zone);
      }
      if (!localUserIsInZone) return;
      setActiveFeature((current) => {
        if (current?.source !== "zone" || current?.zone !== data.zone) {
          return current;
        }
        return null;
      });
    });
    sock.on("zone:left", (data) => {
      if (!user?.id) return;
      if (data?.userId === user.id) {
        localZoneRef.current = null;
        clearDismissedZoneFeatureInSocketEffect();
        setLocalZone(null);
        setActiveFeature((current) => {
          if (current?.source !== "zone") return current;
          return null;
        });
        return;
      }

      // Partner left the room zone, so zone-coupled overlays should close.
      setActiveFeature((current) => {
        if (!current) return current;
        if (current?.source === "zone" || current?.backendZone) return null;
        return current;
      });
    });

    sock.on("feature:open", (payload = {}) => {
      const incomingFeature = buildZoneFeatureFromPayload(payload);
      if (!incomingFeature) return;

      const zone = incomingFeature.zone || incomingFeature.backendZone || null;
      if (zone && dismissedZoneFeatureRef.current === zone) {
        clearDismissedZoneFeatureInSocketEffect(zone);
      }

      setActiveFeature((current) => {
        const currentZone = current?.zone || current?.backendZone || null;
        if (
          current?.feature === incomingFeature.feature &&
          current?.source === "zone" &&
          currentZone === zone
        ) {
          return current;
        }
        return incomingFeature;
      });
    });

    sock.on("feature:close", (payload = {}) => {
      const incomingFeature = buildZoneFeatureFromPayload(payload);
      if (!incomingFeature) return;

      const zone = incomingFeature.zone || incomingFeature.backendZone || null;
      if (zone && dismissedZoneFeatureRef.current === zone) {
        clearDismissedZoneFeatureInSocketEffect(zone);
      }

      setActiveFeature((current) => {
        if (!current) return current;
        if (current.feature !== incomingFeature.feature) return current;
        const currentZone = current.zone || current.backendZone || null;
        if (zone && currentZone && currentZone !== zone) return current;
        return null;
      });

      if (incomingFeature.feature === "study") {
        setAiOpen(false);
        setStudyTool(null);
      }
    });

    sock._featureZoneCallback = (featureZone) => {
      if (!featureZone) {
        setActiveFeature(null);
        return;
      }
      // Triggering from map object layer should always open this feature locally.
      // A manual X press also clears any previous local dismissal for this zone.
      const zone = featureZone.backendZone || featureZone.zone || null;
      if (zone && dismissedZoneFeatureRef.current === zone) {
        clearDismissedZoneFeatureInSocketEffect(zone);
      }

      const payload = {
        ...featureZone,
        source: "zone",
        zone,
        backendZone: zone,
      };
      setActiveFeature(payload);

      if (isSyncedZoneFeature(payload.feature)) {
        sock.emit("feature:open", {
          id: payload.id,
          feature: payload.feature,
          name: payload.name,
          zone,
          backendZone: zone,
          objectId: payload.objectId ?? null,
        });
      }
    };

    sock.on("music:open", () => setMusicOpen(true));
    sock.on("whiteboard:open", () => setWhiteboardOpen(true));
    sock.on("whiteboard:close", () => {
      setWhiteboardOpen(false);
      setStudyTool((current) => (current === "whiteboard" ? null : current));
    });
    sock.on("ai:open", () => {
      setAiOpen(true);
      setStudyTool("ai");
    });
    sock.on("ai:close", () => {
      setAiOpen(false);
      setStudyTool((current) => (current === "ai" ? null : current));
    });
    sock.on("focus:open", () => {
      setActiveFeature((current) => {
        if (current?.feature === "study") return current;
        return {
          id: "study",
          feature: "study",
          name: "Study",
          source: "socket",
          zone: "office",
        };
      });
      setStudyTool("focus");
    });
    sock.on("pdf-uploaded", (payload) => {
      const normalizedPayloadRoomId = String(payload?.roomId ?? "").trim();
      const normalizedLocalRoomId = String(room.id ?? "").trim();
      console.log("[pdf-debug][apartment] received pdf-uploaded", {
        socketId: sock.id,
        payloadRoomId: payload?.roomId,
        localRoomId: room.id,
        normalizedPayloadRoomId,
        normalizedLocalRoomId,
        hasUrl: Boolean(payload?.url),
      });
      if (normalizedPayloadRoomId !== normalizedLocalRoomId || !payload?.url) return;
      setIncomingSharedPdf({
        roomId: normalizedPayloadRoomId,
        url: payload.url,
        page: 1,
        receivedAt: Date.now(),
      });
      setActiveFeature((current) => {
        if (current?.feature === "study") return current;
        return {
          id: "study",
          feature: "study",
          name: "Study",
          source: "socket",
          zone: "office",
        };
      });
      setStudyTool("pdf");
    });

    sock.on("focus:start", () => {
      setActiveFeature((current) => {
        if (current?.feature === "study") return current;
        return {
          id: "study",
          feature: "study",
          name: "Study",
          source: "socket",
          zone: "office",
        };
      });
      setStudyTool("focus");
    });

    sock.on("focus:cancel", () => {
      setStudyTool((current) => (current === "focus" ? null : current));
    });

    sock.on("chat:message", (msg) => {
      // Don't show notification for own messages
      if (msg.userId === user?.id) return;
      
      const notifId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setNotifications((prev) => [
        ...prev,
        {
          id: notifId,
          userName: msg.userName,
          text: msg.text || "",
          ts: msg.ts,
        },
      ]);

      // Increment unread count only if chat is not open
      if (!chatOpen) {
        setUnreadCount((prev) => prev + 1);
      }
    });

    setSocket(sock);

    return () => {
      sock.emit("room:leave");
      sock.off("connect", joinRoomForRealtime);
      sock.off("disconnect");
      sock.off("music:open");
      sock.off("whiteboard:open");
      sock.off("whiteboard:close");
      sock.off("ai:open");
      sock.off("ai:close");
      sock.off("focus:open");
      sock.off("focus:start");
      sock.off("focus:cancel");
      sock.off("pdf-uploaded");
      sock.off("chat:message");
      sock.off("zone:state");
      sock.off("zone:left");
      sock.off("feature:open");
      sock.off("feature:close");
      sock.disconnect();
      setSocket(null);
      setActiveFeature(null);
      setIncomingSharedPdf(null);
    };
  }, [room?.id, token, user?.id]);

  useEffect(() => {
    if (!socket?.on || !room?.id) return;
    const handleGameSelect = (data) => {
      if (!data?.gameSlug) return;
      setIncomingGameSelect(data);
    };
    socket.on("game:select", handleGameSelect);

    // Fetch any invite the partner may have sent before our listener was ready.
    // Send roomId because socket.roomId may not be set on the backend yet
    // (room:join is async and can complete after this effect runs).
    // Retry once after 2 s to cover the race where room:join hasn't finished yet.
    const fetchPending = () => {
      socket.emit("game:select:fetch", { roomId: room.id }, (pending) => {
        if (pending?.gameSlug) setIncomingGameSelect(pending);
      });
    };
    fetchPending();
    const retryTimer = setTimeout(fetchPending, 2000);

    return () => {
      clearTimeout(retryTimer);
      socket?.off?.("game:select", handleGameSelect);
    };
  }, [setIncomingGameSelect, socket, room?.id]);

  const closeOverlay = useCallback(() => {
    setActiveFeature(null);
    setStudyTool(null);
    setScreenShareOpen(false);
    setAiOpen(false);
  }, []);

  const dismissZoneFeature = useCallback((zone) => {
    if (!zone) return;
    dismissedZoneFeatureRef.current = zone;
    setDismissedZoneFeature(zone);
  }, []);

  const closeWatchRoom = useCallback(() => {
    const watchZone =
      activeFeature?.zone || activeFeature?.backendZone || localZoneRef.current;
    if (watchZone) {
      dismissZoneFeature(watchZone);
      socket?.emit("feature:close", {
        feature: "watch",
        zone: watchZone,
        backendZone: watchZone,
      });
    }
    closeOverlay();
  }, [activeFeature, closeOverlay, dismissZoneFeature, socket]);

  const closeStudyRoom = useCallback(() => {
    const studyZone =
      activeFeature?.zone || activeFeature?.backendZone || localZoneRef.current;
    if (activeFeature?.feature === "study" && studyZone) {
      dismissZoneFeature(studyZone);
      socket?.emit("feature:close", {
        feature: "study",
        zone: studyZone,
        backendZone: studyZone,
      });
    }
    setAiOpen(false);
    setStudyTool(null);
    closeOverlay();
  }, [activeFeature, closeOverlay, dismissZoneFeature, socket]);

  const activeFeatureZone =
    activeFeature?.zone || activeFeature?.backendZone || null;
  const isDismissedActiveZone =
    Boolean(activeFeatureZone) && dismissedZoneFeature === activeFeatureZone;

  useEffect(() => {
    if (activeFeature?.feature !== "study") {
      setStudyTool(null);
    }
  }, [activeFeature?.feature]);

  // When this user opens music via the zone interaction, notify partner
  useEffect(() => {
    if (activeFeature?.feature === "music" && socket) {
      socket.emit("music:open");
    }
  }, [activeFeature?.feature, socket]);

  // Reset unread count when chat is opened
  useEffect(() => {
    if (chatOpen) {
      setUnreadCount(0);
    }
  }, [chatOpen]);

  const setMediaStream = useCallback((stream) => {
    mediaStreamRef.current = stream;
    console.log("[mic-debug][hud] media stream ref updated", {
      hasStream: Boolean(stream),
      audioTracks: stream?.getAudioTracks?.().map((t) => ({
        id: t.id,
        enabled: t.enabled,
        readyState: t.readyState,
      })) || [],
      videoTracks: stream?.getVideoTracks?.().map((t) => ({
        id: t.id,
        enabled: t.enabled,
        readyState: t.readyState,
      })) || [],
    });
  }, []);

  const toggleMic = useCallback(async () => {
    const nextEnabled = !micOn;
    console.log("[mic-debug][hud] toggle requested", {
      nextEnabled,
      hasStream: Boolean(mediaStreamRef.current),
      audioTracks: mediaStreamRef.current?.getAudioTracks?.().length || 0,
      activeFeature: activeFeature?.feature || null,
      socketConnected: Boolean(socket?.connected),
    });

    if (mediaStreamRef.current) {
      const audioTracks = mediaStreamRef.current.getAudioTracks();
      if (audioTracks.length > 0) {
        audioTracks.forEach((track) => {
          track.enabled = nextEnabled;
        });
        console.log("[mic-debug][hud] existing tracks toggled", {
          count: audioTracks.length,
          tracks: audioTracks.map((track) => ({
            trackEnabled: track.enabled,
            trackId: track.id,
            readyState: track.readyState,
          })),
        });
        setMicOn(nextEnabled);
        return;
      }

      if (!nextEnabled) {
        setMicOn(false);
        return;
      }

      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true });
        const newAudioTrack = audioOnly.getAudioTracks()[0];
        if (newAudioTrack) {
          newAudioTrack.enabled = true;
          mediaStreamRef.current.addTrack(newAudioTrack);
          console.log("[mic-debug][hud] audio track added to existing stream", {
            trackId: newAudioTrack.id,
            readyState: newAudioTrack.readyState,
          });
          setMicOn(true);
          return;
        }
      } catch {
        console.warn("[mic-debug][hud] failed to acquire audio track for existing stream");
        setMicOn(false);
        return;
      }
    }

    if (!nextEnabled) {
      setMicOn(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      console.log("[mic-debug][hud] created new audio stream", {
        audioTracks: stream.getAudioTracks().map((t) => ({ id: t.id, enabled: t.enabled, readyState: t.readyState })),
      });
      setMicOn(true);
    } catch {
      console.warn("[mic-debug][hud] failed to create new audio stream");
      setMicOn(false);
    }
  }, [micOn, activeFeature?.feature, socket]);

  useEffect(() => {
    console.log("[mic-debug][hud] mic state changed", {
      micOn,
      hasStream: Boolean(mediaStreamRef.current),
      audioTracks: mediaStreamRef.current?.getAudioTracks?.().map((t) => ({
        id: t.id,
        enabled: t.enabled,
        readyState: t.readyState,
      })) || [],
    });
  }, [micOn]);

  const toggleCam = useCallback(async () => {
    const nextEnabled = !camOn;

    if (mediaStreamRef.current) {
      const track = mediaStreamRef.current.getVideoTracks()[0];
      if (track) {
        track.enabled = nextEnabled;
        setCamOn(track.enabled);
        return;
      }

      if (!nextEnabled) {
        setCamOn(false);
        return;
      }
    }

    if (!nextEnabled) {
      setCamOn(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (mediaStreamRef.current) {
        stream.getTracks().forEach((t) => mediaStreamRef.current.addTrack(t));
      } else {
        mediaStreamRef.current = stream;
      }
      setCamOn(true);
    } catch {
      setCamOn(false);
    }
  }, [camOn]);

  async function loadSpaceData() {
    setLoading(true);
    try {
      const data = await getMyCouple();
      setCouple(data.couple);
      setRoom(data.room);
      if (data.couple?.invite_code) {
        setSpaceCode(data.couple.invite_code);
      }
    } catch {
      setCouple(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSpaceData();
  }, []);

  async function handleCreateCouple() {
    setCreating(true);
    setError(null);
    try {
      const data = await createCouple();
      setSpaceCode(data.invite_code);
      setCouple({ id: data.couple_id, invite_code: data.invite_code });
      setRoom({
        id: data.room_id,
        layout_json: { furniture: [], theme: "night" },
      });
    } catch (e) {
      console.error(e);
      const msg = e?.message || "Create failed";
      setError(
        msg === "Not authenticated"
          ? "Please log out and log in again, then try creating."
          : msg,
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleJoinSpace() {
    if (!joinCodeInput.trim()) return;
    setJoining(true);
    setError(null);
    try {
      await joinCouple(joinCodeInput.trim());
      await loadSpaceData();
    } catch (e) {
      setError(
        e?.message || "Failed to join space. Check the code and try again.",
      );
    } finally {
      setJoining(false);
    }
  }

  function copyInvite() {
    navigator.clipboard.writeText(spaceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // ── Loading screen ─────────────────────────────────────────
  if (loading) {
    return (
      <div
        style={{
          width: "100vw",
          height: "100vh",
          background: "#0f0f1a",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
        }}>
        <div
          style={{
            width: 48,
            height: 48,
            border: "3px solid rgba(124,58,237,0.3)",
            borderTopColor: "#7c3aed",
            borderRadius: "50%",
            animation: "spin 0.9s linear infinite",
          }}
        />
        <span
          className="pixel-font"
          style={{ fontSize: 8, color: "#6b7280", letterSpacing: "2px" }}>
          Loading space…
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── No couple yet: onboarding screen ───────────────────────
  if (!room) {
    return (
      <div
        style={{
          width: "100vw",
          height: "100vh",
          background:
            "radial-gradient(ellipse at 50% 30%, #1a0b3b 0%, #0f0f1a 60%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}>
        {/* Grid overlay */}
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(124,58,237,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(124,58,237,0.04) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
            pointerEvents: "none",
          }}
        />
        <div
          className="glass-card purple-glow"
          style={{
            maxWidth: 440,
            width: "100%",
            padding: "48px 40px",
            textAlign: "center",
            position: "relative",
            zIndex: 1,
          }}>
          <div style={{ fontSize: 56, marginBottom: 16 }}>🏠</div>
          <h2
            className="pixel-font"
            style={{
              fontSize: 11,
              background: "linear-gradient(135deg, #a78bfa, #14b8a6)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              marginBottom: 16,
              lineHeight: 2,
            }}>
            Join or Create a Space
          </h2>
          <p
            style={{
              color: "#9ca3af",
              fontSize: 14,
              lineHeight: 1.7,
              marginBottom: 32,
            }}>
            Create a new shared world, or enter your partner's Space Code to
            join theirs.
          </p>
          {error && (
            <div
              style={{
                background: "rgba(239,68,68,0.12)",
                border: "1px solid rgba(239,68,68,0.3)",
                color: "#f87171",
                borderRadius: 8,
                padding: "10px 14px",
                fontSize: 13,
                marginBottom: 16,
              }}>
              {error}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <button
              onClick={handleCreateCouple}
              disabled={creating || joining}
              id="create-couple-btn"
              style={{
                background: creating
                  ? "rgba(124,58,237,0.4)"
                  : "linear-gradient(135deg, #7c3aed, #6d28d9)",
                color: "#fff",
                border: "none",
                borderRadius: 12,
                padding: "14px 32px",
                fontSize: 15,
                fontWeight: 700,
                cursor: creating || joining ? "not-allowed" : "pointer",
                boxShadow: "0 6px 24px rgba(124,58,237,0.4)",
                transition: "all 0.2s",
                width: "100%",
              }}>
              {creating ? "✨ Creating…" : "✨ Create new space"}
            </button>

            <div style={{ position: "relative", textAlign: "center" }}>
              <div
                style={{
                  height: 1,
                  background: "rgba(255,255,255,0.1)",
                  position: "absolute",
                  top: "50%",
                  left: 0,
                  right: 0,
                  zIndex: 0,
                }}
              />
              <span
                style={{
                  position: "relative",
                  zIndex: 1,
                  background: "var(--gather-surface)",
                  padding: "0 12px",
                  color: "#6b7280",
                  fontSize: 12,
                }}>
                OR
              </span>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <input
                type="text"
                placeholder="Enter Space Code..."
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                style={{
                  flex: 1,
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: 12,
                  padding: "0 16px",
                  color: "#e8e8f0",
                  fontSize: 14,
                  outline: "none",
                  fontFamily: "Inter, monospace",
                }}
              />
              <button
                onClick={handleJoinSpace}
                disabled={joining || creating || !joinCodeInput.trim()}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.15)",
                  borderRadius: 12,
                  padding: "12px 24px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor:
                    joining || creating || !joinCodeInput.trim()
                      ? "not-allowed"
                      : "pointer",
                  transition: "all 0.2s",
                }}>
                {joining ? "Joining…" : "Join"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  async function handleSwitchSpaceFromHUD(code) {
    if (!code) return;
    try {
      await joinCouple(code);
      await loadSpaceData();
    } catch (e) {
      alert(e?.message || "Failed to switch space.");
    }
  }

  // ── Character selection ────────────────────────────────────────
  if (!character) {
    return (
      <CharacterSelect
        onSelect={(c) => {
          localStorage.setItem("togetheros-character", JSON.stringify(c));
          setCharacter(c);
        }}
      />
    );
  }

  // ── Main game view ──────────────────────────────────────────
  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        background: "#0a0a12",
        position: "relative",
        overflow: "hidden",
      }}>
      {/* Gather-style HUD (top bar + bottom toolbar) */}
      <GameHUD
        spaceCode={spaceCode}
        roomName="Your Space"
        onCopyInvite={copyInvite}
        onChangeSpace={handleSwitchSpaceFromHUD}
        micOn={micOn}
        camOn={camOn}
        onToggleMic={toggleMic}
        onToggleCam={toggleCam}
        chatOpen={chatOpen}
        onToggleChat={() => setChatOpen((v) => !v)}
        onToggleEmoji={() => setEmojiOpen((v) => !v)}
        onToggleScreenShare={() => setScreenShareOpen((v) => !v)}
        whiteboardOpen={whiteboardOpen}
        onToggleWhiteboard={() => {
          const next = !whiteboardOpen;
          setWhiteboardOpen(next);
          if (next) socket?.emit("feature:open", { feature: "whiteboard" });
          else socket?.emit("feature:close", { scope: "hud" });
        }}
        aiOpen={aiOpen}
        onToggleAi={() => {
          const next = !aiOpen;
          setAiOpen(next);
          if (next) socket?.emit("feature:open", { feature: "ai" });
          else socket?.emit("feature:close", { scope: "hud" });
        }}
        musicOpen={musicOpen}
        onToggleMusic={() => {
          const next = !musicOpen;
          setMusicOpen(next);
          if (next) {
            socket?.emit("music:open");
            socket?.emit("feature:open", { feature: "music" });
          } else {
            socket?.emit("feature:close", { scope: "hud" });
          }
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        unreadCount={unreadCount}
        pipOpen={pipOpen}
        onTogglePip={() => setPipOpen((o) => !o)}
        featureActive={!!(activeFeature || isArcadeOpen)}
      />

      {/* Copy feedback toast */}
      {copied && (
        <div
          style={{
            position: "fixed",
            top: 64,
            right: 20,
            background: "rgba(34,197,94,0.15)",
            border: "1px solid rgba(34,197,94,0.4)",
            color: "#4ade80",
            borderRadius: 10,
            padding: "10px 18px",
            fontSize: 13,
            fontWeight: 500,
            zIndex: 200,
            animation: "float-up 0.3s ease",
          }}>
          ✓ Space Code copied!
        </div>
      )}

      {/* Full-screen Phaser canvas (padded for top/bottom HUD) */}
      <div
        style={{
          position: "absolute",
          top: 48,
          left: 0,
          right: 0,
          bottom: 88,
          minHeight: 200,
          zIndex: 1,
        }}>
        {socket && (
          <Game
            roomId={room.id}
            layoutJson={room.layout_json}
            socket={socket}
            character={character}
          />
        )}
      </div>

      <OverlayErrorBoundary onClose={closeOverlay}>
        <Suspense fallback={null}>
          {activeFeature?.feature === "watch" && !isDismissedActiveZone && (
            <WatchMode
              socket={socket}
              roomId={room.id}
              onClose={closeWatchRoom}
            />
          )}
          {(musicOpen || activeFeature?.feature === "music") && (
            <MusicPlayer
              socket={socket}
              onClose={() => {
                setMusicOpen(false);
                closeOverlay();
              }}
            />
          )}
          {activeFeature?.feature === "focus" && (
            <FocusMode
              socket={socket}
              roomId={room.id}
              onClose={closeOverlay}
            />
          )}
          {activeFeature?.feature === "study" &&
            !studyTool &&
            !isDismissedActiveZone && (
            <div
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 510,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(0,0,0,0.74)",
                backdropFilter: "blur(6px)",
              }}
              onClick={(e) => e.target === e.currentTarget && closeStudyRoom()}>
              <div
                style={{
                  width: "90%",
                  maxWidth: 440,
                  background: "#16162a",
                  border: "1px solid rgba(124,58,237,0.25)",
                  borderRadius: 16,
                  padding: 24,
                  boxShadow: "0 12px 60px rgba(0,0,0,0.7)",
                }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 16,
                    marginBottom: 8,
                  }}>
                  <h3
                    style={{
                      color: "#e8e8f0",
                      margin: 0,
                      fontSize: 20,
                    }}>
                    Study Room
                  </h3>
                  <button
                    onClick={closeStudyRoom}
                    style={{
                      background: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.12)",
                      color: "#cbd5e1",
                      borderRadius: 8,
                      width: 32,
                      height: 32,
                      cursor: "pointer",
                      fontSize: 16,
                      flexShrink: 0,
                    }}
                    aria-label="Close study room">
                    ×
                  </button>
                </div>
                <p
                  style={{
                    color: "#9ca3af",
                    margin: 0,
                    marginBottom: 18,
                    fontSize: 14,
                  }}>
                  Choose how you want to collaborate.
                </p>
                <div style={{ display: "grid", gap: 10 }}>
                  <button
                    onClick={() => {
                      setStudyTool("focus");
                      socket?.emit("focus:open");
                    }}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(20,184,166,0.45)",
                      background: "rgba(20,184,166,0.16)",
                      color: "#5eead4",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    Pomodoro Timer
                  </button>
                  <button
                    onClick={() => {
                      setStudyTool("whiteboard");
                      socket?.emit("whiteboard:open");
                    }}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(124,58,237,0.45)",
                      background: "rgba(124,58,237,0.16)",
                      color: "#c4b5fd",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    Whiteboard
                  </button>
                  <button
                    onClick={() => {
                      setAiOpen(true);
                      setStudyTool("ai");
                      socket?.emit("ai:open");
                    }}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(244,114,182,0.45)",
                      background: "rgba(244,114,182,0.16)",
                      color: "#f9a8d4",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    ChatGPT Assistant
                  </button>
                  <button
                    onClick={() => setStudyTool("pdf")}
                    style={{
                      borderRadius: 10,
                      border: "1px solid rgba(56,189,248,0.45)",
                      background: "rgba(14,116,144,0.16)",
                      color: "#67e8f9",
                      padding: "12px 14px",
                      textAlign: "left",
                      cursor: "pointer",
                      fontWeight: 700,
                    }}>
                    PDF Study Viewer
                  </button>
                </div>
              </div>
            </div>
          )}
          {activeFeature?.feature === "study" &&
            studyTool === "focus" &&
            !isDismissedActiveZone && (
            <FocusMode
              socket={socket}
              roomId={room.id}
              onClose={closeStudyRoom}
            />
          )}
          {activeFeature?.feature === "study" &&
            studyTool === "whiteboard" &&
            !isDismissedActiveZone && (
            <Whiteboard
              socket={socket}
              roomId={room.id}
              boardKey="whiteboard"
              title="Shared Whiteboard"
              onClose={() => {
                socket?.emit("whiteboard:close");
                closeStudyRoom();
              }}
            />
          )}
          {activeFeature?.feature === "study" &&
            studyTool === "pdf" &&
            !isDismissedActiveZone && (
            <PDFStudyPanel
              socket={socket}
              roomId={room.id}
              initialSharedPdf={incomingSharedPdf}
              onClose={closeStudyRoom}
            />
          )}
          {activeFeature?.feature === "video" && (
            <ProximityVideo
              socket={socket}
              onClose={closeOverlay}
              onStreamReady={setMediaStream}
              onMicStateChange={setMicOn}
              onCamStateChange={setCamOn}
              micOn={micOn}
              camOn={camOn}
              onToggleMic={toggleMic}
              onToggleCam={toggleCam}
            />
          )}
          {activeFeature?.feature === "garden-call" && (
            <GardenVideoCall
              socket={socket}
              onClose={() => {
                const gardenZone =
                  activeFeature?.zone ||
                  activeFeature?.backendZone ||
                  localZoneRef.current ||
                  "garden";
                socket?.emit("feature:close", {
                  feature: "garden-call",
                  zone: gardenZone,
                  backendZone: gardenZone,
                });
                closeOverlay();
              }}
              onStreamReady={setMediaStream}
              onMicStateChange={setMicOn}
              onCamStateChange={setCamOn}
              micOn={micOn}
              camOn={camOn}
              myName={user?.name || user?.email || "You"}
            />
          )}
        </Suspense>
      </OverlayErrorBoundary>

      {((activeFeature?.feature === "watch" ||
        activeFeature?.feature === "study") &&
        !isDismissedActiveZone) && (
        <button
          onClick={
            activeFeature?.feature === "watch" ? closeWatchRoom : closeStudyRoom
          }
          style={{
            position: "fixed",
            top: 68,
            right: 28,
            zIndex: 560,
            width: 38,
            height: 38,
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,0.16)",
            background: "rgba(10,10,20,0.72)",
            color: "#f8fafc",
            cursor: "pointer",
            fontSize: 18,
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            boxShadow: "0 10px 28px rgba(0,0,0,0.35)",
          }}
          aria-label={
            activeFeature?.feature === "watch"
              ? "Close movie room"
              : "Close study room"
          }>
          ×
        </button>
      )}

      {/* Chat panel */}
      <Suspense fallback={null}>
        <AIChatPanel
          socket={socket}
          roomId={room.id}
          open={
            aiOpen ||
            (activeFeature?.feature === "study" && studyTool === "ai")
          }
          onClose={() => {
            socket?.emit("ai:close");
            setAiOpen(false);
            setStudyTool((current) => (current === "ai" ? null : current));
            if (activeFeature?.feature === "study") {
              closeOverlay();
            }
          }}
        />
      </Suspense>

      <ChatPanel
        socket={socket}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
      />

      {/* Emoji reactions (always mounted for receiving; picker is toggled) */}
      <EmojiReactions
        socket={socket}
        open={emojiOpen}
        onClose={() => setEmojiOpen(false)}
      />

      {/* Screen share */}
      <ScreenShare
        socket={socket}
        open={screenShareOpen}
        onClose={closeOverlay}
      />

      <GamePortal
        open={activeFeature?.feature === "games" || isArcadeOpen}
        socket={socket}
        onShareScreen={() => setScreenShareOpen(true)}
        onClose={() => {
          closeArcade();
          closeOverlay();
        }}
      />

      {pipOpen && activeFeature?.feature !== 'garden-call' && (
        <PipVideoCall
          socket={socket}
          onClose={() => setPipOpen(false)}
          myName={user?.name || user?.email?.split('@')[0] || 'You'}
          partnerName="Partner"
        />
      )}

      <GameInvitePopup />

      {/* Shared whiteboard */}
      {whiteboardOpen && (
        <Suspense fallback={null}>
          <Whiteboard
            socket={socket}
            roomId={room.id}
            boardKey="whiteboard"
            title="Shared Whiteboard"
            onClose={() => {
              socket?.emit("whiteboard:close");
              setWhiteboardOpen(false);
            }}
          />
        </Suspense>
      )}

      {/* Settings */}
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        character={character}
        onCharacterChange={setCharacter}
      />

      {/* Chat notifications */}
      <ChatNotification
        notifications={notifications}
        onDismiss={(id) => {
          setNotifications((prev) => prev.filter((n) => n.id !== id));
        }}
        onNotificationClick={() => setChatOpen(true)}
      />
    </div>
  );
}
