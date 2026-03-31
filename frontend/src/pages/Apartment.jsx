import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  lazy,
  Suspense,
} from "react";
import { useNavigate } from "react-router-dom";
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
import TutorialOverlay from "../components/TutorialOverlay";
import { useArcadeStore } from "../store/arcadeStore";
import ChatNotification from "../components/ChatNotification";
import { getTogetherMapData } from "../game/tiledMapData";
import { useOverlay } from "../context/OverlayContext";
import { SOCKET_ORIGIN } from "../lib/runtimeConfig";
import { motion } from "framer-motion";
import FloatingHearts from "../components/FloatingHearts";
import PixelNavBar from "../components/PixelNavBar";
import {
  PixelButton,
  PixelInput,
  PixelPanel,
  PixelDivider,
} from "../components/PixelUIComponents";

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
  music: {
    id: "music",
    feature: "music",
    name: "Listen Together",
    source: "zone",
    zone: "music",
    backendZone: "music",
  },
  ...MAP_ZONE_FEATURES,
};

const MAP_WIDE_VIDEO_FEATURE = {
  id: "map-video-call",
  feature: "video",
  name: "Video Call",
  source: "shared",
};

const TUTORIAL_STORAGE_PREFIX = "togetherus-apartment-tutorial-complete:";

function getTutorialStorageKey(user) {
  const identity =
    user?.id || user?._id || user?.email || user?.name || "guest-user";
  return `${TUTORIAL_STORAGE_PREFIX}${identity}`;
}

function hasCompletedTutorial(user) {
  try {
    return localStorage.getItem(getTutorialStorageKey(user)) === "true";
  } catch {
    return false;
  }
}

