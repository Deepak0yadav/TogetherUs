import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  lazy,
  Suspense,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  getMyCouple,
  getRoom,
  createCouple,
  joinCouple,
  updateProfile,
  heartbeatLobby,
  reactivateLobbySlot,
  getPrivateRoomOriginLobby,
} from "../api/client";
import { useAuthStore } from "../store/authStore";
import { getCharacterById } from "../game/characters.config";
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
import { useMediaStore } from "../store/mediaStore";
import ChatNotification from "../components/ChatNotification";
import SupportPayment from "../components/SupportPayment";
import {
  getTogetherMapData,
  getTogetherSpawnPoint,
  isTogetherLegacyOutdoorSpawnPoint,
} from "../game/tiledMapData";
import { TILE_SIZE } from "../game/config";
import { useOverlay } from "../context/OverlayContext";
import { API_ORIGIN, SOCKET_ORIGIN } from "../lib/runtimeConfig";
import { trackEvent } from "../lib/analytics";
import { motion } from "framer-motion";
import { Home, Users, Lock, Plus, LogIn, ArrowRight, Copy } from "lucide-react";
import FloatingHearts from "../components/FloatingHearts";
import PixelNavBar from "../components/PixelNavBar";
import {
  PixelButton,
  PixelPanel,
} from "../components/PixelUIComponents";

const WatchMode = lazy(() => import("../components/WatchMode"));
const FocusMode = lazy(() => import("../components/FocusMode"));
const ProximityVideo = lazy(() => import("../components/ProximityVideo"));
const loadWhiteboard = () => import("../components/Whiteboard");
const Whiteboard = lazy(loadWhiteboard);
const PDFStudyPanel = lazy(() => import("../components/PDFStudyPanel"));
const GardenVideoCall = lazy(() => import("../components/GardenVideoCall"));

const LOBBY_INVITE_SPAWN_KEY = "lobbyInviteSpawn";
const LOBBY_INVITE_CHARACTER_KEY = "lobbyInviteCharacter";

function normalizeInviteGender(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "female" || normalized === "girl" || normalized === "girl2"
    ? "female"
    : "male";
}

function normalizeLobbyInviteSpawn(rawSpawn) {
  if (!rawSpawn || typeof rawSpawn !== "object") return null;
  const rawCharacter = rawSpawn.character;
  let character = null;
  if (rawCharacter && typeof rawCharacter === "object") {
    character = {
      ...rawCharacter,
      gender: normalizeInviteGender(rawCharacter.gender),
      palette: rawCharacter.palette || "default",
    };
  } else if (rawCharacter !== undefined) {
    character = {
      gender: normalizeInviteGender(rawCharacter),
      palette: "default",
    };
  }
  const position =
    rawSpawn.position &&
    typeof rawSpawn.position.x === "number" &&
    typeof rawSpawn.position.y === "number"
      ? rawSpawn.position
      : null;

  return { character, position };
}

function readLobbyInviteSpawn() {
  try {
    const raw = sessionStorage.getItem(LOBBY_INVITE_SPAWN_KEY);
    if (!raw) return null;
    return normalizeLobbyInviteSpawn(JSON.parse(raw));
  } catch {
    return null;
  }
}

function readLobbyInviteCharacter() {
  try {
    const raw = sessionStorage.getItem(LOBBY_INVITE_CHARACTER_KEY);
    if (!raw) return null;
    return normalizeLobbyInviteSpawn({ character: JSON.parse(raw) })?.character;
  } catch {
    try {
      const raw = sessionStorage.getItem(LOBBY_INVITE_CHARACTER_KEY);
      return raw ? normalizeLobbyInviteSpawn({ character: raw })?.character : null;
    } catch {
      return null;
    }
  }
}

function clearLobbyInviteRoomStorage() {
  try {
    sessionStorage.removeItem(LOBBY_INVITE_SPAWN_KEY);
    sessionStorage.removeItem(LOBBY_INVITE_CHARACTER_KEY);
  } catch {}
}

