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
  leaveCouple,
} from "../api/client";
import { useAuthStore } from "../store/authStore";
import { io } from "socket.io-client";
import Game from "../game/Game";
import GameHUD from "../components/GameHUD";
import CharacterSelect from "../components/CharacterSelect";
import ChatPanel from "../components/ChatPanel";
import EmojiReactions from "../components/EmojiReactions";
import ScreenShare from "../components/ScreenShareOptimized";
import SettingsPanel from "../components/SettingsPanel";
import MusicPlayer from "../components/MusicPlayer";
import GamePortal from "../components/GamePortal";
import GameInvitePopup from "../components/GameInvitePopup";
import PipVideoCall from "../components/PipVideoCall";
import { useArcadeStore } from "../store/arcadeStore";
import ChatNotification from "../components/ChatNotification";
import { getTogetherMapData } from "../game/tiledMapData";
import { useOverlay } from "../context/OverlayContext";
import { SOCKET_ORIGIN } from "../lib/runtimeConfig";
import gardenVideoCallScreenshot from "../../assets/tutorial/garden-video-call.png";
import musicRoomScreenshot from "../../assets/tutorial/music-room.png";
import gameRoomScreenshot from "../../assets/tutorial/game-room.png";
import theatreRoomScreenshot from "../../assets/tutorial/theatre-room.png";
import studyRoomScreenshot from "../../assets/tutorial/study-room.png";

const WatchMode = lazy(() => import("../components/WatchMode"));
const FocusMode = lazy(() => import("../components/FocusMode"));
const ProximityVideo = lazy(() => import("../components/ProximityVideo"));
const Whiteboard = lazy(() => import("../components/Whiteboard"));
const AIChatPanel = lazy(() => import("../components/AIChatPanel"));
const PDFStudyPanel = lazy(() => import("../components/PDFStudyPanel"));
const GardenVideoCall = lazy(() => import("../components/GardenVideoCall"));