function markTutorialCompleted(user) {
  try {
    localStorage.setItem(getTutorialStorageKey(user), "true");
  } catch {}
}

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
  componentDidUpdate(prevProps) {
    // Auto-recover when the active overlay changes so a past crash doesn't poison future overlays.
    if (
      this.state.hasError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false });
    }
  }
  componentDidCatch(err) {
    console.error("[overlay crash]", err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          className="bg-cloud border-4 border-ink shadow-neo p-5"
          style={{
            position: "fixed",
            bottom: 100,
            right: 20,
            zIndex: 500,
          }}>
          <span className="font-pixel text-[10px] text-alert">Overlay crashed.</span>{" "}
          <button
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onClose?.();
            }}
            className="font-pixel text-[8px] text-action cursor-pointer bg-transparent border-none underline">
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
  const [isFullscreenActive, setIsFullscreenActive] = useState(
    Boolean(document.fullscreenElement),
  );
  const socketRef = useRef(null);
  const activeCallControlsRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const [activeFeature, setActiveFeature] = useState(null);
  const [localZone, setLocalZone] = useState(null);
  const localZoneRef = useRef(null);
  const [mobilePrompt, setMobilePrompt] = useState(null);
  const [dismissedZoneFeature, setDismissedZoneFeature] = useState(null);
  const dismissedZoneFeatureRef = useRef(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [roomPresenceNotice, setRoomPresenceNotice] = useState(null);
  const previousLivePartnerRef = useRef(null);
  const [watchMediaPlaying, setWatchMediaPlaying] = useState(false);
  const [musicMediaPlaying, setMusicMediaPlaying] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );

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
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const isArcadeOpen = useArcadeStore((s) => s.isArcadeOpen);
  const openArcade = useArcadeStore((s) => s.openArcade);
  const closeArcade = useArcadeStore((s) => s.closeArcade);
  const setIncomingGameSelect = useArcadeStore((s) => s.setIncomingGameSelect);
  const [copiedMessage, setCopiedMessage] = useState("Space Code copied!");
  const controlsLocked =
    tutorialOpen ||
    chatOpen ||
    emojiOpen ||
    screenShareOpen ||
    whiteboardOpen ||
    aiOpen ||
    musicOpen ||
    settingsOpen ||
    pipOpen ||
    Boolean(studyTool) ||
    isArcadeOpen ||
    Boolean(
      activeFeature?.feature === "watch" ||
        activeFeature?.feature === "music" ||
        activeFeature?.feature === "focus" ||
        activeFeature?.feature === "study" ||
        activeFeature?.feature === "video" ||
        activeFeature?.feature === "garden-call" ||
        activeFeature?.feature === "games"
    );

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener("resize", onResize);
    onResize();
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const onMobilePrompt = (event) => {
      setMobilePrompt(event.detail || null);
    };

    window.addEventListener("together:mobile-prompt", onMobilePrompt);
    setMobilePrompt(window.__togetherMobilePrompt || null);

    return () => {
      window.removeEventListener("together:mobile-prompt", onMobilePrompt);
    };
  }, []);

  useEffect(() => {
    if (!user || !room || !character) {
      setTutorialOpen(false);
      return;
    }

    setTutorialOpen(!hasCompletedTutorial(user));
  }, [character, room, user]);

  const completeTutorial = useCallback(() => {
    markTutorialCompleted(user);
    setTutorialOpen(false);
  }, [user]);

  const skipTutorial = useCallback(() => {
    markTutorialCompleted(user);
    setTutorialOpen(false);
  }, [user]);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    if (!socket?.on) return;

    const onWatchPlay = () => setWatchMediaPlaying(true);
    const onWatchPause = () => setWatchMediaPlaying(false);
    const onWatchLoad = () => setWatchMediaPlaying(false);
    const onMusicPlay = () => setMusicMediaPlaying(true);
    const onMusicPause = () => setMusicMediaPlaying(false);
    const onMusicLoad = () => setMusicMediaPlaying(false);

    socket.on("watch:play", onWatchPlay);
    socket.on("watch:pause", onWatchPause);
    socket.on("watch:load", onWatchLoad);
    socket.on("music:play", onMusicPlay);
    socket.on("music:pause", onMusicPause);
    socket.on("music:load", onMusicLoad);

    return () => {
      socket.off("watch:play", onWatchPlay);
      socket.off("watch:pause", onWatchPause);
      socket.off("watch:load", onWatchLoad);
      socket.off("music:play", onMusicPlay);
      socket.off("music:pause", onMusicPause);
      socket.off("music:load", onMusicLoad);
    };
  }, [socket]);

  useEffect(() => {
    const onWatchMediaState = (event) => {
      setWatchMediaPlaying(Boolean(event?.detail?.playing));
    };
    const onMusicMediaState = (event) => {
      setMusicMediaPlaying(Boolean(event?.detail?.playing));
    };

    window.addEventListener("together:watch-media-state", onWatchMediaState);
    window.addEventListener("together:music-media-state", onMusicMediaState);

    return () => {
      window.removeEventListener(
        "together:watch-media-state",
        onWatchMediaState,
      );
      window.removeEventListener(
        "together:music-media-state",
        onMusicMediaState,
      );
    };
  }, []);

  const registerCallControls = useCallback((controls) => {
    activeCallControlsRef.current = controls || null;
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

  const openWatchTogether = useCallback(() => {
    openSyncedZoneFeature(AUTO_ZONE_FEATURES.lounge);
  }, []);

  const openStudyTogether = useCallback(() => {
    setStudyTool(null);
    openSyncedZoneFeature(AUTO_ZONE_FEATURES.office);
  }, [setStudyTool]);

  const openListenTogether = useCallback(() => {
    setActiveFeature({
      id: "music",
      feature: "music",
      name: "Listen Together",
      source: "quick-action",
      zone: "music",
      backendZone: "music",
    });
  }, []);

  const openGamesPanel = useCallback(() => {
    openArcade("");
  }, [openArcade]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreenActive(
        Boolean(
          document.fullscreenElement ||
            document.body?.dataset?.togetherFullscreenFallback === "true",
        ),
      );
    };
    const onFullscreenFallback = (event) => {
      setIsFullscreenActive(Boolean(event.detail?.enabled));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("together:fullscreen-fallback", onFullscreenFallback);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener(
        "together:fullscreen-fallback",
        onFullscreenFallback,
      );
    };
  }, []);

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
    sock.on("music:close", () => {
      setMusicOpen(false);
      setActiveFeature((current) =>
        current?.feature === "music" ? null : current,
      );
    });
    sock.on("whiteboard:open", () => {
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
      setWhiteboardOpen(false);
      setStudyTool("whiteboard");
    });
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
      sock.off("music:close");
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
  const isWatchOverlayOpen = activeFeature?.feature === "watch";
  const isMusicOverlayOpen =
    activeFeature?.feature === "music" || Boolean(musicOpen);
  const isStudySessionOpen =
    activeFeature?.feature === "study" || Boolean(studyTool);
  const isFeaturePanelOpen = Boolean(
    activeFeature?.feature === "watch" ||
      isStudySessionOpen ||
      activeFeature?.feature === "music" ||
      activeFeature?.feature === "garden-call" ||
      activeFeature?.feature === "games",
  );
  const mediaPlayingInPip = Boolean(
    (isWatchOverlayOpen && watchMediaPlaying) ||
      (isMusicOverlayOpen && musicMediaPlaying) ||
      isArcadeOpen,
  );
  const mobileContextAction = (() => {
    if (
      !isMobileViewport ||
      !mobilePrompt?.feature ||
      isFeaturePanelOpen ||
      Boolean(studyTool)
    ) {
      return null;
    }

    switch (mobilePrompt.feature) {
      case "garden-call":
        return { feature: "garden-call", label: "Join Garden Call" };
      case "study":
        return { feature: "study", label: "Open Study Tools" };
      case "music":
        return { feature: "music", label: "Listen Together" };
      case "watch":
        return { feature: "watch", label: "Watch Together" };
      case "games":
        return { feature: "games", label: "Switch To PC To Play Games" };
      default:
        return null;
    }
  })();

  useEffect(() => {
    if (!isWatchOverlayOpen) {
      setWatchMediaPlaying(false);
    }
  }, [isWatchOverlayOpen]);

  useEffect(() => {
    if (!isMusicOverlayOpen) {
      setMusicMediaPlaying(false);
    }
  }, [isMusicOverlayOpen]);

  useEffect(() => {
    const previousLivePartner = previousLivePartnerRef.current;

    if (
      !previousLivePartner &&
      liveRoomPartner &&
      socketConnected &&
      room?.id
    ) {
      const partnerName = liveRoomPartner.name || "Your partner";
      const noticeId = `${Date.now()}-${partnerName}-joined`;
      setRoomPresenceNotice({
        id: noticeId,
        message: `${partnerName} joined the room.`,
        tone: "joined",
      });

      const timeoutId = setTimeout(() => {
        setRoomPresenceNotice((current) =>
          current?.id === noticeId ? null : current,
        );
      }, 4000);

      previousLivePartnerRef.current = liveRoomPartner;
      return () => clearTimeout(timeoutId);
    }

    if (
      previousLivePartner &&
      !liveRoomPartner &&
      socketConnected &&
      room?.id
    ) {
      const partnerName = previousLivePartner.name || "Your partner";
      const noticeId = `${Date.now()}-${partnerName}-left`;
      setRoomPresenceNotice({
        id: noticeId,
        message: `${partnerName} left the room.`,
        tone: "left",
      });

      const timeoutId = setTimeout(() => {
        setRoomPresenceNotice((current) =>
          current?.id === noticeId ? null : current,
        );
      }, 4000);

      previousLivePartnerRef.current = liveRoomPartner;
      return () => clearTimeout(timeoutId);
    }

    previousLivePartnerRef.current = liveRoomPartner;
    return undefined;
  }, [liveRoomPartner, room?.id, socketConnected]);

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
  const overlayResetKey = [
    activeFeature?.feature || "none",
    activeFeatureZone || "none",
    studyTool || "none",
    musicOpen ? "music" : "nomusic",
    screenShareOpen ? "share" : "noshare",
  ].join(":");

  useEffect(() => {
    if (activeFeature?.feature !== "study" && !studyTool) {
      setStudyTool(null);
    }
  }, [activeFeature?.feature, studyTool]);

  // When this user opens music via the zone interaction, notify partner
  useEffect(() => {
    if (activeFeature?.feature === "music" && socket) {
      socket.emit("music:open");
    }
  }, [activeFeature?.feature, socket]);

  const closeMusicRoom = useCallback(() => {
    setMusicOpen(false);
    setActiveFeature((current) =>
      current?.feature === "music" ? null : current,
    );
    socket?.emit("music:close");
  }, [socket]);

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

  function copyInvite() {
    if (!spaceCode) return;
    navigator.clipboard.writeText(spaceCode);
    setCopiedMessage("Space Code copied!");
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
      setCopiedMessage("Invite link copied!");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.warn("[invite] share failed", error?.message || error);
    }
  }

  async function handleLogout() {
    await handleLeaveRoom();
    logout();
    navigate("/login", { replace: true });
  }

  // ── Loading screen ─────────────────────────────────────────
  if (loading) {
    return (
      <div className="w-screen h-screen bg-sky flex flex-col items-center justify-center gap-5">
        <div className="w-8 h-8 border-4 border-ink/20 border-t-ink" style={{ animation: 'spin 0.9s linear infinite' }} />
        <span className="font-pixel text-[8px] text-ink/40 tracking-widest">
          Loading space…
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── No couple yet: onboarding screen ───────────────────────
  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-y-auto bg-sky page-scroll">
        <PixelNavBar />
        <FloatingHearts count={12} />

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full max-w-lg z-10"
        >
          <PixelPanel className="p-8 md:p-10 flex flex-col justify-center text-center">
            <div style={{ fontSize: 56, marginBottom: 16 }}>🏠</div>
            <h2 className="font-pixel text-base text-ink mb-4 leading-relaxed my-3">
              Join or Create a Space
            </h2>
            <p className="font-sans text-ink/70 text-sm leading-relaxed mb-8">
              Create a new shared world, or enter your partner's Space Code to
              join theirs.
            </p>
            {error && (
              <div className="bg-alert/15 border-4 border-alert text-alert px-4 py-3 text-sm mb-4 font-sans text-left">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-6">
              <PixelButton
                onClick={handleCreateCouple}
                disabled={creating || joining}
                id="create-couple-btn"
                variant="action"
                className="w-full py-4 text-[10px]"
              >
                {creating ? '✨ CREATING…' : '✨ CREATE NEW SPACE'}
              </PixelButton>

              <PixelDivider label="OR" />

              <div className="flex flex-col sm:flex-row gap-3">
                <PixelInput
                  type="text"
                  placeholder="Enter Space Code..."
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  className="flex-1"
                />
                <PixelButton
                  onClick={handleJoinSpace}
                  disabled={joining || creating || !joinCodeInput.trim()}
                  variant="primary"
                  className="w-full sm:w-auto px-6 text-[10px]"
                >
                  {joining ? 'JOINING…' : 'JOIN'}
                </PixelButton>
              </div>
            </div>
          </PixelPanel>
        </motion.div>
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
      className={`w-screen h-screen relative overflow-hidden ${
        isFullscreenActive ? "bg-ink" : "bg-[#5cb8ff]"
      }`}
    >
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
        onLogout={handleLogout}
        onOpenAbout={() => navigate("/aboutUs")}
        onOpenSettings={() => setSettingsOpen(true)}
        pipOpen={pipOpen}
        onTogglePip={togglePipCall}
        chatOpen={chatOpen}
        onToggleChat={toggleChat}
        unreadCount={unreadCount}
        hideBottomToolbar={activeFeature?.feature === "garden-call"}
        hideBottomStrip={
          activeFeature?.feature === "games" ||
          isArcadeOpen
        }
        mobileContextAction={mobileContextAction}
        onOpenWatch={openWatchTogether}
        onOpenStudy={openStudyTogether}
        onOpenMusic={openListenTogether}
        onOpenGames={openGamesPanel}
      />

      {/* Copy feedback toast */}
      {copied && (
        <div
          className="bg-action border-4 border-ink text-cloud font-pixel text-[10px] px-4 py-3 shadow-neo"
          style={{
            position: 'fixed',
            top: 64,
            right: 20,
            zIndex: 12050,
          }}>
          ✓ {copiedMessage}
        </div>
      )}

      {roomPresenceNotice && (
        <div
          className={`border-4 border-ink text-cloud font-pixel text-[10px] px-4 py-3 shadow-neo ${
            roomPresenceNotice.tone === "joined" ? "bg-grass" : "bg-alert"
          }`}
          style={{
            position: "fixed",
            top: 56,
            right: 20,
            zIndex: 4000,
            maxWidth: 260,
          }}
        >
          {roomPresenceNotice.message}
        </div>
      )}

      {/* Full-screen Phaser canvas (padded for top/bottom HUD) */}
      <div
        className={isFullscreenActive ? "fixed inset-0 z-40 bg-ink" : ""}
        style={{
          position: isFullscreenActive ? "fixed" : "absolute",
          top: isFullscreenActive ? 0 : 48,
          left: 0,
          right: 0,
          bottom: isFullscreenActive ? 0 : isMobileViewport ? 76 : 88,
          minHeight: 200,
          zIndex: isFullscreenActive ? 40 : 1,
        }}>
        {socket && (
          <Game
            roomId={room.id}
            layoutJson={room.layout_json}
            socket={socket}
            character={character}
            controlsLocked={controlsLocked}
            onFeatureZoneChange={openSyncedZoneFeature}
          />
        )}
      </div>

      <OverlayErrorBoundary onClose={closeOverlay} resetKey={overlayResetKey}>
        <Suspense key={overlayResetKey} fallback={null}>
          {activeFeature?.feature === "watch" && !isDismissedActiveZone && (
            <WatchMode
              socket={socket}
              roomId={room.id}
              isFullscreen={isFullscreenActive}
              onClose={closeWatchRoom}
            />
          )}
          {(musicOpen || activeFeature?.feature === "music") && (
            <MusicPlayer
              socket={socket}
              isFullscreen={isFullscreenActive}
              onClose={closeMusicRoom}
            />
          )}
          {activeFeature?.feature === "focus" && (
            <FocusMode
              socket={socket}
              roomId={room.id}
              isFullscreen={isFullscreenActive}
              onClose={closeOverlay}
            />
          )}
          {isStudySessionOpen &&
            !studyTool &&
            !isDismissedActiveZone && (
              <div
                className="fixed inset-0 z-[1202] flex items-center justify-center"
                style={{ top: isFullscreenActive ? 0 : 48, background: 'rgba(0,0,0,0.74)', backdropFilter: 'blur(6px)' }}
                onClick={(e) =>
                  e.target === e.currentTarget && closeStudyRoom()
                }
                onTouchStart={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="bg-cloud border-4 border-ink shadow-neo-lg p-6 w-[90%] max-w-[440px]">
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-pixel text-sm text-ink m-0">
                      Study Room
                    </h3>
                    <button
                      onClick={closeStudyRoom}
                      className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
                      ✕
                    </button>
                  </div>
                  <p className="font-sans text-ink/50 text-sm mb-4 m-0">
                    Choose how you want to collaborate.
                  </p>
                  <div className="grid gap-3">
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        setActiveFeature((current) =>
                          current?.feature === "study"
                            ? current
                            : { ...AUTO_ZONE_FEATURES.office, source: "study-local" },
                        );
                        setStudyTool("focus");
                        socket?.emit("focus:open");
                      }}
                      onTouchEnd={(e) => {
                        e.preventDefault();
                        setActiveFeature((current) =>
                          current?.feature === "study"
                            ? current
                            : { ...AUTO_ZONE_FEATURES.office, source: "study-local" },
                        );
                        setStudyTool("focus");
                        socket?.emit("focus:open");
                      }}
                      className="border-4 border-ink bg-action/10 text-ink px-4 py-3 text-left cursor-pointer font-pixel text-[10px] uppercase shadow-neo-sm active:translate-y-0.5 md:hover:bg-action md:hover:text-cloud">
                      Pomodoro Timer
                    </button>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        setActiveFeature((current) =>
                          current?.feature === "study"
                            ? current
                            : { ...AUTO_ZONE_FEATURES.office, source: "study-local" },
                        );
                        setStudyTool("whiteboard");
                        socket?.emit("whiteboard:open");
                      }}
                      onTouchEnd={(e) => {
                        e.preventDefault();
                        setActiveFeature((current) =>
                          current?.feature === "study"
                            ? current
                            : { ...AUTO_ZONE_FEATURES.office, source: "study-local" },
                        );
                        setStudyTool("whiteboard");
                        socket?.emit("whiteboard:open");
                      }}
                      className="border-4 border-ink bg-sunny/20 text-ink px-4 py-3 text-left cursor-pointer font-pixel text-[10px] uppercase shadow-neo-sm active:translate-y-0.5 md:hover:bg-sunny">
                      Whiteboard
                    </button>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        setActiveFeature((current) =>
                          current?.feature === "study"
                            ? current
                            : { ...AUTO_ZONE_FEATURES.office, source: "study-local" },
                        );
                        setStudyTool("pdf");
                      }}
                      onTouchEnd={(e) => {
                        e.preventDefault();
                        setActiveFeature((current) =>
                          current?.feature === "study"
                            ? current
                            : { ...AUTO_ZONE_FEATURES.office, source: "study-local" },
                        );
                        setStudyTool("pdf");
                      }}
                      className="border-4 border-ink bg-sky/30 text-ink px-4 py-3 text-left cursor-pointer font-pixel text-[10px] uppercase shadow-neo-sm active:translate-y-0.5 md:hover:bg-sky">
                      PDF Study Viewer
                    </button>
                  </div>
                </div>
              </div>
            )}
          {isStudySessionOpen &&
            studyTool === "focus" && (
              <FocusMode
                socket={socket}
                roomId={room.id}
                isFullscreen={isFullscreenActive}
                onClose={closeStudyRoom}
              />
            )}
          {isStudySessionOpen &&
            studyTool === "whiteboard" && (
              <Whiteboard
                socket={socket}
                roomId={room.id}
                boardKey="whiteboard"
                title="Shared Whiteboard"
                isFullscreen={isFullscreenActive}
                onClose={() => {
                  socket?.emit("whiteboard:close");
                  closeStudyRoom();
                }}
              />
            )}
          {isStudySessionOpen &&
            studyTool === "pdf" && (
              <PDFStudyPanel
                socket={socket}
                roomId={room.id}
                initialSharedPdf={incomingSharedPdf}
                isFullscreen={isFullscreenActive}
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
              chatOpen={chatOpen}
              onToggleChat={toggleChat}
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
        zIndex={activeFeature?.feature === "garden-call" ? 12000 : 900}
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
          mediaPlaying={mediaPlayingInPip}
        />
      )}

      <GameInvitePopup />

      <TutorialOverlay
        open={tutorialOpen}
        onComplete={completeTutorial}
        onSkip={skipTutorial}
        isMobile={isMobileViewport}
      />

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