const SOCKET_URL = SOCKET_ORIGIN;
const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api` : "/api";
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

const MOBILE_BOTTOM_UI_HEIGHT = 76;
const MOBILE_ACTION_BUTTON_BOTTOM = 84;
const TABLET_VIEWPORT_MIN = 768;
const TABLET_VIEWPORT_MAX = 1023;

function getMobileZoneActionDisplay(zoneAction) {
  const feature = String(zoneAction?.feature || "").trim();
  const zone = String(zoneAction?.backendZone || zoneAction?.zone || "").trim();
  const prompt = String(zoneAction?.hintText || "").trim();
  const promptMatch = prompt.match(/^press\s+x\s+to\s+(.+)$/i);
  const normalizedPrompt = (promptMatch?.[1] || prompt).trim().toLowerCase();

  if (feature === "garden-call" || zone === "garden") {
    return "PRESS TO START\nGARDEN VIDEO CALL";
  }
  if (feature === "music") {
    return "PRESS TO LISTEN\nMUSIC TOGETHER";
  }
  if (feature === "games") {
    return "PRESS TO PLAY\nTOGETHER";
  }
  if (feature === "watch" || zone === "lounge") {
    return "PRESS TO WATCH\nTOGETHER";
  }
  if (feature === "study" || zone === "office") {
    return "PRESS TO OPEN\nSTUDY TOOLS";
  }

  if (normalizedPrompt === "listen together") {
    return "PRESS TO LISTEN\nMUSIC TOGETHER";
  }
  if (normalizedPrompt === "play together") {
    return "PRESS TO PLAY\nTOGETHER";
  }
  if (normalizedPrompt === "watch together") {
    return "PRESS TO WATCH\nTOGETHER";
  }
  if (normalizedPrompt === "open study tools") {
    return "PRESS TO OPEN\nSTUDY TOOLS";
  }
  if (normalizedPrompt === "start garden video call") {
    return "PRESS TO START\nGARDEN VIDEO CALL";
  }

  return ((promptMatch?.[1] || prompt).trim() || "INTERACT").toUpperCase();
}

function detectMobileViewport() {
  if (typeof window === "undefined") return false;

  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches;
  const touchCapable =
    "ontouchstart" in window ||
    (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0);
  const viewportWidth = Math.min(
    window.innerWidth || Number.MAX_SAFE_INTEGER,
    window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
  );

  return Boolean(
    mobileUa || coarsePointer || touchCapable || viewportWidth < 768,
  );
}

function detectTabletViewport() {
  if (typeof window === "undefined") return false;

  const viewportWidth = Math.min(
    window.innerWidth || Number.MAX_SAFE_INTEGER,
    window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
  );

  return (
    viewportWidth >= TABLET_VIEWPORT_MIN && viewportWidth <= TABLET_VIEWPORT_MAX
  );
}

const TUTORIAL_STORAGE_PREFIX = "togetherus-apartment-tutorial-complete:";

function getTutorialStorageKey(user) {
  const identity = user?.id || user?._id || user?.email || null;
  if (!identity) return null;
  return `${TUTORIAL_STORAGE_PREFIX}${identity}`;
}

function hasCompletedTutorial(user) {
  try {
    const key = getTutorialStorageKey(user);
    if (!key) return false;
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function markTutorialCompleted(user) {
  try {
    const key = getTutorialStorageKey(user);
    if (!key) return;
    localStorage.setItem(key, "true");
  } catch {}
}

function isSyncedZoneFeature(feature) {
  return (
    feature === "watch" || feature === "study" || feature === "garden-call"
  );
}

function isGardenCallFeature(feature) {
  return feature?.feature === "garden-call";
}

function captureGardenMediaState(feature) {
  if (!isGardenCallFeature(feature)) return;
  useMediaStore.getState().capturePreviousMediaState();
}

function applyGardenMediaStateToPip({ resetToDefault = false } = {}) {
  const mediaStore = useMediaStore.getState();
  if (resetToDefault) {
    mediaStore.resetMediaStateToDefault();
    return;
  }
  mediaStore.requestMediaStateApply();
}

function OverlayLoadingFallback({
  label = "Loading...",
  isFullscreen = false,
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{
        top: isFullscreen ? 0 : 48,
        background: "rgba(0,0,0,0.74)",
        backdropFilter: "blur(6px)",
      }}>
      <div className="bg-cloud border-4 border-ink shadow-neo p-5 flex flex-col items-center gap-3">
        <div
          className="w-8 h-8 border-4 border-ink/20 border-t-ink"
          style={{ animation: "spin 0.9s linear infinite" }}
        />
        <span
          className="font-pixel text-[10px] text-ink uppercase"
          style={{ letterSpacing: "0.08em" }}>
          {label}
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    </div>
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
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }
  componentDidCatch(err) {}
  render() {
    if (this.state.hasError) {
      return (
        <div
          className="bg-cloud border-4 border-ink shadow-neo p-5 max-w-[300px]"
          style={{
            position: "fixed",
            bottom: 100,
            right: 20,
            zIndex: 500,
          }}>
          <div className="font-pixel text-[10px] text-alert uppercase leading-relaxed">
            Overlay crashed.
            <br />
            Please refresh the page.
          </div>
          <div className="flex gap-2 mt-3">
            <button
              onClick={() => window.location.reload()}
              className="font-pixel text-[9px] px-3 py-2 bg-sunny border-2 border-ink text-ink cursor-pointer">
              Refresh
            </button>
            <button
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onClose?.();
              }}
              className="font-pixel text-[9px] px-3 py-2 bg-cloud border-2 border-ink text-action cursor-pointer">
              Close
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Apartment() {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const autoJoinRequested =
    location.state?.autoJoin === true ||
    searchParams.get("autoJoin") === "1";
  const isLobbyInviteRoom =
    location.state?.lobbyInviteRoom === true ||
    searchParams.get("inviteSession") === "1";
  const [showCreateFlow, setShowCreateFlow] = useState(
    searchParams.get("forceNew") === "true",
  );
  const [showSelectionScreen, setShowSelectionScreen] = useState(() => {
    if (autoJoinRequested) return false;
    try {
      return sessionStorage.getItem("togetherus-in-room") !== "true";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      if (!showSelectionScreen) {
        sessionStorage.setItem("togetherus-in-room", "true");
      } else {
        sessionStorage.removeItem("togetherus-in-room");
      }
    } catch {}
  }, [showSelectionScreen]);

  // Origin lobby — set when this is a lobby-invite room so we can return the user there
  const [originLobby, setOriginLobby] = useState(null); // { lobbyId, lobbyName }
  const originLobbyHeartbeatRef = useRef(null);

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
  const [notice, setNotice] = useState(null);
  const [copied, setCopied] = useState(false);
  const [roomType, setRoomType] = useState(null);
  const [lobbyInviteSpawn] = useState(() => readLobbyInviteSpawn());
  const [lobbyInviteCharacter] = useState(() => readLobbyInviteCharacter());
  const [character, setCharacter] = useState(() => {
    if (lobbyInviteCharacter) return lobbyInviteCharacter;
    try {
      const stored = JSON.parse(localStorage.getItem("togetheros-character"));
      if (stored) return stored;
    } catch {}
    // Fallback: reconstruct from auth store when localStorage was cleared.
    // Prevents the character-select gate from re-appearing for users whose
    // hasSelectedCharacter flag is true but whose local storage was wiped.
    const storedUser = useAuthStore.getState().user;
    if (storedUser?.selectedCharacterId) {
      const charDef = getCharacterById(storedUser.selectedCharacterId);
      if (charDef) {
        const reconstructed = {
          gender: charDef.gender,
          palette: 'amber',
          name: storedUser.name || '',
          selectedCharacterId: charDef.id,
        };
        try { localStorage.setItem("togetheros-character", JSON.stringify(reconstructed)); } catch {}
        return reconstructed;
      }
    }
    return null;
  });
  useEffect(() => {
    if (!lobbyInviteSpawn) return;
    try {
      sessionStorage.removeItem(LOBBY_INVITE_SPAWN_KEY);
    } catch {}
  }, [lobbyInviteSpawn]);
  const [socket, setSocket] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [roomJoined, setRoomJoined] = useState(false);
  const [roomPresence, setRoomPresence] = useState([]);
  const [isFullscreenActive, setIsFullscreenActive] = useState(
    Boolean(document.fullscreenElement),
  );
  const socketRef = useRef(null);
  // Tracks whether the user explicitly left the room (vs. network disconnect).
  // Prevents socket.io auto-reconnect from silently re-emitting room:join and
  // making User B see a ghost "partner auto-joined" event.
  const hasLeftIntentionallyRef = useRef(false);
  const copyNoticeTimeoutRef = useRef(null);
  const noticeTimeoutRef = useRef(null);
  const activeCallControlsRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const latestPdfRevisionRef = useRef(0);
  const [activeFeature, setActiveFeature] = useState(null);
  const [localZone, setLocalZone] = useState(null);
  const [activeInteractableZone, setActiveInteractableZone] = useState(null);
  const localZoneRef = useRef(null);
  const [dismissedZoneFeature, setDismissedZoneFeature] = useState(null);
  const dismissedZoneFeatureRef = useRef(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [studyMenuHelpOpen, setStudyMenuHelpOpen] = useState(false);
  const [gamesMobileNoticeOpen, setGamesMobileNoticeOpen] = useState(false);
  const [roomPresenceNotice, setRoomPresenceNotice] = useState(null);
  const previousLivePartnerRef = useRef(null);
  const roomPresenceNoticeTimeoutRef = useRef(null);
  // Grace period: when partner socket disconnects we wait 30s before treating it as a real leave.
  const partnerGraceTimerRef = useRef(null);
  // Set to true when we receive `partner_left_room` (intentional leave) so we skip the grace wait.
  const partnerLeftIntentionallyRef = useRef(false);
  // null → no issue | 'grace' → reconnecting... | { partnerName } → show "wandered off" overlay
  const [partnerLeftState, setPartnerLeftState] = useState(null);
  const [partnerLeftCountdown, setPartnerLeftCountdown] = useState(5);
  const partnerLeftCountdownRef = useRef(null);
  const [watchMediaPlaying, setWatchMediaPlaying] = useState(false);
  const [musicMediaPlaying, setMusicMediaPlaying] = useState(false);
  const chatOpenRef = useRef(false);
  const lastTrackedFeatureRef = useRef("");
  const sessionIdRef = useRef(null);

  // Persist private room info so a page refresh can rejoin without losing the session.
  useEffect(() => {
    if (!isLobbyInviteRoom || !room?.id) return;
    try {
      sessionStorage.setItem(
        "togetherus-private-room",
        JSON.stringify({
          roomId: room.id,
          expiresAt: Date.now() + 30 * 60 * 1000,
        }),
      );
    } catch {}
    // Do NOT remove on cleanup — the leave handler / doReturnToLobby handles removal.
  }, [isLobbyInviteRoom, room?.id]);

  const showNotice = useCallback((message, duration = 6000) => {
    setNotice(message);
    if (noticeTimeoutRef.current) {
      clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = setTimeout(() => {
      setNotice(null);
      noticeTimeoutRef.current = null;
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current) {
        clearTimeout(noticeTimeoutRef.current);
        noticeTimeoutRef.current = null;
      }
    };
  }, []);

  // UI state from context (prevents Game re-renders when UI toggles)
  const {
    chatOpen,
    setChatOpen,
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

  const micOn = useMediaStore((state) => state.micOn);
  const camOn = useMediaStore((state) => state.camOn);
  const restoreMediaNonce = useMediaStore((state) => state.restoreNonce);
  const restoreMediaPending = useMediaStore((state) => state.restorePending);
  const pendingMediaState = useMediaStore((state) => state.pendingMediaState);
  const setMicOn = useMediaStore((state) => state.setMicOn);
  const setCamOn = useMediaStore((state) => state.setCamOn);
  const acknowledgeMediaRestore = useMediaStore(
    (state) => state.acknowledgeMediaRestore,
  );

  useEffect(() => {
    chatOpenRef.current = chatOpen;
  }, [chatOpen]);

  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const setAuth = useAuthStore((s) => s.setAuth);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const isArcadeOpen = useArcadeStore((s) => s.isArcadeOpen);
  const closeArcade = useArcadeStore((s) => s.closeArcade);
  const setIncomingGameSelect = useArcadeStore((s) => s.setIncomingGameSelect);
  const arcadeNotice = useArcadeStore((s) => s.arcadeNotice);
  const setArcadeNotice = useArcadeStore((s) => s.setArcadeNotice);
  const clearArcadeNotice = useArcadeStore((s) => s.clearArcadeNotice);
  const [copiedMessage, setCopiedMessage] = useState("Space Code copied!");
  const [showRoomCodePanel, setShowRoomCodePanel] = useState(false);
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
      activeFeature?.feature === "games",
    );

  useEffect(() => {
    const desiredName =
      typeof character?.name === "string" ? character.name.trim() : "";
    const desiredGender =
      typeof character?.gender === "string"
        ? character.gender.trim().toLowerCase()
        : "";
    const desiredCharId = character?.selectedCharacterId || null;
    const currentName = typeof user?.name === "string" ? user.name.trim() : "";
    const currentGender =
      typeof user?.gender === "string" ? user.gender.trim().toLowerCase() : "";
    const currentCharId = user?.selectedCharacterId || null;

    if (!token || !desiredName) return;
    if (
      desiredName === currentName &&
      desiredGender === currentGender &&
      desiredCharId === currentCharId
    ) return;

    let cancelled = false;
    updateProfile({
      name: desiredName,
      gender: desiredGender || null,
      selectedCharacterId: desiredCharId,
    })
      .then((profile) => {
        if (cancelled) return;
        const { token: profileToken, ...nextUser } = profile || {};
        if (nextUser?.id) {
          setAuth(nextUser, profileToken || token);
        }
      })
      .catch(() => {
        // Keep local character selection even if profile sync fails.
      });

    return () => {
      cancelled = true;
    };
  }, [character?.name, character?.selectedCharacterId, user?.name, user?.selectedCharacterId, token, setAuth]);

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
    if (showSelectionScreen || !room?.id || !token) return;
    if (sessionIdRef.current) return;

    let mounted = true;
    let cleanedUp = false;

    const sendLeaveBeacon = (sessionId) => {
      if (!sessionId) return;
      const payload = new Blob([JSON.stringify({ sessionId, token })], {
        type: "application/json",
      });
      navigator.sendBeacon(`${API_BASE}/session/leave`, payload);
    };

    // Join Session
    fetch(`${API_BASE}/session/join`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomId: room.id }),
    })
      .then((res) => res.json())
      .then((data) => {
        const joinedSessionId = data?.sessionId;
        if (!joinedSessionId) return;

        if (mounted) {
          sessionIdRef.current = joinedSessionId;
          return;
        }

        // If join resolved after unmount/cleanup, immediately close it so analytics
        // doesn't keep counting an orphan session forever.
        if (cleanedUp) {
          sendLeaveBeacon(joinedSessionId);
        }
      })
      .catch(console.error);

    const handleUnload = () => {
      if (sessionIdRef.current) {
        sendLeaveBeacon(sessionIdRef.current);
      }
    };

    window.addEventListener("beforeunload", handleUnload);

    return () => {
      mounted = false;
      cleanedUp = true;
      handleUnload();
      window.removeEventListener("beforeunload", handleUnload);
      sessionIdRef.current = null;
    };
  }, [showSelectionScreen, room?.id, token]);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    return () => {
      if (copyNoticeTimeoutRef.current) {
        clearTimeout(copyNoticeTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (activeFeature?.feature !== "study") return;
    void loadWhiteboard();
  }, [activeFeature?.feature]);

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
      trackEvent({
        category: "feature",
        action: "feature_open",
        label: "pip_video_call",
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

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreenActive(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, []);

  const openSyncedZoneFeature = useCallback(
    (featureZone, targetSocket = socketRef.current) => {
      if (!featureZone) {
        setActiveFeature(null);
        return;
      }

      const isMobileGamesClick =
        typeof window !== "undefined" &&
        window.innerWidth < 768 &&
        featureZone.feature === "games";

      if (isMobileGamesClick) {
        setGamesMobileNoticeOpen(true);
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

      captureGardenMediaState(payload);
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
    },
    [room?.id],
  );

  useEffect(() => {
    const feature = activeFeature?.feature;
    if (!feature) return;
    const zone = activeFeature?.zone || activeFeature?.backendZone || "shared";
    const featureKey = `${feature}:${zone}`;
    if (lastTrackedFeatureRef.current === featureKey) return;

    trackEvent({
      category: "feature",
      action: "feature_open",
      label: featureKey,
    });
    lastTrackedFeatureRef.current = featureKey;
  }, [activeFeature]);

  useEffect(() => {
    if (showSelectionScreen || !room?.id || !token || !character?.gender) return;

    // Reset the intentional-leave flag whenever a new socket lifecycle starts
    // (room change, token refresh, or re-entering from the selection screen).
    hasLeftIntentionallyRef.current = false;
    const sock = io(SOCKET_URL, {
      path: "/socket.io",
      auth: { token },
      transports: ["websocket", "polling"],
    });

    // ✅ ATTACH ALL LISTENERS FIRST before calling joinRoomForRealtime()
    // This prevents race conditions where events arrive before listeners are ready
    const onRoomPositions = (positions) => {
      // Deployment-safe fallback: derive online users from Redis-backed position snapshots.
      // room:presence (from broadcastPresence) carries DB-authoritative names; this handler
      // only fills in *new* users that presence hasn't told us about yet, and never
      // overwrites a name that presence already set (prevents stale-position race).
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
        setRoomPresence((prev) => {
          // Build a map from current authoritative presence (set by room:presence events)
          const prevById = new Map(prev.map((u) => [String(u.userId), u]));
          const next = Array.from(usersById.values()).map((u) => {
            const existing = prevById.get(String(u.userId));
            // Keep the existing name if presence already gave us one; the position
            // snapshot name may lag behind a just-completed profile:sync.
            return existing ? { ...u, name: existing.name } : u;
          });
          return next;
        });
      }
    };

    const onAvatarLeft = (data) => {
      // Avatar left events are primarily for Game component cleanup
      if (data && data.userId && data.userId !== user?.id) {
        // Partner left - but don't set offline here, let room:presence handle it
      }
    };

    const onAvatarMove = (data) => {
      // avatar:move carries the server's authoritative name (socket.user.name).
      // If it differs from what we have in presence, patch it immediately so the
      // HUD updates without waiting for the next room:presence broadcast.
      if (data?.userId && data.userId !== user?.id && data.name) {
        setRoomPresence((prev) => {
          const uid = String(data.userId);
          const existing = prev.find((u) => String(u.userId) === uid);
          if (!existing) return prev; // not yet in presence; let room:presence handle it
          if (existing.name === data.name) return prev; // no change, skip re-render
          console.log("[Apartment] partner name updated via avatar:move:", existing.name, "→", data.name);
          return prev.map((u) =>
            String(u.userId) === uid ? { ...u, name: data.name } : u
          );
        });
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
      }
    };
    sock.on("room:presence", onRoomPresence);

    // Fired by the server when the partner intentionally clicks Leave (not a refresh/drop).
    // Skip the 30-second grace period and show the overlay immediately.
    const onPartnerLeftRoom = () => {
      partnerLeftIntentionallyRef.current = true;
      const partnerName = previousLivePartnerRef.current?.name || "Your partner";
      setPartnerLeftState({ partnerName });
    };
    sock.on("partner_left_room", onPartnerLeftRoom);

    // Join from Apartment too (idempotent) so roomJoined-dependent features are reliable.
    // Always include gendered spawn coords as initialPresence so the backend seeds our
    // Redis position entry immediately. Without this, buildSeedPresence returns null on
    // first visit (no stored position), causing room:positions to omit our avatar while
    // room:presence already fires — the partner sees the popup but no avatar.
    let joinInFlight = false;
    const joinRoomForRealtime = () => {
      const roomId = String(room?.id || "");
      // Do not rejoin if the user intentionally left — prevents ghost re-presence
      // on socket.io auto-reconnect that would make User B see a false "partner joined".
      if (!roomId || joinInFlight || hasLeftIntentionallyRef.current) return;
      joinInFlight = true;

      const gender = character?.gender || user?.gender || "male";
      const fallbackSpawn = getTogetherSpawnPoint(gender, TILE_SIZE);
      // Use any fresh localStorage position so the avatar appears in the right place
      // even before Game.jsx's join updates it. Falls back to the gendered bed-side spawn.
      let spawnX = lobbyInviteSpawn?.position?.x ?? fallbackSpawn.x;
      let spawnY = lobbyInviteSpawn?.position?.y ?? fallbackSpawn.y;
      let spawnDir = "down";
      try {
        const raw = localStorage.getItem(`togetheros-player-position-${roomId}`);
        if (raw && !lobbyInviteSpawn?.position) {
          const pos = JSON.parse(raw);
          const age = Date.now() - (pos?.updatedAt || 0);
          if (
            typeof pos?.x === "number" &&
            typeof pos?.y === "number" &&
            age < 30 * 60 * 1000 &&
            !isTogetherLegacyOutdoorSpawnPoint(pos, TILE_SIZE)
          ) {
            spawnX = pos.x;
            spawnY = pos.y;
            spawnDir = pos.direction || "down";
          }
        }
      } catch {}

      sock.emit("room:join", {
        roomId,
        initialPresence: { x: spawnX, y: spawnY, direction: spawnDir, gender },
      }, (res) => {
        joinInFlight = false;
        if (res?.error) {
          setRoomJoined(false);
          if (String(res.error || "").toLowerCase().includes("room not found")) {
            setRoom(null);
            setShowSelectionScreen(true);
            setShowCreateFlow(false);
            clearLobbyInviteRoomStorage();
            showNotice(
              "This private room expired after 5 minutes of inactivity. Create or join a new room.",
            );
          }
          return;
        }

        setRoomJoined(true);
        if (res?.positions && typeof res.positions === "object") {
          onRoomPositions(res.positions);
        }
      });
    };

    const onConnect = () => {
      setSocketConnected(true);
      // Only rejoin if the user has not explicitly left — prevents auto-rejoin on
      // socket.io reconnect after an intentional leave (which would ghost-presence
      // User A back in the room and show "partner joined" to User B).
      if (!hasLeftIntentionallyRef.current) {
        joinRoomForRealtime();
      }
    };
    const onDisconnect = (reason) => {
      setSocketConnected(false);
      setRoomJoined(false);
      setRoomPresence([]);
    };
    const onConnectError = (err) => {
      setSocketConnected(false);
      setRoomJoined(false);
      setRoomPresence([]);
    };
    sock.on("connect", onConnect);
    sock.on("disconnect", onDisconnect);
    sock.on("connect_error", onConnectError);

    if (sock.connected) {
      setSocketConnected(true);
      if (!hasLeftIntentionallyRef.current) {
        joinRoomForRealtime();
      }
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
        setPipOpen(true);
        return;
      }

      const incomingFeature = buildZoneFeatureFromPayload(payload);
      if (!incomingFeature) return;

      const zone = incomingFeature.zone || incomingFeature.backendZone || null;
      if (zone && dismissedZoneFeatureRef.current === zone) {
        clearDismissedZoneFeatureInSocketEffect(zone);
      }

      captureGardenMediaState(incomingFeature);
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
      if (incomingFeature.feature === "garden-call") {
        applyGardenMediaStateToPip({
          resetToDefault: payload?.mediaExitAction === "reset",
        });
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
    const toSafePage = (value) => {
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) return 1;
      return Math.max(1, Math.floor(parsed));
    };

    const onPdfState = (payload = {}) => {
      const normalizedPayloadRoomId = String(payload?.roomId ?? "").trim();
      const normalizedLocalRoomId = String(room.id ?? "").trim();
      if (
        !normalizedPayloadRoomId ||
        normalizedPayloadRoomId !== normalizedLocalRoomId
      ) {
        return;
      }

      const state =
        payload?.state && typeof payload.state === "object"
          ? payload.state
          : {};
      const revision = Number(state?.revision || 0);
      if (Number.isFinite(revision) && revision > 0) {
        if (revision < latestPdfRevisionRef.current) return;
        latestPdfRevisionRef.current = revision;
      }

      const open = Boolean(state?.open);
      const url = typeof state?.url === "string" ? state.url : "";
      const page = toSafePage(state?.page || 1);

      setIncomingSharedPdf({
        roomId: normalizedPayloadRoomId,
        open,
        url,
        page,
        revision: Number.isFinite(revision) ? revision : 0,
        receivedAt: Date.now(),
      });

      if (open) {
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
      } else {
        setStudyTool((current) => (current === "pdf" ? null : current));
      }
    };

    sock.on("pdf:state", onPdfState);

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
      setStudyTool((current) => (current === "pdf" ? current : "focus"));
    });

    sock.on("focus:cancel", () => {
      setStudyTool((current) => (current === "focus" ? null : current));
    });

    sock.on("chat:message", (msg) => {
      // Don't show notification for own messages
      if (msg.userId === user?.id) return;

      const notifId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const senderNameRaw = String(msg.userName || "").trim();
      const senderName =
        (senderNameRaw.includes("@")
          ? senderNameRaw.split("@")[0]
          : senderNameRaw
        )
          .split(/\s+/)
          .filter(Boolean)[0] || "Partner";
      setNotifications((prev) => [
        ...prev,
        {
          id: notifId,
          userName: senderName,
          text: msg.text || "",
          ts: msg.ts,
        },
      ]);

      // Use live chat state; this socket effect does not re-subscribe on chatOpen changes.
      if (!chatOpenRef.current) {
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
      sock.off("pdf:state", onPdfState);
      sock.off("chat:message");
      sock.off("zone:state");
      sock.off("zone:left");
      sock.off("feature:open");
      sock.off("feature:close");
      sock.off("room:presence", onRoomPresence);
      sock.off("partner_left_room", onPartnerLeftRoom);
      sock.disconnect();
      setSocket(null);
      setSocketConnected(false);
      setRoomJoined(false);
      setRoomPresence([]);
      setActiveInteractableZone(null);
      setActiveFeature(null);
      setIncomingSharedPdf(null);
    };
  }, [showSelectionScreen, room?.id, token, user?.id, user?.gender, character?.gender, lobbyInviteSpawn]);

  const localUserId = String(user?.id ?? "");
  const liveRoomPartner =
    roomPresence.find((u) => String(u.userId) !== localUserId) || null;
  const hudPartner = liveRoomPartner
    ? { id: liveRoomPartner.userId, name: liveRoomPartner.name }
    : null;
  const hudPartnerOnline = Boolean(liveRoomPartner);
  const isWatchOverlayOpen = activeFeature?.feature === "watch";
  const isMusicOverlayOpen =
    activeFeature?.feature === "music" || Boolean(musicOpen);
  const mediaPlayingInPip = Boolean(
    (isWatchOverlayOpen && watchMediaPlaying) ||
    (isMusicOverlayOpen && musicMediaPlaying) ||
    isArcadeOpen,
  );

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

  const showRoomPresenceNotice = useCallback((message, tone) => {
    const noticeId = `${Date.now()}-${tone}`;
    setRoomPresenceNotice({
      id: noticeId,
      message,
      tone,
    });

    if (roomPresenceNoticeTimeoutRef.current) {
      clearTimeout(roomPresenceNoticeTimeoutRef.current);
    }

    roomPresenceNoticeTimeoutRef.current = setTimeout(() => {
      setRoomPresenceNotice((current) =>
        current?.id === noticeId ? null : current,
      );
      roomPresenceNoticeTimeoutRef.current = null;
    }, 5000);
  }, []);

  useEffect(() => {
    const previousLivePartner = previousLivePartnerRef.current;
    const previousPartnerId = String(previousLivePartner?.userId ?? "");
    const currentPartnerId = String(liveRoomPartner?.userId ?? "");

    if (!previousPartnerId && currentPartnerId && socketConnected && room?.id) {
      // Partner (re)joined — cancel any pending grace timer and clear the overlay.
      if (partnerGraceTimerRef.current) {
        clearTimeout(partnerGraceTimerRef.current);
        partnerGraceTimerRef.current = null;
      }
      if (partnerLeftCountdownRef.current) {
        clearInterval(partnerLeftCountdownRef.current);
        partnerLeftCountdownRef.current = null;
      }
      setPartnerLeftState(null);
      setPartnerLeftCountdown(5);
      partnerLeftIntentionallyRef.current = false;
      const partnerName = liveRoomPartner.name || "Your partner";
      showRoomPresenceNotice(`${partnerName} joined the room.`, "joined");
    }

    if (previousPartnerId && !currentPartnerId && socketConnected && socket && room?.id) {
      if (isLobbyInviteRoom) {
        if (partnerLeftIntentionallyRef.current) {
          // Already handled by `partner_left_room` event — overlay is already shown.
          partnerLeftIntentionallyRef.current = false;
        } else {
          // Could be a refresh or a tab close — start a 30-second grace period.
          const partnerName = previousLivePartner.name || "Your partner";
          showRoomPresenceNotice(`${partnerName} disconnected... reconnecting?`, "left");
          setPartnerLeftState("grace");

          if (partnerGraceTimerRef.current) clearTimeout(partnerGraceTimerRef.current);
          partnerGraceTimerRef.current = setTimeout(() => {
            partnerGraceTimerRef.current = null;
            setPartnerLeftState({ partnerName });
          }, 30000);
        }
        previousLivePartnerRef.current = liveRoomPartner;
        return;
      }

      const partnerName = previousLivePartner.name || "Your partner";
      showRoomPresenceNotice(`${partnerName} left the room.`, "left");
    }

    previousLivePartnerRef.current = liveRoomPartner;
  }, [
    liveRoomPartner,
    liveRoomPartner?.name,
    liveRoomPartner?.userId,
    room?.id,
    isLobbyInviteRoom,
    socket,
    closeAllOverlays,
    setChatOpen,
    setIncomingSharedPdf,
    showRoomPresenceNotice,
    socketConnected,
  ]);

  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const [isTabletViewport, setIsTabletViewport] = useState(false);
  useEffect(() => {
    const detectMobile = () => {
      setIsMobileDevice(detectMobileViewport());
      setIsTabletViewport(detectTabletViewport());
    };
    detectMobile();
    window.addEventListener("resize", detectMobile);
    window.visualViewport?.addEventListener("resize", detectMobile);
    window.addEventListener("orientationchange", detectMobile);
    return () => {
      window.removeEventListener("resize", detectMobile);
      window.visualViewport?.removeEventListener("resize", detectMobile);
      window.removeEventListener("orientationchange", detectMobile);
    };
  }, []);

  const mobileZoneAction = activeInteractableZone || null;
  const shouldUseRoomCodePanel = isMobileDevice && !isTabletViewport;
  const responsiveZoneActionBlocked =
    tutorialOpen ||
    chatOpen ||
    emojiOpen ||
    screenShareOpen ||
    whiteboardOpen ||
    aiOpen ||
    musicOpen ||
    settingsOpen ||
    Boolean(studyTool) ||
    isArcadeOpen ||
    Boolean(
      activeFeature?.feature === "watch" ||
      activeFeature?.feature === "music" ||
      activeFeature?.feature === "focus" ||
      activeFeature?.feature === "study" ||
      activeFeature?.feature === "video" ||
      activeFeature?.feature === "garden-call" ||
      activeFeature?.feature === "games",
    );

  const activeMobileZoneKey = mobileZoneAction
    ? `${mobileZoneAction.type || "zone"}:${mobileZoneAction.id || mobileZoneAction.zone || mobileZoneAction.backendZone || mobileZoneAction.hintText || "unknown"}`
    : null;

  const handleMobileZoneInteract = useCallback(() => {
    const game = window.__phaserGame;
    const scene = game?.scene?.getScene?.("RoomScene");
    scene?.requestInteract?.();
  }, []);

  const mobileZoneActionLabel = getMobileZoneActionDisplay(mobileZoneAction);

  useEffect(() => {
    return () => {
      if (roomPresenceNoticeTimeoutRef.current) {
        clearTimeout(roomPresenceNoticeTimeoutRef.current);
        roomPresenceNoticeTimeoutRef.current = null;
      }
      if (partnerGraceTimerRef.current) {
        clearTimeout(partnerGraceTimerRef.current);
        partnerGraceTimerRef.current = null;
      }
      if (partnerLeftCountdownRef.current) {
        clearInterval(partnerLeftCountdownRef.current);
        partnerLeftCountdownRef.current = null;
      }
    };
  }, []);

  // Called from the "They wandered off" overlay and from the 5-second auto-redirect.
  const doReturnToLobby = useCallback(() => {
    if (partnerGraceTimerRef.current) {
      clearTimeout(partnerGraceTimerRef.current);
      partnerGraceTimerRef.current = null;
    }
    if (partnerLeftCountdownRef.current) {
      clearInterval(partnerLeftCountdownRef.current);
      partnerLeftCountdownRef.current = null;
    }
    setPartnerLeftState(null);
    setPartnerLeftCountdown(5);
    try { sessionStorage.removeItem("togetherus-private-room"); } catch {}
    try { sessionStorage.removeItem("togetherus-in-room"); } catch {}
    clearLobbyInviteRoomStorage();
    hasLeftIntentionallyRef.current = true;
    clearInterval(originLobbyHeartbeatRef.current);
    originLobbyHeartbeatRef.current = null;
    try {
      socketRef.current?.emit("room:leave");
      socketRef.current?.disconnect();
    } catch {}
    closeAllOverlays();
    setChatOpen(false);
    setRoomJoined(false);
    setRoomPresence([]);
    setActiveInteractableZone(null);
    setActiveFeature(null);
    setIncomingSharedPdf(null);
    if (isLobbyInviteRoom && originLobby?.lobbyId) {
      reactivateLobbySlot(originLobby.lobbyId).catch(() => {});
      try {
        window.sessionStorage.setItem(
          "togetherus-lobby-return",
          JSON.stringify({ lobbyName: originLobby.lobbyName || '' }),
        );
      } catch { /* best-effort */ }
      window.location.href = `/lobby/${encodeURIComponent(originLobby.lobbyId)}`;
    } else {
      navigate("/lobby", { replace: true, state: { reason: "partner_left" } });
    }
  }, [navigate, closeAllOverlays, setChatOpen, setIncomingSharedPdf, isLobbyInviteRoom, originLobby]);

  // 5-second countdown that fires when the "They wandered off" overlay appears.
  useEffect(() => {
    if (!partnerLeftState || partnerLeftState === "grace") return;
    setPartnerLeftCountdown(5);
    let count = 5;
    partnerLeftCountdownRef.current = setInterval(() => {
      count -= 1;
      setPartnerLeftCountdown(count);
      if (count <= 0) {
        clearInterval(partnerLeftCountdownRef.current);
        partnerLeftCountdownRef.current = null;
        doReturnToLobby();
      }
    }, 1000);
    return () => {
      if (partnerLeftCountdownRef.current) {
        clearInterval(partnerLeftCountdownRef.current);
        partnerLeftCountdownRef.current = null;
      }
    };
  }, [partnerLeftState, doReturnToLobby]);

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

  useEffect(() => {
    if (!socket?.on) return;

    const handleSocketError = (message) => {
      if (message === "Game not allowed when a mobile user is present") {
        setArcadeNotice(
          "Both you and your partner should be on Laptop or Tablet.",
        );
      }
    };

    socket.on("error", handleSocketError);

    return () => {
      socket?.off?.("error", handleSocketError);
    };
  }, [setArcadeNotice, socket]);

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

    const hasActiveSharedPdfUrl =
      typeof incomingSharedPdf?.url === "string" &&
      incomingSharedPdf.url.trim();

    if (
      studyTool === "pdf" &&
      hasActiveSharedPdfUrl &&
      incomingSharedPdf?.open
    ) {
      const normalizedRoomId = String(room?.id || "").trim();
      if (normalizedRoomId) {
        socket?.emit("pdf:close", { roomId: normalizedRoomId });
      }
    }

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
  }, [
    activeFeature,
    closeOverlay,
    dismissZoneFeature,
    incomingSharedPdf?.open,
    incomingSharedPdf?.url,
    room?.id,
    setStudyTool,
    socket,
    studyTool,
  ]);

  const closeGardenRoom = useCallback((options = {}) => {
    const shouldResetMedia = options?.mediaExitAction === "reset";
    const gardenZone =
      activeFeature?.zone || activeFeature?.backendZone || localZoneRef.current;
    if (activeFeature?.feature === "garden-call" && gardenZone) {
      dismissZoneFeature(gardenZone);
      socket?.emit("feature:close", {
        feature: "garden-call",
        mediaExitAction: shouldResetMedia ? "reset" : "retain",
        roomId: String(room?.id || ""),
        zone: gardenZone,
        backendZone: gardenZone,
      });
    }
    applyGardenMediaStateToPip({ resetToDefault: shouldResetMedia });
    closeOverlay();
  }, [activeFeature, closeOverlay, dismissZoneFeature, room?.id, socket]);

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

  // Fetch origin lobby once room is loaded for lobby-invite rooms
  useEffect(() => {
    if (!isLobbyInviteRoom || !room?.id) return;
    let cancelled = false;
    getPrivateRoomOriginLobby(room.id)
      .then((data) => {
        if (!cancelled && data?.lobbyId) setOriginLobby(data);
      })
      .catch(() => {}); // non-critical
    return () => { cancelled = true; };
  }, [isLobbyInviteRoom, room?.id]);

  // Keep the reserved lobby slot alive while in a lobby-invite private room
  useEffect(() => {
    if (!isLobbyInviteRoom || !originLobby?.lobbyId) return;
    const beat = () => heartbeatLobby(originLobby.lobbyId).catch(() => {});
    beat(); // immediate on first load
    originLobbyHeartbeatRef.current = setInterval(beat, 30_000);
    return () => {
      clearInterval(originLobbyHeartbeatRef.current);
      originLobbyHeartbeatRef.current = null;
    };
  }, [isLobbyInviteRoom, originLobby?.lobbyId]);

  useEffect(() => {
    if (!showSelectionScreen || !room?.id) return;

    let cancelled = false;
    const roomId = String(room.id || "").trim();
    if (!roomId) return;

    const verifyRoomStillExists = async () => {
      try {
        await getRoom(roomId);
      } catch (err) {
        if (cancelled) return;
        if (err?.status === 404) {
          setRoom(null);
          setRoomJoined(false);
          setRoomPresence([]);
          clearLobbyInviteRoomStorage();
          showNotice(
            "This private room expired after 5 minutes of inactivity. Create or join a new room.",
          );
        }
      }
    };

    void verifyRoomStillExists();
    const intervalId = window.setInterval(() => {
      void verifyRoomStillExists();
    }, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [room?.id, showSelectionScreen]);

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
      trackEvent({
        category: "room",
        action: "room_create_success",
      });
      setShowCreateFlow(false);
      setShowSelectionScreen(false);
      setRoomType(null);
    } catch (e) {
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
      trackEvent({
        category: "room",
        action: "room_join_success",
        label: "manual_code",
      });
      setShowCreateFlow(false);
      setShowSelectionScreen(false);
      setRoomType(null);
    } catch (e) {
      setError(
        e?.message || "Failed to join space. Check the code and try again.",
      );
    } finally {
      setJoining(false);
    }
  }

  async function handleLeaveRoom() {
    // Mark intentional leave BEFORE emitting so that any synchronous socket.io
    // reconnect callbacks cannot slip through and call joinRoomForRealtime().
    hasLeftIntentionallyRef.current = true;
    if (partnerGraceTimerRef.current) {
      clearTimeout(partnerGraceTimerRef.current);
      partnerGraceTimerRef.current = null;
    }
    if (partnerLeftCountdownRef.current) {
      clearInterval(partnerLeftCountdownRef.current);
      partnerLeftCountdownRef.current = null;
    }
    try {
      // Notify partner immediately that this is an intentional leave (not a refresh).
      if (isLobbyInviteRoom && room?.id) {
        socketRef.current?.emit("leave_private_room", { roomId: room.id, userId: user?.id });
      }
      socketRef.current?.emit("room:leave");
      socketRef.current?.disconnect();
      trackEvent({
        category: "room",
        action: "room_leave",
      });
    } catch (e) {
    } finally {
      try { sessionStorage.removeItem("togetherus-private-room"); } catch {}
      try { sessionStorage.removeItem("togetherus-in-room"); } catch {}
      clearLobbyInviteRoomStorage();
      setPartnerLeftState(null);
      closeAllOverlays();
      setChatOpen(false);
      setRoomJoined(false);
      setRoomPresence([]);
      setActiveInteractableZone(null);
      setActiveFeature(null);
      setIncomingSharedPdf(null);
      setPartner(null);
      setError(null);
      setNotice(null);
      if (isLobbyInviteRoom) {
        // Stop lobby heartbeat before navigating away
        clearInterval(originLobbyHeartbeatRef.current);
        originLobbyHeartbeatRef.current = null;

        if (originLobby?.lobbyId) {
          // Reactivate reserved slot so the user counts as active again
          try {
            await reactivateLobbySlot(originLobby.lobbyId);
          } catch {
            // best-effort — still navigate even if reactivation fails
          }
          // Store return info before hard-navigating so the toast survives the
          // page reload that LobbyPage needs to give Phaser a clean DOM.
          try {
            window.sessionStorage.setItem(
              "togetherus-lobby-return",
              JSON.stringify({ lobbyName: originLobby.lobbyName || '' }),
            );
          } catch { /* best-effort */ }
          window.location.href = `/lobby/${encodeURIComponent(originLobby.lobbyId)}`;
        } else {
          navigate("/lobby/directory", { replace: true });
        }
        return;
      }
      setShowSelectionScreen(true);
      setShowCreateFlow(false);
      setJoinCodeInput("");
    }
  }

  function copyInvite() {
    if (!spaceCode) return;
    if (copyNoticeTimeoutRef.current) {
      clearTimeout(copyNoticeTimeoutRef.current);
      copyNoticeTimeoutRef.current = null;
    }
    setCopied(false);

    if (shouldUseRoomCodePanel) {
      setShowRoomCodePanel(true);
      return;
    }

    setShowRoomCodePanel(false);
    handleCopySpaceCode();
  }

  async function handleCopySpaceCode() {
    if (!spaceCode) return;

    try {
      await navigator.clipboard.writeText(spaceCode);
      trackEvent({
        category: "invite",
        action: "invite_code_copied",
      });
      setShowRoomCodePanel(false);
      setCopiedMessage("Space Code copied!");
      setCopied(true);
      if (copyNoticeTimeoutRef.current) {
        clearTimeout(copyNoticeTimeoutRef.current);
      }
      copyNoticeTimeoutRef.current = setTimeout(() => {
        setCopied(false);
        copyNoticeTimeoutRef.current = null;
      }, 2000);
    } catch (error) {}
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
        trackEvent({
          category: "invite",
          action: "invite_link_shared",
          label: "native_share",
        });
        return;
      }
      await navigator.clipboard.writeText(inviteLink);
      trackEvent({
        category: "invite",
        action: "invite_link_copied",
      });
      setShowRoomCodePanel(false);
      setCopiedMessage("Invite link copied!");
      setCopied(true);
      if (copyNoticeTimeoutRef.current) {
        clearTimeout(copyNoticeTimeoutRef.current);
      }
      copyNoticeTimeoutRef.current = setTimeout(() => {
        setCopied(false);
        copyNoticeTimeoutRef.current = null;
      }, 2000);
    } catch (error) {}
  }

  async function handleLogout() {
    hasLeftIntentionallyRef.current = true;
    try {
      socketRef.current?.emit("room:leave");
      socketRef.current?.disconnect();
    } catch (e) {}
    closeAllOverlays();
    setChatOpen(false);
    setRoomJoined(false);
    setRoomPresence([]);
    setActiveInteractableZone(null);
    setActiveFeature(null);
    setIncomingSharedPdf(null);
    setPartner(null);
    setSpaceCode("");
    setCouple(null);
    setRoom(null);
    setError(null);
    setNotice(null);
    setJoinCodeInput("");

    logout();
    navigate("/login", { replace: true });
  }

  // ── Loading screen ─────────────────────────────────────────
  if (loading) {
    return (
      <div className="w-screen h-[100dvh] bg-sky flex flex-col items-center justify-center gap-5">
        <div
          className="w-8 h-8 border-4 border-ink/20 border-t-ink"
          style={{ animation: "spin 0.9s linear infinite" }}
        />
        <span
          style={{
            fontFamily: "Arial, sans-serif",
            fontSize: "10px",
            lineHeight: "10px",
            letterSpacing: "0.08em",
            display: "inline-block",
            whiteSpace: "pre",
            WebkitTextSizeAdjust: "100%",
            textSizeAdjust: "100%",
            fontVariantLigatures: "none",
            color: "rgba(0, 0, 0, 0.65)",
          }}>
          Loading space...
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // ── No couple yet OR forced new OR selection: onboarding ──
  if (!room || showCreateFlow || showSelectionScreen) {
    return (
      <div className="home-selection-route h-[100dvh] flex items-center justify-center px-4 py-8 relative overflow-hidden bg-sky">
        <PixelNavBar />
        <FloatingHearts count={12} />

        {(roomType || (room && showCreateFlow)) && (
          <div className="home-selection-back absolute left-4 sm:left-8 top-14 sm:top-16 z-20">
            <PixelButton
              onClick={() => {
                if (roomType) {
                  setRoomType(null);
                } else if (room && showCreateFlow) {
                  setShowCreateFlow(false);
                }
              }}
              variant="secondary"
              className="!px-3 !py-1.5 text-[8px] sm:text-[9px]">
              BACK
            </PixelButton>
          </div>
        )}

        <div className="w-full flex items-center justify-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className={`home-selection-wrap ${roomType ? 'home-selection-wrap--details' : ''} w-full max-w-lg z-10`}>
          {!roomType ? (
            <div className="home-selection-panel border-4 border-[#111] bg-[#FFF9E6] shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] relative">
              {/* Scanline overlay */}
              <div className="scanline-overlay" />

              <div className="home-selection-content p-8 md:p-10 flex flex-col justify-center text-center relative">
                {/* House icon box */}
                <div className="home-selection-icon-row flex justify-center mb-6">
                  <div className="home-selection-icon border-4 border-[#111] bg-[#FFD12B] p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                    <Home className="home-selection-icon-svg" size={64} color="#111111" strokeWidth={2} />
                  </div>
                </div>

                {/* Title section */}
                <div className="home-selection-copy mb-6">
                  <h2 className="home-selection-title font-pixel text-xl sm:text-2xl text-[#111] mb-3 leading-snug" style={{ fontFamily: 'var(--font-pixel)' }}>
                    START YOUR CHAPTER
                  </h2>
                  <p className="home-selection-subtitle text-sm text-gray-600 leading-relaxed" style={{ fontFamily: 'var(--font-body)' }}>
                    Meet someone, build a friendship, collaborate, or see where things go
                  </p>
                </div>

                {notice && (
                  <div className="home-selection-alert bg-[#FFD12B]/40 border-4 border-[#111] text-[#111] px-4 py-3 text-sm mb-4 text-left" style={{ fontFamily: 'var(--font-body)' }}>
                    {notice}
                  </div>
                )}
                {error && (
                  <div className="home-selection-alert bg-red-100 border-4 border-red-500 text-red-700 px-4 py-3 text-sm mb-4 text-left" style={{ fontFamily: 'var(--font-body)' }}>
                    {error}
                  </div>
                )}

                {/* Card buttons */}
                <div className="home-selection-actions grid grid-cols-1 sm:grid-cols-2 gap-4 group">
                  {/* Public Room Card */}
                  <button
                    onClick={() => navigate('/public-space')}
                    className="home-selection-card relative min-h-[200px] border-4 border-[#111] bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[3px] hover:shadow-[9px_9px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 text-left p-4 flex flex-col gap-2 overflow-hidden"
                  >
                    <span className="absolute top-2 right-2 border border-[#111] bg-[#FFF5C2] px-2.5 py-0.5 rounded-full font-pixel text-[9px] uppercase text-[#111]">
                      Beta
                    </span>
                    {/* Icon box */}
                    <div className="border-2 border-[#111] bg-purple-100 p-2 w-fit">
                      <Users size={28} color="#6B21A8" strokeWidth={2.5} />
                    </div>
                    <h3 className="font-pixel text-xs sm:text-sm uppercase text-[#111] mb-2" style={{ fontFamily: 'var(--font-pixel)' }}>
                      PUBLIC ROOM
                    </h3>
                    <p className="text-[11px] sm:text-xs text-gray-700 leading-relaxed flex-1" style={{ fontFamily: 'var(--font-body)' }}>
                      Walk into the live pixel lobby, discover people through avatars and vibe cards, and start real conversations naturally.
                    </p>
                    {/* Bottom strip */}
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#111]" />
                    {/* Arrow on hover */}
                    <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ArrowRight size={16} color="#111" />
                    </div>
                  </button>

                  {/* Private Room Card */}
                  <button
                    onClick={() => setRoomType("private")}
                    className="home-selection-card relative min-h-[200px] border-4 border-[#111] bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[3px] hover:shadow-[9px_9px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 text-left p-4 flex flex-col gap-2 overflow-hidden"
                  >
                    {/* Icon box */}
                    <div className="border-2 border-[#111] bg-purple-100 p-2 w-fit">
                      <Lock size={28} color="#6B21A8" strokeWidth={2.5} />
                    </div>
                    <h3 className="font-pixel text-xs sm:text-sm uppercase text-[#111] mb-2" style={{ fontFamily: 'var(--font-pixel)' }}>
                      PRIVATE ROOM
                    </h3>
                    <p className="text-[11px] sm:text-xs text-gray-700 leading-relaxed flex-1" style={{ fontFamily: 'var(--font-body)' }}>
                      Create your own persistent shared space for movies, music, games, studying, and spending time together.
                    </p>
                    {/* Bottom strip */}
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#111]" />
                    {/* Arrow on hover */}
                    <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ArrowRight size={16} color="#111" />
                    </div>
                  </button>
                </div>

                {room && (
                  <div className="mt-4">
                    <PixelButton
                      onClick={() => {
                        hasLeftIntentionallyRef.current = false;
                        setShowSelectionScreen(false);
                        setShowCreateFlow(false);
                      }}
                      variant="action"
                      className="w-full py-3 text-[10px] sm:text-[11px] uppercase tracking-wider">
                      Join Existing Private Room
                    </PixelButton>
                  </div>
                )}
              </div>
            </div>
          ) : roomType === "public" ? (
            <PixelPanel className="p-8 md:p-10 flex flex-col justify-center text-center relative">
              <div className="text-center font-pixel p-4 bg-[#FFD12B] border-4 border-[#111] shadow-neo-sm">
                <p className="text-sm text-[#111] mb-2 uppercase tracking-wide">
                  Coming Soon!
                </p>
                <p className="text-[10px] text-[#111]/80">
                  Public rooms are under construction.
                </p>
              </div>
            </PixelPanel>
          ) : (
            <div className="private-room-panel border-4 border-[#111] bg-[#FFF9E6] shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] relative">
              {/* Scanline overlay */}
              <div className="scanline-overlay" />
              
              {/* Dark header */}
              <div className="private-room-title bg-white text-[#111] font-pixel text-xs px-5 py-3 border-b-4 border-[#111] flex items-center gap-2" style={{ fontFamily: 'var(--font-pixel)' }}>
                <span>PRIVATE ROOM</span>
              </div>

              <div className="private-room-content p-8 md:p-10">
                {notice && (
                  <div className="private-room-alert bg-[#FFD12B]/40 border-4 border-[#111] text-[#111] px-4 py-3 text-sm mb-4 text-left" style={{ fontFamily: 'var(--font-body)' }}>
                    {notice}
                  </div>
                )}
                {error && (
                  <div className="private-room-alert bg-red-100 border-4 border-red-500 text-red-700 px-4 py-3 text-sm mb-4 text-left" style={{ fontFamily: 'var(--font-body)' }}>
                    {error}
                  </div>
                )}

                {/* Create button */}
                <button
                  onClick={handleCreateCouple}
                  disabled={creating || joining}
                  id="create-couple-btn"
                  className="private-room-create group w-full min-h-[72px] border-4 border-[#111] bg-[#FFD12B] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 text-left px-5 py-4 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-3"
                >
                  {/* Icon */}
                  <div className="private-room-create-icon border-2 border-[#111] bg-[#111] text-white p-1 flex-shrink-0">
                    <Plus size={20} color="white" strokeWidth={3} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="private-room-create-label font-pixel text-xs sm:text-sm uppercase text-[#111]" style={{ fontFamily: 'var(--font-pixel)' }}>
                      CREATE A PRIVATE ROOM
                    </p>
                  </div>
                  <ArrowRight size={20} color="#111" className="flex-shrink-0" />
                </button>

                {/* OR divider */}
                <div className="private-room-divider flex items-center gap-3 my-6">
                  <div className="flex-1 h-px bg-gray-300" />
                  <span className="font-pixel text-[10px] text-gray-500 px-4" style={{ fontFamily: 'var(--font-pixel)' }}>OR</span>
                  <div className="flex-1 h-px bg-gray-300" />
                </div>

                {/* Join section */}
                <div className="private-room-join flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    placeholder="ENTER ROOM CODE"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    className="private-room-code flex-1 border-4 border-[#111] bg-white font-mono text-sm h-12 px-3 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] focus:outline-none focus:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-shadow"
                    style={{ fontFamily: 'var(--font-pixel)', fontSize: '11px' }}
                  />
                  <button
                    onClick={handleJoinSpace}
                    disabled={joining || creating || !joinCodeInput.trim()}
                    className="private-room-join-btn bg-[#111] text-white border-4 border-[#111] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:bg-[#222] active:translate-y-[2px] active:shadow-none transition-all duration-75 font-pixel text-xs uppercase px-6 h-12 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap flex items-center gap-2 justify-center"
                    style={{ fontFamily: 'var(--font-pixel)' }}
                  >
                    <LogIn size={16} />
                    <span>{joining ? "JOINING…" : "JOIN"}</span>
                  </button>
                </div>

                {/* Tip */}
                <div className="private-room-tip mt-6 border-2 border-gray-200 border-l-4 border-l-[#FFD12B] bg-white p-3 flex gap-2">
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="w-4 h-4 border-2 border-[#111] bg-[#FFD12B] flex items-center justify-center">
                      <div className="w-1.5 h-1.5 bg-[#111]" />
                    </div>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed" style={{ fontFamily: 'var(--font-body)' }}>
                    Share your room code or invite link so someone can enter your shared space instantly.
                  </p>
                </div>
              </div>
            </div>
          )}
        </motion.div>
        </div>
      </div>
    );
  }

  async function handleSwitchSpaceFromHUD(code) {
    if (!code) return;
    try {
      await joinCouple(code);
      await loadSpaceData();
      trackEvent({
        category: "room",
        action: "room_join_success",
        label: "switch_space",
      });
    } catch (e) {
      alert(e?.message || "Failed to switch space.");
    }
  }

  // ── Character selection ────────────────────────────────────────
  if (!character) {
    return (
      <CharacterSelect
        onSelect={async (c) => {
          localStorage.setItem("togetheros-character", JSON.stringify(c));
          setCharacter(c);
          try {
            const profile = await updateProfile({
              name: c?.name || "",
              gender: c?.gender || null,
              selectedCharacterId: c?.selectedCharacterId || null,
            });
            const { token: profileToken, ...nextUser } = profile || {};
            if (nextUser?.id) {
              setAuth(nextUser, profileToken || token);
            }
          } catch {
            // Keep local character selection even if profile sync fails.
          }
        }}
      />
    );
  }

  // ── Main game view ──────────────────────────────────────────
  return (
    <div
      className={`w-screen h-[100dvh] relative overflow-hidden ${
        isFullscreenActive ? "bg-ink" : "bg-[#5cb8ff]"
      }`}>
      {/* Gather-style HUD (top bar + bottom toolbar) */}
      <GameHUD
        character={character}
        spaceCode={spaceCode}
        roomName="Your Space"
        partner={hudPartner}
        partnerOnline={hudPartnerOnline}
        onCopyInvite={copyInvite}
        onShareInviteLink={shareInviteLink}
        onChangeSpace={handleSwitchSpaceFromHUD}
        onLeaveRoom={handleLeaveRoom}
        onLogout={handleLogout}
        onOpenSettings={() => setSettingsOpen(true)}
        pipOpen={pipOpen}
        onTogglePip={togglePipCall}
        chatOpen={chatOpen}
        onToggleChat={toggleChat}
        unreadCount={unreadCount}
        activeZone={activeInteractableZone}
        isListenTogetherOpen={isMusicOverlayOpen}
        hideBottomToolbar={activeFeature?.feature === "garden-call"}
        hideBottomStrip={tutorialOpen}
      />

      {/* Copy feedback toast */}
      {copied && !showRoomCodePanel && (
        <div
          className="bg-action border-4 border-ink text-cloud font-pixel text-[10px] px-4 py-3 shadow-neo"
          style={{
            position: "fixed",
            top: 64,
            right: 20,
            zIndex: 12050,
          }}>
          ✓ {copiedMessage}
        </div>
      )}

      {showRoomCodePanel && shouldUseRoomCodePanel && (
        <div
          className="bg-cloud border-4 border-ink text-ink shadow-neo"
          style={{
            position: "fixed",
            top: 64,
            right: 20,
            zIndex: 12050,
            width: "min(188px, calc(100vw - 40px))",
          }}>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5">
            <div className="min-w-0">
              <div className="font-pixel text-[7px] uppercase text-ink/60 mb-0.5">
                Room Code
              </div>
              <div className="font-pixel text-[7px] text-ink tracking-[0.06em] whitespace-nowrap overflow-hidden text-ellipsis leading-tight max-w-[88px] sm:max-w-[96px]">
                {spaceCode}
              </div>
            </div>
            <PixelButton
              type="button"
              onClick={handleCopySpaceCode}
              variant="action"
              className="!px-2 !py-1.5 text-[7px] shadow-neo-sm shrink-0">
              <Copy size={12} />
              <span>Copy</span>
            </PixelButton>
          </div>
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
            zIndex: 23000,
            maxWidth: 260,
          }}>
          {roomPresenceNotice.message}
        </div>
      )}

      {/* Full-screen Phaser canvas (padded for top/bottom HUD) */}
      <div
        className={
          isFullscreenActive
            ? "fixed inset-0 z-40 bg-ink overflow-hidden"
            : "overflow-hidden"
        }
        style={{
          position: isFullscreenActive ? "fixed" : "absolute",
          top: isFullscreenActive ? 0 : isMobileDevice ? 40 : 48,
          left: 0,
          right: 0,
          bottom: isFullscreenActive
            ? 0
            : isTabletViewport
              ? 88
              : isMobileDevice
                ? `calc(${MOBILE_BOTTOM_UI_HEIGHT}px + env(safe-area-inset-bottom, 0px))`
                : 88,
          minHeight: 200,
          zIndex: isFullscreenActive ? 40 : 1,
        }}>
        {socket && (
          <Game
            roomId={room.id}
            layoutJson={room.layout_json}
            socket={socket}
            character={character}
            lobbyInviteSpawn={lobbyInviteSpawn}
            controlsLocked={controlsLocked}
            onFeatureZoneChange={openSyncedZoneFeature}
            onInteractableZoneChange={setActiveInteractableZone}
            onProximityChat={() => setChatOpen(true)}
          />
        )}
      </div>

      {isMobileDevice &&
        mobileZoneAction &&
        !responsiveZoneActionBlocked &&
        activeMobileZoneKey && (
          <div
            className="fixed left-0 right-0 flex justify-center px-3 pointer-events-none"
            style={{
              bottom: `calc(${MOBILE_ACTION_BUTTON_BOTTOM}px + env(safe-area-inset-bottom, 0px))`,
              zIndex: 1105,
            }}>
            <button
              type="button"
              className="pointer-events-auto w-[calc(100vw-120px)] max-w-[236px] min-h-[48px] border-4 border-ink bg-sunny shadow-neo px-2 py-1.5 flex items-center justify-center active:translate-y-0.5 active:shadow-none"
              onClick={handleMobileZoneInteract}>
              <span
                className="font-pixel text-[8px] text-ink uppercase tracking-[0.1em] text-center leading-[1.35] whitespace-pre-line"
                style={{
                  textShadow: "1px 0 0 rgba(0,0,0,0.18)",
                }}>
                {mobileZoneActionLabel}
              </span>
            </button>
          </div>
        )}

      {gamesMobileNoticeOpen && (
        <div
          className="fixed inset-0 z-[12020] bg-ink/70 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setGamesMobileNoticeOpen(false);
            }
          }}>
          <div className="w-full max-w-[320px] bg-cloud border-4 border-ink shadow-neo p-5">
            <div className="font-pixel text-xs text-ink uppercase mb-3">
              Play Together
            </div>
            <p className="m-0 font-pixel text-[10px] text-ink/70 leading-relaxed">
              Not for mobile.
              <br />
              Use PC for games.
            </p>
            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={() => setGamesMobileNoticeOpen(false)}
                className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer active:translate-y-0.5 active:shadow-none">
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {arcadeNotice && (
        <div
          className="fixed inset-0 z-[12021] bg-ink/70 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              clearArcadeNotice();
            }
          }}>
          <div className="w-full max-w-[340px] bg-cloud border-4 border-ink shadow-neo p-5">
            <div className="font-pixel text-xs text-ink uppercase mb-3">
              Play Together
            </div>
            <p className="m-0 font-pixel text-[10px] text-ink/70 leading-relaxed">
              {arcadeNotice}
            </p>
            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={clearArcadeNotice}
                className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer active:translate-y-0.5 active:shadow-none">
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      <OverlayErrorBoundary
        onClose={closeOverlay}
        resetKey={overlayResetKey}>
        <Suspense
          key={overlayResetKey}
          fallback={
            <OverlayLoadingFallback
              label={
                studyTool === "whiteboard"
                  ? "Loading whiteboard..."
                  : "Loading..."
              }
              isFullscreen={isFullscreenActive}
            />
          }>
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
          {activeFeature?.feature === "study" &&
            !studyTool &&
            !isDismissedActiveZone && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center"
                style={{
                  top: isFullscreenActive ? 0 : 48,
                  background: "rgba(0,0,0,0.74)",
                  backdropFilter: "blur(6px)",
                }}
                onClick={(e) =>
                  e.target === e.currentTarget && closeStudyRoom()
                }>
                <div className="bg-cloud border-4 border-ink shadow-neo-lg p-6 w-[90%] max-w-[440px]">
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="font-pixel text-sm text-ink m-0">
                      Study Room
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setStudyMenuHelpOpen(true)}
                        className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer flex items-center justify-center hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                        aria-label="Open study room help"
                        title="How to use study room">
                        ?
                      </button>
                      <button
                        onClick={closeStudyRoom}
                        className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
                        ✕
                      </button>
                    </div>
                  </div>
                  <p className="font-sans text-ink/50 text-sm mb-4 m-0">
                    Choose how you want to collaborate.
                  </p>
                  <div className="grid gap-3">
                    <button
                      onClick={() => {
                        setStudyTool("focus");
                        socket?.emit("focus:open");
                      }}
                      className="border-4 border-ink bg-action/10 text-ink px-4 py-3 text-left cursor-pointer font-pixel text-[10px] uppercase hover:bg-action hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
                      Pomodoro Timer
                    </button>
                    <button
                      onClick={() => {
                        setStudyTool("whiteboard");
                        socket?.emit("whiteboard:open");
                      }}
                      onMouseEnter={() => {
                        void loadWhiteboard();
                      }}
                      onFocus={() => {
                        void loadWhiteboard();
                      }}
                      className="border-4 border-ink bg-sunny/20 text-ink px-4 py-3 text-left cursor-pointer font-pixel text-[10px] uppercase hover:bg-sunny transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
                      Whiteboard
                    </button>
                    <button
                      onClick={() => {
                        setStudyTool("pdf");
                        const normalizedRoomId = String(room?.id || "").trim();
                        const hasActiveSharedPdfUrl =
                          typeof incomingSharedPdf?.url === "string" &&
                          incomingSharedPdf.url.trim();

                        if (normalizedRoomId && hasActiveSharedPdfUrl) {
                          socket?.emit("pdf:open", {
                            roomId: normalizedRoomId,
                          });
                        }
                      }}
                      className="border-4 border-ink bg-sky/30 text-ink px-4 py-3 text-left cursor-pointer font-pixel text-[10px] uppercase hover:bg-sky transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
                      PDF Study Viewer
                    </button>
                  </div>

                  {studyMenuHelpOpen && (
                    <div
                      className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (e.target === e.currentTarget)
                          setStudyMenuHelpOpen(false);
                      }}>
                      <div
                        className="mobile-modal-panel max-w-xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden md:max-h-[calc(100vh-120px)] md:overflow-y-auto"
                        onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                          <h3 className="font-pixel text-ink text-xs m-0">
                            How to use
                          </h3>
                          <button
                            onClick={() => setStudyMenuHelpOpen(false)}
                            className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                            aria-label="Close study room help">
                            X
                          </button>
                        </div>

                        <div className="px-4 py-4 space-y-3 bg-cloud font-sans text-ink text-sm leading-relaxed">
                          <p>
                            1. In <strong>Study Room</strong>, pick one tool
                            from the list under{" "}
                            <strong>Choose how you want to collaborate.</strong>
                          </p>
                          <p>
                            2. Select <strong>Pomodoro Timer</strong> to open
                            the focus timer view.
                          </p>
                          <p>
                            3. Select <strong>Whiteboard</strong> to open the
                            shared whiteboard.
                          </p>
                          <p>
                            4. Select <strong>PDF Study Viewer</strong> to open
                            the PDF study panel.
                          </p>
                          <p>
                            5. Use <strong>✕</strong> in the top-right to close
                            Study Room.
                          </p>
                        </div>

                        <div className="px-4 pb-4 pt-1 bg-cloud flex justify-end">
                          <button
                            onClick={() => setStudyMenuHelpOpen(false)}
                            className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all">
                            Got it!
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          {activeFeature?.feature === "study" &&
            studyTool === "focus" &&
            !isDismissedActiveZone && (
              <FocusMode
                socket={socket}
                roomId={room.id}
                isFullscreen={isFullscreenActive}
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
                isFullscreen={isFullscreenActive}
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
              myName={(user?.name || user?.email || "You").split(" ")[0]}
              partnerName={(hudPartner?.name || "Partner").split(" ")[0]}
            />
          )}
        </Suspense>
      </OverlayErrorBoundary>

      <div className="fixed inset-0 z-[20000] pointer-events-none">
        <div className="pointer-events-auto">
          <ChatPanel
            socket={socket}
            roomId={String(room.id)}
            peerUserId={
              liveRoomPartner?.userId || hudPartner?.id || partner?.id || null
            }
            socketConnected={socketConnected}
            roomJoined={roomJoined}
            open={chatOpen}
            onClose={() => setChatOpen(false)}
            zIndex={20010}
          />
        </div>
      </div>

      <SupportPayment chatOpen={chatOpen} />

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
        isFullscreen={isFullscreenActive}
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
          myName={
            (user?.name || user?.email?.split("@")[0] || "You").split(" ")[0]
          }
          partnerName={(hudPartner?.name || "Partner").split(" ")[0]}
          micOn={micOn}
          camOn={camOn}
          restoreMediaNonce={restoreMediaPending ? restoreMediaNonce : 0}
          restoreMediaState={restoreMediaPending ? pendingMediaState : null}
          onRestoreMediaApplied={acknowledgeMediaRestore}
          onMicStateChange={setMicOn}
          onCamStateChange={setCamOn}
          onControlsReady={registerCallControls}
          mediaPlaying={mediaPlayingInPip}
        />
      )}

      <GameInvitePopup />

      {/* Settings */}
      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        character={character}
        onCharacterChange={setCharacter}
        socket={socket}
      />

      <TutorialOverlay
        open={tutorialOpen}
        onComplete={completeTutorial}
        onSkip={skipTutorial}
      />

      {/* Chat notifications */}
      <ChatNotification
        notifications={notifications}
        onDismiss={(id) => {
          setNotifications((prev) => prev.filter((n) => n.id !== id));
        }}
        onNotificationClick={() => setChatOpen(true)}
      />

      {/* "Reconnecting..." banner — shown during the 30-second grace period after partner disconnects */}
      {partnerLeftState === "grace" && (
        <div
          className="fixed inset-x-0 top-[52px] z-[30000] flex items-center justify-center pointer-events-none"
          aria-live="polite"
        >
          <div className="flex items-center gap-2 px-4 py-2 border-4 border-ink bg-cloud shadow-neo">
            <div
              className="w-3 h-3 border-2 border-ink/30 border-t-ink flex-shrink-0"
              style={{ animation: "spin 0.9s linear infinite" }}
            />
            <span className="font-pixel text-[9px] uppercase text-ink leading-none">
              Partner disconnected... reconnecting?
            </span>
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        </div>
      )}

      {/* "They wandered off" overlay — shown after grace period expires or on intentional leave */}
      {partnerLeftState && partnerLeftState !== "grace" && (
        <div className="fixed inset-0 z-[30001] bg-ink/75 flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-5 w-full max-w-xs border-4 border-[#FFE28A] bg-[#1a1a2e] shadow-neo p-6">
            <span className="font-pixel text-[22px] leading-none select-none">💨</span>
            <div className="flex flex-col items-center gap-1 text-center">
              <span className="font-pixel text-[11px] uppercase text-[#FFE28A] leading-snug">
                They wandered off...
              </span>
              <span className="font-pixel text-[9px] text-white/70 leading-snug mt-1">
                {partnerLeftState.partnerName} has left the room
              </span>
            </div>
            <button
              type="button"
              onClick={doReturnToLobby}
              className="w-full font-pixel text-[10px] uppercase px-4 py-3 border-4 border-[#FFE28A] bg-[#FFE28A] text-ink shadow-neo leading-none hover:-translate-y-0.5 active:translate-y-0.5 transition-all duration-100"
            >
              Return to Lobby
            </button>
            <span className="font-pixel text-[8px] text-white/40 leading-none">
              Returning to lobby in {partnerLeftCountdown}...
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