const SOCKET_URL = SOCKET_ORIGIN;
const MAP_ZONE_FEATURES = (getTogetherMapData().featureZones || [])
  .filter(
    (zone) =>
      Boolean(zone.backendZone) &&
      (zone.feature === "watch" ||
        zone.feature === "study" ||
        zone.feature === "garden-call"),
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

const MAP_WIDE_VIDEO_FEATURE = {
  id: "map-video-call",
  feature: "video",
  name: "Video Call",
  source: "shared",
};

const MOVEMENT_TUTORIAL_STEP = {
  id: "movement",
  kind: "movement",
  title: "Learn the basics",
  description:
    "Watch the finger and follow the text. This quick intro is only shown for brand-new accounts.",
};

const FEATURE_TUTORIAL_STEPS = [
  {
    id: "garden-call",
    kind: "feature",
    title: "Garden video call",
    zoneId: "garden",
    screenshotSrc: gardenVideoCallScreenshot,
    shortLabel: "Video Call",
    zoneLabel: "Garden",
    description:
      "This garden area is where you can start the shared video call experience.",
  },
  {
    id: "music-room",
    kind: "feature",
    title: "Music room",
    zoneId: "music",
    screenshotSrc: musicRoomScreenshot,
    shortLabel: "Music",
    zoneLabel: "Music Room",
    description:
      "This music room is where the shared music feature lives on the map.",
  },
  {
    id: "game-room",
    kind: "feature",
    title: "Game room",
    zoneId: "games",
    screenshotSrc: gameRoomScreenshot,
    shortLabel: "Games",
    zoneLabel: "Game Room",
    description:
      "Use the game room when you want to play together in the shared gaming zone.",
  },
  {
    id: "movie-night",
    kind: "feature",
    title: "Theatre room",
    zoneId: "lounge",
    screenshotSrc: theatreRoomScreenshot,
    shortLabel: "Movies",
    zoneLabel: "Theatre Room",
    description:
      "Head to the theatre room when you want to watch together with your partner.",
  },
  {
    id: "study-room",
    kind: "feature",
    title: "Study room",
    zoneId: "office",
    screenshotSrc: studyRoomScreenshot,
    shortLabel: "Study",
    zoneLabel: "Study Room",
    description:
      "Use the study room for focus tools and other study features.",
  },
];

const TUTORIAL_STEPS = [MOVEMENT_TUTORIAL_STEP, ...FEATURE_TUTORIAL_STEPS];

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
  // Core state (not moved to context)
  const [couple, setCouple] = useState(null);
  const [room, setRoom] = useState(null);
  const [partner, setPartner] = useState(null);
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
  const [socketConnected, setSocketConnected] = useState(false);
  const [roomJoined, setRoomJoined] = useState(false);
  const [roomPresence, setRoomPresence] = useState([]);
  const [mobileInteractionPrompt, setMobileInteractionPrompt] = useState(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const socketRef = useRef(null);
  const activeCallControlsRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const [activeFeature, setActiveFeature] = useState(null);
  const [localZone, setLocalZone] = useState(null);
  const localZoneRef = useRef(null);
  const [dismissedZoneFeature, setDismissedZoneFeature] = useState(null);
  const dismissedZoneFeatureRef = useRef(null);

  // UI state from context (prevents Game re-renders when UI toggles)
  const {
    chatOpen,
    setChatOpen,
    micOn,
    setMicOn,
    camOn,
    setCamOn,
    pipOpen,
    setPipOpen,
    emojiOpen,
    setEmojiOpen,
    screenShareOpen,
    setScreenShareOpen,
    whiteboardOpen,
    setWhiteboardOpen,
    aiOpen,
    setAiOpen,
    musicOpen,
    setMusicOpen,
    settingsOpen,
    setSettingsOpen,
    studyTool,
    setStudyTool,
    unreadCount,
    setUnreadCount,
    incomingSharedPdf,
    setIncomingSharedPdf,
    notifications,
    setNotifications,
    toggleChat,
    closeAllOverlays,
  } = useOverlay();

  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const pendingMovementTutorial = useAuthStore(
    (s) => s.pendingMovementTutorial,
  );
  const completeMovementTutorial = useAuthStore(
    (s) => s.completeMovementTutorial,
  );
  const isArcadeOpen = useArcadeStore((s) => s.isArcadeOpen);
  const closeArcade = useArcadeStore((s) => s.closeArcade);
  const setIncomingGameSelect = useArcadeStore((s) => s.setIncomingGameSelect);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const registerCallControls = useCallback((controls) => {
    activeCallControlsRef.current = controls || null;
  }, []);

  const triggerMobileInteraction = useCallback(() => {
    setMobileInteractionPrompt(null);
    const scene = window.__phaserGame?.scene?.getScene?.("RoomScene");
    scene?.interactionManager?.requestInteraction?.();
  }, []);

  const openPipCall = useCallback(
    ({ notifyPartner = true, reason = "local" } = {}) => {
      setPipOpen(true);

      console.log("[pip-sync] opening mini call", {
        reason,
        notifyPartner,
        roomId: room?.id,
      });

      if (notifyPartner) {
        socketRef.current?.emit("feature:open", {
          ...MAP_WIDE_VIDEO_FEATURE,
          roomId: String(room?.id || ""),
        });
      }
    },
    [room?.id, setPipOpen],
  );

  const closePipCall = useCallback(
    ({ notifyPartner = true, reason = "local" } = {}) => {
      setPipOpen(false);

      console.log("[pip-sync] closing mini call", {
        reason,
        notifyPartner,
        roomId: room?.id,
      });

      if (notifyPartner) {
        socketRef.current?.emit("feature:close", {
          ...MAP_WIDE_VIDEO_FEATURE,
          roomId: String(room?.id || ""),
        });
      }
    },
    [room?.id, setPipOpen],
  );

  const togglePipCall = useCallback(() => {
    if (pipOpen) {
      closePipCall();
      return;
    }

    openPipCall();
  }, [closePipCall, openPipCall, pipOpen]);

  function openSyncedZoneFeature(
    featureZone,
    targetSocket = socketRef.current,
  ) {
    if (!featureZone) {
      setActiveFeature(null);
      return;
    }

    const zone = featureZone.backendZone || featureZone.zone || null;
    if (zone && dismissedZoneFeatureRef.current === zone) {
      dismissedZoneFeatureRef.current = null;
      setDismissedZoneFeature(null);
    }

    const payload = {
      ...featureZone,
      source: "zone",
      zone,
      backendZone: zone,
    };

    setActiveFeature(payload);

    if (targetSocket && isSyncedZoneFeature(payload.feature)) {
      targetSocket.emit("feature:open", {
        id: payload.id,
        feature: payload.feature,
        name: payload.name,
        roomId: String(room?.id || ""),
        zone,
        backendZone: zone,
        objectId: payload.objectId ?? null,
      });
    }
  }

  useEffect(() => {
    if (!room?.id || !token) return;
    const sock = io(SOCKET_URL, {
      path: "/socket.io",
      auth: { token },
      transports: ["websocket", "polling"],
    });

    // ✅ ATTACH ALL LISTENERS FIRST before calling joinRoomForRealtime()
    // This prevents race conditions where events arrive before listeners are ready
    const onRoomPositions = (positions) => {
      // Deployment-safe fallback: derive online users from Redis-backed position snapshots.
      if (!positions || typeof positions !== "object") return;

      const usersById = new Map();
      for (const raw of Object.values(positions)) {
        let parsed = raw;
        if (typeof raw === "string") {
          try {
            parsed = JSON.parse(raw);
          } catch {
            parsed = null;
          }
        }

        const uid = parsed?.userId;
        if (uid === null || uid === undefined) continue;
        const key = String(uid);
        if (!usersById.has(key)) {
          usersById.set(key, {
            userId: uid,
            name: parsed?.name || "Partner",
          });
        }
      }

      if (usersById.size > 0) {
        const users = Array.from(usersById.values());
        setRoomPresence(users);
      }
    };

    const onAvatarLeft = (data) => {
      // Avatar left events are primarily for Game component cleanup
      if (data && data.userId && data.userId !== user?.id) {
        // Partner left - but don't set offline here, let room:presence handle it
      }
    };

    const onAvatarMove = (data) => {
      // Avatar move events are for Game component real-time updates
      if (data && data.userId && data.userId !== user?.id) {
        // Partner moved - partner online status determined by room:presence, not movements
      }
    };

    sock.on("room:positions", onRoomPositions);
    sock.on("avatar:left", onAvatarLeft);
    sock.on("avatar:move", onAvatarMove);

    // ✅ CRITICAL FIX: Listen for room:presence FIRST in main effect to avoid race condition
    // This must be in the main socket effect, not in a separate useEffect
    const onRoomPresence = (data) => {
      if (data?.users && Array.isArray(data.users)) {
        setRoomPresence(data.users);
        setRoomJoined(true);
        console.log("room-presence updated in main effect", {
          users: data.users.map((u) => u.userId),
          hasOtherUser: data.users.length > 1,
        });
      }
    };
    sock.on("room:presence", onRoomPresence);

    // Join from Apartment too (idempotent) so roomJoined-dependent features are reliable.
    const joinRoomForRealtime = () => {
      const roomId = String(room?.id || "");
      if (!roomId) return;
      sock.emit("room:join", { roomId }, (res) => {
        if (res?.error) {
          setRoomJoined(false);
          console.warn("[socket][apartment] room:join error", {
            roomId,
            socketId: sock.id,
            error: res.error,
          });
          return;
        }

        setRoomJoined(true);
        if (res?.positions && typeof res.positions === "object") {
          onRoomPositions(res.positions);
        }

        console.log("[socket][apartment] room:join ack", {
          roomId,
          socketId: sock.id,
          positionEntries: Object.keys(res?.positions || {}).length,
        });
      });
    };

    const onConnect = () => {
      setSocketConnected(true);
      joinRoomForRealtime();
    };
    const onDisconnect = (reason) => {
      setSocketConnected(false);
      setRoomJoined(false);
      setRoomPresence([]);
      console.warn("[socket][apartment] disconnected", {
        socketId: sock.id,
        reason,
      });
    };
    const onConnectError = (err) => {
      setSocketConnected(false);
      setRoomJoined(false);
      setRoomPresence([]);
      console.warn("[socket][apartment] connect_error", {
        roomId: room?.id,
        socketId: sock.id,
        message: err?.message,
      });
    };
    sock.on("connect", onConnect);
    sock.on("disconnect", onDisconnect);
    sock.on("connect_error", onConnectError);

    if (sock.connected) {
      setSocketConnected(true);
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
    });
    sock.on("zone:left", (data) => {
      if (!user?.id) return;
      if (data?.userId === user.id) {
        localZoneRef.current = null;
        clearDismissedZoneFeatureInSocketEffect();
        setLocalZone(null);
      }
    });

    sock.on("feature:open", (payload = {}) => {
      const feature =
        typeof payload.feature === "string" ? payload.feature.trim() : "";
      if (feature === "video") {
        console.log("[pip-sync] received feature:open", {
          roomId: room?.id,
          socketId: sock.id,
        });
        setPipOpen(true);
        return;
      }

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
      const feature =
        typeof payload.feature === "string" ? payload.feature.trim() : "";
      if (feature === "video") {
        console.log("[pip-sync] received feature:close", {
          roomId: room?.id,
          socketId: sock.id,
        });
        setPipOpen(false);
        return;
      }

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
      openSyncedZoneFeature(featureZone, sock);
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
      if (normalizedPayloadRoomId !== normalizedLocalRoomId || !payload?.url)
        return;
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
      sock.off("connect", onConnect);
      sock.off("disconnect", onDisconnect);
      sock.off("connect_error", onConnectError);
      sock.off("room:positions", onRoomPositions);
      sock.off("avatar:left", onAvatarLeft);
      sock.off("avatar:move", onAvatarMove);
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
      sock.off("room:presence", onRoomPresence);
      sock.disconnect();
      setSocket(null);
      setSocketConnected(false);
      setRoomJoined(false);
      setRoomPresence([]);
      setMobileInteractionPrompt(null);
      setActiveFeature(null);
      setIncomingSharedPdf(null);
    };
  }, [room?.id, token, user?.id]);

  const localUserId = String(user?.id ?? "");
  const liveRoomPartner =
    roomPresence.find((u) => String(u.userId) !== localUserId) || null;
  const hudPartner = liveRoomPartner
    ? { id: liveRoomPartner.userId, name: liveRoomPartner.name }
    : partner;
  const hudPartnerOnline = Boolean(liveRoomPartner);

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
  }, [setStudyTool, setScreenShareOpen, setAiOpen]);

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
        roomId: String(room?.id || ""),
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
        roomId: String(room?.id || ""),
        zone: studyZone,
        backendZone: studyZone,
      });
    }
    setAiOpen(false);
    setStudyTool(null);
    closeOverlay();
  }, [activeFeature, closeOverlay, dismissZoneFeature, socket]);

  const closeGardenRoom = useCallback(() => {
    const gardenZone =
      activeFeature?.zone || activeFeature?.backendZone || localZoneRef.current;
    if (activeFeature?.feature === "garden-call" && gardenZone) {
      dismissZoneFeature(gardenZone);
      socket?.emit("feature:close", {
        feature: "garden-call",
        roomId: String(room?.id || ""),
        zone: gardenZone,
        backendZone: gardenZone,
      });
    }
    closeOverlay();
  }, [activeFeature, closeOverlay, dismissZoneFeature, socket]);

  const activeFeatureZone =
    activeFeature?.zone || activeFeature?.backendZone || null;
  const isDismissedActiveZone =
    Boolean(activeFeatureZone) && dismissedZoneFeature === activeFeatureZone;
  const showMovementTutorial =
    Boolean(room) &&
    Boolean(character) &&
    isMobile &&
    pendingMovementTutorial;
  const tutorialStep = TUTORIAL_STEPS[tutorialStepIndex] || TUTORIAL_STEPS[0];

  useEffect(() => {
    if (!showMovementTutorial && tutorialStepIndex !== 0) {
      setTutorialStepIndex(0);
    }
  }, [showMovementTutorial, tutorialStepIndex]);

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

  function setMediaStream(stream) {
    mediaStreamRef.current = stream;
    console.log("[mic-debug][hud] media stream ref updated", {
      hasStream: Boolean(stream),
      audioTracks:
        stream?.getAudioTracks?.().map((t) => ({
          id: t.id,
          enabled: t.enabled,
          readyState: t.readyState,
        })) || [],
      videoTracks:
        stream?.getVideoTracks?.().map((t) => ({
          id: t.id,
          enabled: t.enabled,
          readyState: t.readyState,
        })) || [],
    });
  }

  const toggleMic = useCallback(async () => {
    if (activeCallControlsRef.current?.toggleMic) {
      await activeCallControlsRef.current.toggleMic();
      return;
    }
    setMicOn((value) => !value);
  }, [setMicOn]);

  const toggleCam = useCallback(async () => {
    if (activeCallControlsRef.current?.toggleCam) {
      await activeCallControlsRef.current.toggleCam();
      return;
    }
    setCamOn((value) => !value);
  }, [setCamOn]);

  async function loadSpaceData() {
    setLoading(true);
    try {
      const data = await getMyCouple();
      setCouple(data.couple);
      setRoom(data.room);
      setPartner(data.partner || null);
      setSpaceCode(data.couple?.invite_code || "");
    } catch {
      setCouple(null);
      setRoom(null);
      setPartner(null);
      setSpaceCode("");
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

  async function handleLeaveRoom() {
    try {
      socketRef.current?.emit("room:leave");
      await leaveCouple();
    } catch (e) {
      console.error("[room] leave failed", e?.message || e);
    } finally {
      try {
        if (user?.id && room?.id) {
          sessionStorage.removeItem(
            `togetherus-chat-session:${String(user.id)}:${String(room.id)}`,
          );
        }
      } catch {}
      closeAllOverlays();
      setChatOpen(false);
      setRoomJoined(false);
      setRoomPresence([]);
      setActiveFeature(null);
      setIncomingSharedPdf(null);
      setPartner(null);
      setSpaceCode("");
      setCouple(null);
      setRoom(null);
      setError(null);
      setJoinCodeInput("");
    }
  }

  function handleTutorialNext() {
    if (tutorialStepIndex >= TUTORIAL_STEPS.length - 1) {
      completeMovementTutorial();
      return;
    }
    setTutorialStepIndex((current) => current + 1);
  }

  function handleTutorialBack() {
    setTutorialStepIndex((current) => Math.max(0, current - 1));
  }

  function copyInvite() {
    if (!spaceCode) return;
    navigator.clipboard.writeText(spaceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function shareInviteLink() {
    if (!spaceCode) return;
    const inviteLink = `${window.location.origin}/invite/${spaceCode}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Join my TogetherUs room",
          text: "Join my TogetherUs room using this invite link.",
          url: inviteLink,
        });
        return;
      }
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.warn("[invite] share failed", error?.message || error);
    }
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
  const topBarHeight = isMobile ? 56 : 48;
  const bottomBarHeight = isMobile ? 78 : 88;

  return (
    <div
      style={{
        width: "100vw",
        height: "100dvh",
        minHeight: "100dvh",
        background: "#0a0a12",
        position: "relative",
        overflow: "hidden",
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}>
      {/* Gather-style HUD (top bar + bottom toolbar) */}
      <GameHUD
        spaceCode={spaceCode}
        roomName="Your Space"
        partner={hudPartner}
        partnerOnline={hudPartnerOnline}
        onCopyInvite={copyInvite}
        onShareInviteLink={shareInviteLink}
        onChangeSpace={handleSwitchSpaceFromHUD}
        onLeaveRoom={handleLeaveRoom}
        micOn={micOn}
        onToggleMic={toggleMic}
        onOpenSettings={() => setSettingsOpen(true)}
        pipOpen={pipOpen}
        onTogglePip={togglePipCall}
        chatOpen={chatOpen}
        onToggleChat={toggleChat}
        unreadCount={unreadCount}
      />

      {/* Copy feedback toast */}
      {copied && (
        <div
          style={{
            position: "fixed",
            top: topBarHeight + 12,
            right: isMobile ? 12 : 20,
            background: "rgba(34,197,94,0.15)",
            border: "1px solid rgba(34,197,94,0.4)",
            color: "#4ade80",
            borderRadius: 10,
            padding: isMobile ? "9px 14px" : "10px 18px",
            fontSize: isMobile ? 12 : 13,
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
          top: topBarHeight,
          left: 0,
          right: 0,
          bottom: bottomBarHeight,
          minHeight: 200,
          zIndex: 1,
        }}>
        {socket && (
          <Game
            roomId={room.id}
            layoutJson={room.layout_json}
            socket={socket}
            character={character}
            onFeatureZoneChange={openSyncedZoneFeature}
            onInteractionPromptChange={setMobileInteractionPrompt}
          />
        )}
      </div>

      {showMovementTutorial && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1015,
            background: "rgba(4, 6, 18, 0.72)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}>
          <style>{`
            @keyframes tutorial-joystick-finger {
              0%, 16% { transform: translate(0px, 0px) scale(1); opacity: 0; }
              20%, 34% { transform: translate(0px, 0px) scale(1); opacity: 1; }
              48%, 64% { transform: translate(34px, -28px) scale(0.96); opacity: 1; }
              82%, 100% { transform: translate(0px, 0px) scale(1); opacity: 0; }
            }
            @keyframes tutorial-joystick-knob {
              0%, 16% { transform: translate(0px, 0px); }
              20%, 34% { transform: translate(0px, 0px); }
              48%, 64% { transform: translate(26px, -22px); }
              82%, 100% { transform: translate(0px, 0px); }
            }
            @keyframes tutorial-joystick-ripple {
              0%, 18% { transform: scale(0.6); opacity: 0; }
              28% { transform: scale(1); opacity: 0.55; }
              50% { transform: scale(1.45); opacity: 0; }
              100% { transform: scale(1.45); opacity: 0; }
            }
            @keyframes tutorial-doubletap-finger {
              0%, 8% { transform: translate(0px, 0px) scale(1); opacity: 0; }
              12%, 20% { transform: translate(0px, 0px) scale(0.94); opacity: 1; }
              24%, 30% { transform: translate(0px, 0px) scale(1); opacity: 1; }
              38%, 46% { transform: translate(0px, 0px) scale(0.94); opacity: 1; }
              54%, 62% { transform: translate(0px, 0px) scale(1); opacity: 1; }
              74%, 100% { transform: translate(42px, -18px) scale(1); opacity: 0; }
            }
            @keyframes tutorial-doubletap-ripple-one {
              0%, 11% { transform: scale(0.55); opacity: 0; }
              14%, 24% { transform: scale(1.2); opacity: 0.55; }
              32%, 100% { transform: scale(1.7); opacity: 0; }
            }
            @keyframes tutorial-doubletap-ripple-two {
              0%, 35% { transform: scale(0.55); opacity: 0; }
              40%, 50% { transform: scale(1.2); opacity: 0.55; }
              58%, 100% { transform: scale(1.7); opacity: 0; }
            }
            @keyframes tutorial-character-walk {
              0%, 44% { transform: translate(0px, 0px); }
              68%, 100% { transform: translate(72px, -26px); }
            }
            @keyframes tutorial-text-glow {
              0%, 100% { opacity: 0.75; }
              50% { opacity: 1; }
            }
            @keyframes tutorial-zone-pulse {
              0%, 100% { box-shadow: 0 0 0 0 rgba(255,255,255,0.16), 0 0 0 1px rgba(255,255,255,0.08) inset; }
              50% { box-shadow: 0 0 0 10px rgba(255,255,255,0), 0 0 0 2px rgba(255,255,255,0.3) inset; }
            }
          `}</style>
          <div
            style={{
              width: "min(100%, 420px)",
              borderRadius: 24,
              border: "1px solid rgba(255,255,255,0.12)",
              background:
                "linear-gradient(180deg, rgba(20,24,42,0.96), rgba(11,14,27,0.98))",
              boxShadow: "0 24px 80px rgba(0,0,0,0.45)",
              padding: 20,
              color: "#f8fafc",
            }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "6px 10px",
                borderRadius: 999,
                background: "rgba(45, 212, 191, 0.14)",
                color: "#99f6e4",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginBottom: 14,
              }}>
              Movement Tutorial
            </div>
            <h2
              style={{
                margin: 0,
                marginBottom: 10,
                fontSize: 22,
                lineHeight: 1.2,
              }}>
              {tutorialStep.title}
            </h2>
            <p
              style={{
                margin: 0,
                marginBottom: 18,
                color: "rgba(226,232,240,0.82)",
                fontSize: 14,
                lineHeight: 1.6,
              }}>
              {tutorialStep.description}
            </p>

            {tutorialStep.kind === "movement" ? (
              <div style={{ display: "grid", gap: 14, marginBottom: 20 }}>
                <div
                  style={{
                    borderRadius: 18,
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    padding: 14,
                  }}>
                  <div
                    style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
                    Joystick movement
                  </div>
                  <div
                    style={{
                      position: "relative",
                      height: 140,
                      borderRadius: 16,
                      overflow: "hidden",
                      marginBottom: 10,
                      background:
                        "linear-gradient(180deg, #1d4ed8 0%, #172554 24%, #0f172a 24%, #0f172a 100%)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}>
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        backgroundImage:
                          "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
                        backgroundSize: "24px 24px",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        left: 24,
                        bottom: 22,
                        width: 84,
                        height: 84,
                        borderRadius: "50%",
                        background: "rgba(15,23,42,0.5)",
                        border: "2px solid rgba(255,255,255,0.14)",
                        boxShadow: "inset 0 0 28px rgba(255,255,255,0.08)",
                      }}>
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          borderRadius: "50%",
                          border: "2px solid rgba(94,234,212,0.45)",
                          animation:
                            "tutorial-joystick-ripple 2.6s ease-in-out infinite",
                        }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          left: "50%",
                          top: "50%",
                          width: 34,
                          height: 34,
                          marginLeft: -17,
                          marginTop: -17,
                          borderRadius: "50%",
                          background:
                            "linear-gradient(135deg, #5eead4, #14b8a6)",
                          boxShadow: "0 6px 16px rgba(20,184,166,0.35)",
                          animation:
                            "tutorial-joystick-knob 2.6s ease-in-out infinite",
                        }}
                      />
                    </div>
                    <div
                      style={{
                        position: "absolute",
                        left: 52,
                        bottom: 48,
                        width: 28,
                        height: 40,
                        borderRadius: "18px 18px 14px 14px",
                        background:
                          "linear-gradient(180deg, #fde68a, #f59e0b)",
                        boxShadow: "0 8px 24px rgba(0,0,0,0.28)",
                        animation:
                          "tutorial-joystick-finger 2.6s ease-in-out infinite",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        left: 48,
                        bottom: 44,
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        background: "#fef3c7",
                        animation:
                          "tutorial-joystick-finger 2.6s ease-in-out infinite",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        right: 20,
                        top: 18,
                        maxWidth: 142,
                        padding: "8px 10px",
                        borderRadius: 12,
                        background: "rgba(15,23,42,0.76)",
                        border: "1px solid rgba(94,234,212,0.24)",
                        color: "#ccfbf1",
                        fontSize: 11,
                        fontWeight: 700,
                        lineHeight: 1.45,
                        animation:
                          "tutorial-text-glow 1.8s ease-in-out infinite",
                      }}>
                      Press and hold, then drag to steer.
                    </div>
                  </div>
                  <div
                    style={{
                      color: "rgba(226,232,240,0.8)",
                      fontSize: 13,
                      lineHeight: 1.55,
                    }}>
                    A virtual joystick appears where your finger lands. Keep
                    holding and drag it to move.
                  </div>
                </div>

                <div
                  style={{
                    borderRadius: 18,
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    padding: 14,
                  }}>
                  <div
                    style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
                    Double tap movement
                  </div>
                  <div
                    style={{
                      position: "relative",
                      height: 140,
                      borderRadius: 16,
                      overflow: "hidden",
                      marginBottom: 10,
                      background:
                        "linear-gradient(180deg, #2563eb 0%, #1e3a8a 22%, #14532d 22%, #166534 100%)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}>
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        backgroundImage:
                          "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
                        backgroundSize: "24px 24px",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        left: 28,
                        bottom: 28,
                        width: 18,
                        height: 18,
                        borderRadius: 6,
                        background: "linear-gradient(135deg, #f9a8d4, #ec4899)",
                        boxShadow: "0 5px 14px rgba(236,72,153,0.35)",
                        animation:
                          "tutorial-character-walk 2.8s ease-in-out infinite",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        right: 54,
                        top: 48,
                        width: 18,
                        height: 18,
                        borderRadius: "50%",
                        background: "rgba(255,255,255,0.16)",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        right: 53,
                        top: 47,
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        border: "2px solid rgba(196,181,253,0.85)",
                        animation:
                          "tutorial-doubletap-ripple-one 2.8s ease-out infinite",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        right: 53,
                        top: 47,
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        border: "2px solid rgba(196,181,253,0.85)",
                        animation:
                          "tutorial-doubletap-ripple-two 2.8s ease-out infinite",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        right: 48,
                        top: 22,
                        width: 28,
                        height: 40,
                        borderRadius: "18px 18px 14px 14px",
                        background:
                          "linear-gradient(180deg, #fde68a, #f59e0b)",
                        boxShadow: "0 8px 24px rgba(0,0,0,0.28)",
                        animation:
                          "tutorial-doubletap-finger 2.8s ease-in-out infinite",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        right: 44,
                        top: 18,
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        background: "#fef3c7",
                        animation:
                          "tutorial-doubletap-finger 2.8s ease-in-out infinite",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        left: 18,
                        top: 16,
                        maxWidth: 148,
                        padding: "8px 10px",
                        borderRadius: 12,
                        background: "rgba(15,23,42,0.76)",
                        border: "1px solid rgba(196,181,253,0.26)",
                        color: "#e9d5ff",
                        fontSize: 11,
                        fontWeight: 700,
                        lineHeight: 1.45,
                        animation:
                          "tutorial-text-glow 1.8s ease-in-out infinite",
                      }}>
                      Double tap a spot and your character walks there.
                    </div>
                  </div>
                  <div
                    style={{
                      color: "rgba(226,232,240,0.8)",
                      fontSize: 13,
                      lineHeight: 1.55,
                    }}>
                    Tap twice on any open tile on the map to send your character
                    there automatically.
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 14, marginBottom: 20 }}>
                <div
                  style={{
                    borderRadius: 18,
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    padding: 14,
                  }}>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      marginBottom: 10,
                    }}>
                    {tutorialStep.zoneLabel} screenshot
                  </div>
                  <div
                    style={{
                      position: "relative",
                      height: 220,
                      borderRadius: 16,
                      overflow: "hidden",
                      border: "1px solid rgba(255,255,255,0.08)",
                      background: "#0f172a",
                    }}>
                    <img
                      src={tutorialStep.screenshotSrc}
                      alt={`${tutorialStep.zoneLabel} screenshot`}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "contain",
                        display: "block",
                        background: "#000",
                      }}
                    />

                    <div
                      style={{
                        position: "absolute",
                        left: 10,
                        top: 10,
                        borderRadius: 999,
                        padding: "6px 10px",
                        background: "rgba(15,23,42,0.84)",
                        color: "#fff",
                        fontSize: 11,
                        fontWeight: 800,
                      }}>
                      {tutorialStep.shortLabel}
                    </div>
                  </div>

                  <div
                    style={{
                      borderRadius: 14,
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.06)",
                      padding: 12,
                    }}>
                    <div
                      style={{
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 700,
                        marginBottom: 4,
                      }}>
                      Showing screenshot: {tutorialStep.zoneLabel}
                    </div>
                    <div
                      style={{
                        color: "rgba(226,232,240,0.78)",
                        fontSize: 12,
                        lineHeight: 1.55,
                      }}>
                      Click next to move to the next room screenshot in the
                      tutorial flow.
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "center",
              }}>
              {tutorialStepIndex > 0 && (
                <button
                  type="button"
                  onClick={handleTutorialBack}
                  style={{
                    flex: "0 0 auto",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: 16,
                    padding: "14px 16px",
                    background: "rgba(255,255,255,0.06)",
                    color: "#f8fafc",
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}>
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={handleTutorialNext}
                style={{
                  flex: 1,
                  border: "none",
                  borderRadius: 16,
                  padding: "14px 16px",
                  background: "linear-gradient(135deg, #14b8a6, #0f766e)",
                  color: "#f8fafc",
                  fontSize: 14,
                  fontWeight: 800,
                  cursor: "pointer",
                }}>
                {tutorialStepIndex >= TUTORIAL_STEPS.length - 1
                  ? "Start exploring"
                  : "Next"}
              </button>
            </div>
          </div>
        </div>
      )}

      {mobileInteractionPrompt && (
        <button
          type="button"
          onClick={triggerMobileInteraction}
          style={{
            position: "fixed",
            left: "50%",
            bottom: isMobile
              ? "calc(max(env(safe-area-inset-bottom), 12px) + 84px)"
              : 108,
            transform: "translateX(-50%)",
            zIndex: 1006,
            border: "1px solid rgba(96,165,250,0.72)",
            background: "rgba(26,29,40,0.92)",
            color: "#fff",
            borderRadius: 999,
            padding: isMobile ? "11px 16px" : "12px 18px",
            minWidth: isMobile ? 170 : 196,
            maxWidth: "calc(100vw - 32px)",
            boxShadow: "0 12px 30px rgba(0,0,0,0.32)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            fontSize: isMobile ? 12 : 13,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            pointerEvents: "auto",
          }}>
          {mobileInteractionPrompt.label}
        </button>
      )}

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
                  top: topBarHeight,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  zIndex: 510,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "rgba(0,0,0,0.74)",
                  backdropFilter: "blur(6px)",
                }}
                onClick={(e) =>
                  e.target === e.currentTarget && closeStudyRoom()
                }>
                <div
                  style={{
                    width: isMobile ? "calc(100vw - 24px)" : "90%",
                    maxWidth: 440,
                    background: "#16162a",
                    border: "1px solid rgba(124,58,237,0.25)",
                    borderRadius: 16,
                    padding: isMobile ? 18 : 24,
                    boxShadow: "0 12px 60px rgba(0,0,0,0.7)",
                    maxHeight: `calc(100dvh - ${topBarHeight + 28}px)`,
                    overflowY: "auto",
                  }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 8,
                    }}>
                    <h3
                      style={{
                        color: "#e8e8f0",
                        margin: 0,
                        fontSize: isMobile ? 18 : 20,
                      }}>
                      Study Room
                    </h3>
                    <button
                      onClick={closeStudyRoom}
                      style={{
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.1)",
                        color: "#9ca3af",
                        cursor: "pointer",
                        fontSize: 16,
                        width: 30,
                        height: 30,
                        borderRadius: 8,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}>
                      ✕
                    </button>
                  </div>
                  <p
                    style={{
                      color: "#9ca3af",
                      margin: 0,
                      marginBottom: 18,
                      fontSize: isMobile ? 13 : 14,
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
              roomId={String(room.id)}
              onClose={closeOverlay}
              onMicStateChange={setMicOn}
              onCamStateChange={setCamOn}
              onControlsReady={registerCallControls}
              micOn={micOn}
              camOn={camOn}
            />
          )}
          {activeFeature?.feature === "garden-call" && (
            <GardenVideoCall
              socket={socket}
              roomId={String(room.id)}
              onClose={closeGardenRoom}
              onStreamReady={setMediaStream}
              onMicStateChange={setMicOn}
              onCamStateChange={setCamOn}
              onControlsReady={registerCallControls}
              micOn={micOn}
              camOn={camOn}
              myName={user?.name || user?.email || "You"}
              partnerName={hudPartner?.name || "Partner"}
            />
          )}
        </Suspense>
      </OverlayErrorBoundary>

      {/* Chat panel */}
      <Suspense fallback={null}>
        <AIChatPanel
          socket={socket}
          roomId={room.id}
          open={
            aiOpen || (activeFeature?.feature === "study" && studyTool === "ai")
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
        roomId={String(room.id)}
        peerUserId={liveRoomPartner?.userId || hudPartner?.id || null}
        socketConnected={socketConnected}
        roomJoined={roomJoined}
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

      {pipOpen && activeFeature?.feature !== "garden-call" && (
        <PipVideoCall
          socket={socket}
          roomId={String(room.id)}
          onClose={() => closePipCall()}
          myName={user?.name || user?.email?.split("@")[0] || "You"}
          partnerName={hudPartner?.name || "Partner"}
          micOn={micOn}
          camOn={camOn}
          onMicStateChange={setMicOn}
          onCamStateChange={setCamOn}
          onControlsReady={registerCallControls}
          mediaPlaying={
            !!(
              activeFeature?.feature === "watch" ||
              activeFeature?.feature === "music" ||
              isArcadeOpen ||
              musicOpen
            )
          }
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
