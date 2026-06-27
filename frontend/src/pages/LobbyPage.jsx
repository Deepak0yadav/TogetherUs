import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import Phaser from "phaser";
import { LobbyScene } from "../game/LobbyScene";
import { pickLobbySpawnPoint } from "../game/lobbyMapData";
import { useLobbySocket } from "../hooks/useLobbySocket";
import { useMusicSync } from "../hooks/useMusicSync";
import { useLobbyMusicQueue } from "../hooks/useLobbyMusicQueue";
import LobbyProfileCard from "../components/LobbyProfileCard";
import LobbyInvitePopup from "../components/LobbyInvitePopup";
import LobbyDmRequestPopup from "../components/LobbyDmRequestPopup";
import LobbyJukeboxPanel, {
  LobbyMiniPlayer,
} from "../components/LobbyJukeboxPanel";
import LobbyChatPanel from "../components/LobbyChatPanel";
import LobbyDirectChatPanel from "../components/LobbyDirectChatPanel";
import ProximityKeyHint from "../components/ProximityKeyHint";
import LobbyInfoModal from "../components/LobbyInfoModal";
import LobbyDirectoryPanel from "../components/LobbyDirectoryPanel";
import FullProfileModal from "../components/FullProfileModal";
import CharacterSelect from "../components/CharacterSelect";
import { useAuthStore } from "../store/authStore";
import { getDefaultCharacterIdForGender } from "../game/characters.config";
import {
  getLobbyEligibility,
  getMyPublicProfile,
  createLobbyInvite,
  startTrialRoom,
  toggleFollowUser,
  toggleLikeUser,
  updateProfile,
  getMyBlockList,
  blockUser,
  unblockUser,
} from "../api/client";
import { AnimatePresence, motion } from "framer-motion";
import {
  Clock,
  Heart,
  Info,
  LogOut,
  RefreshCw,
  Star,
  Trophy,
  X,
  Volume2,
  VolumeX,
  Menu,
  MessageSquare,
  Maximize,
  Minimize,
  Music2,
} from "lucide-react";
import { PixelButton } from "../components/PixelUIComponents";
import { prefetchPublicProfile } from "./PublicProfile";
import { getProfileAvatarSrc, getProfileInitial } from "../lib/profileAvatar";
import ExitFeedbackModal from "../components/ExitFeedbackModal";
import FeedbackWidget from "../components/FeedbackWidget";
import SupportPayment from "../components/SupportPayment";
import MusicPlayer from "../components/MusicPlayer";
import { FaMars, FaVenus } from "react-icons/fa";
import { Users, Copy, Share2, Loader2, Globe, Plus } from "lucide-react";
import { API_ORIGIN } from "../lib/runtimeConfig";
import { readDmChatHistory, writeDmChatHistory } from "../lib/dmChatStorage";

// Fixed logical canvas size matching the private room (Game.jsx).
// FIT mode letterboxes this to the available container while preserving the aspect ratio.
const LOBBY_W = 1216;
const LOBBY_H = 768;
const LOBBY_POSITION_PREFIX = "togetherus-lobby-position-";
const API_BASE = API_ORIGIN ? `${API_ORIGIN}/api` : "/api";

function PhotoAvatar({ src, name, className = "", style }) {
  const [failed, setFailed] = useState(false);
  const initial = getProfileInitial({ display_name: name });
  const avatarClassName = `profile-avatar-circle ${className}`;

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name ? `${name} avatar` : "Profile avatar"}
        className={avatarClassName}
        style={style}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <div
      className={`flex items-center justify-center bg-[#111] font-pixel uppercase text-white ${avatarClassName}`}
      style={style}
    >
      {initial}
    </div>
  );
}

function getPixelPerfectZoom() {
  if (typeof window === "undefined") return 1;
  const w = Math.min(
    window.innerWidth ?? Infinity,
    window.visualViewport?.width ?? Infinity,
  );
  const h = Math.min(
    window.innerHeight ?? Infinity,
    window.visualViewport?.height ?? Infinity,
  );
  const scale = Math.min(w / LOBBY_W, h / LOBBY_H);
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.max(1, Math.floor(scale));
}

function getLobbyPositionKey(lobbyId) {
  const normalized = String(lobbyId || "").trim();
  return normalized ? `${LOBBY_POSITION_PREFIX}${normalized}` : null;
}

function readLobbyPosition(lobbyId) {
  if (typeof window === "undefined") return null;
  const key = getLobbyPositionKey(lobbyId);
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.x !== "number" || typeof parsed?.y !== "number")
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveLobbyPosition(lobbyId, position) {
  if (typeof window === "undefined") return;
  const key = getLobbyPositionKey(lobbyId);
  if (
    !key ||
    typeof position?.x !== "number" ||
    typeof position?.y !== "number"
  )
    return;
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({
        x: Math.round(position.x),
        y: Math.round(position.y),
        direction: position.direction || "down",
        updatedAt: Date.now(),
      }),
    );
  } catch {
    // best effort
  }
}

function getLikeCount(source) {
  if (Number.isFinite(Number(source?.likesCount)))
    return Number(source.likesCount);
  if (Number.isFinite(Number(source?.likes_count)))
    return Number(source.likes_count);
  return 0;
}

function getOverallTimeSeconds(source) {
  if (Number.isFinite(Number(source?.overallTimeSeconds)))
    return Number(source.overallTimeSeconds);
  if (Number.isFinite(Number(source?.overall_time_seconds)))
    return Number(source.overall_time_seconds);
  return 0;
}

function getOverallTimeUpdatedAt(source) {
  if (Number.isFinite(Number(source?.overallTimeUpdatedAt)))
    return Number(source.overallTimeUpdatedAt);
  if (Number.isFinite(Number(source?.overall_time_updated_at)))
    return Number(source.overall_time_updated_at);
  if (Number.isFinite(Number(source?.joinedAt))) return Number(source.joinedAt);
  return 0;
}

function getLiveOverallTimeSeconds(source, nowMs = Date.now()) {
  const baseSeconds = getOverallTimeSeconds(source);
  const updatedAt = getOverallTimeUpdatedAt(source);
  if (!updatedAt) return baseSeconds;
  const elapsedSeconds = Math.floor(Math.max(0, nowMs - updatedAt) / 1000);
  return baseSeconds + elapsedSeconds;
}

export default function LobbyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { lobbyId: routeLobbyId } = useParams();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);

  const gameRef = useRef(null);
  const sceneRef = useRef(null);
  const canvasRef = useRef(null);
  const proxHintRef = useRef(null);
  const proxHintRafRef = useRef(null);
  const musicPlayerRef = useRef(null);
  const sessionIdRef = useRef(null);
  const navigatingToPrivateRoomRef = useRef(false);

  // Automatic page refresh on switch space from private room
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.sessionStorage?.getItem("togetherus-refresh-on-lobby") === "true"
    ) {
      window.sessionStorage.removeItem("togetherus-refresh-on-lobby");
      window.location.reload();
    }
  }, []);

  const [myProfile, setMyProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);

  // Profile card state (clicked avatar)
  const [cardProfile, setCardProfile] = useState(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [sessionNotice, setSessionNotice] = useState("");
  const [blockedInviteUserIds, setBlockedInviteUserIds] = useState(
    () => new Set(),
  );
  const [blockedInviteSenderIds, setBlockedInviteSenderIds] = useState(
    () => new Set(),
  );
  const [myBlockedIds, setMyBlockedIds] = useState(() => new Set());
  // Full block rows from the DB — used by the Blocked Users management panel
  const [blockedUsersList, setBlockedUsersList] = useState([]);
  const [blockedListOpen, setBlockedListOpen] = useState(false);
  const [selectedFullProfileId, setSelectedFullProfileId] = useState(null);
  const [selectedFullProfile, setSelectedFullProfile] = useState(null);

  // Incoming invite state
  const [incomingInvite, setIncomingInvite] = useState(null);

  // Online count
  const [onlineCount, setOnlineCount] = useState(0);
  const [lobbyRoster, setLobbyRoster] = useState([]);
  const [leaderboardNowMs, setLeaderboardNowMs] = useState(() => Date.now());
  const lobbyRosterRef = useRef([]);
  const [directChatPeer, setDirectChatPeer] = useState(null);
  const [directMessages, setDirectMessages] = useState({});

  // DM consent state
  const [incomingDmRequest, setIncomingDmRequest] = useState(null);
  const [pendingDmRequest, setPendingDmRequest] = useState(null);
  const [pendingDmStatus, setPendingDmStatus] = useState(null); // 'declined' | null
  const [approvedDmPeers, setApprovedDmPeers] = useState(() => new Set());
  const [blockedDmSenderIds, setBlockedDmSenderIds] = useState(() => new Set());
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardHelpOpen, setLeaderboardHelpOpen] = useState(false);
  const [jukeboxOpen, setJukeboxOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [lobbyDirectoryOpen, setLobbyDirectoryOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [mobileMapAction, setMobileMapAction] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const membersRef = useRef(null);
  const [hasUnreadChat, setHasUnreadChat] = useState(false);
  const mapActions = Array.isArray(mobileMapAction)
    ? mobileMapAction
    : mobileMapAction
      ? [mobileMapAction]
      : [];
  const desktopMapAction =
    mapActions.find((action) => action.type === "feature") ||
    mapActions.find((action) => action.type === "proximity") ||
    null;

  // Pending outgoing invite: { roomId, displayName }
  const [pendingInvite, setPendingInvite] = useState(null);
  // Invite status toast: 'declined' | 'expired' | null
  const [inviteStatus, setInviteStatus] = useState(null);
  // Accepted trial room waiting for explicit start: { roomId, displayName }
  const [pendingTrialRoom, setPendingTrialRoom] = useState(
    location.state?.acceptedRoomId
      ? {
          roomId: location.state.acceptedRoomId,
          displayName: location.state.inviterName || "them",
        }
      : null,
  );
  const [startingRoom, setStartingRoom] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(() => {
    try {
      const raw = localStorage.getItem("togetherus-lobby-audio-enabled");
      return raw === null ? true : raw === "true";
    } catch {
      return true;
    }
  });
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  // Warm the /profile data while in the lobby so "Edit Profile" opens instantly
  // (no blue loading screen).
  useEffect(() => {
    prefetchPublicProfile();
  }, []);
  // (lobby invite is now a direct lobby URL — no server round-trip needed)
  const [linkInvite, setLinkInvite] = useState(null);
  const [linkInviteLoading, setLinkInviteLoading] = useState(false);
  const copyNoticeTimeoutRef = useRef(null);
  const sessionNoticeTimeoutRef = useRef(null);
  const inviteErrorTimeoutRef = useRef(null);
  const profileMenuRef = useRef(null);

  // "In Progress" popup shown when the player bumps the canvas (disabled) zone
  const [disabledZonePopup, setDisabledZonePopup] = useState(false);
  const disabledZoneTimerRef = useRef(null);
  const [betaPopupOpen, setBetaPopupOpen] = useState(false);
  const [showBetaNotice, setShowBetaNotice] = useState(true);

  const [mapReady, setMapReady] = useState(false);
  const [lobbySceneStarted, setLobbySceneStarted] = useState(false);
  const [lobbyJoined, setLobbyJoined] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  // The server-assigned lobby shard ID — set after lobby:join resolves
  const [activeLobbyId, setActiveLobbyId] = useState(null);
  const [musicZoneActive, setMusicZoneActive] = useState(false);
  const [leaderboardZoneActive, setLeaderboardZoneActive] = useState(false);
  const [localMusicState, setLocalMusicState] = useState(null);
  const [musicIsMuted, setMusicIsMuted] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitIntent, setExitIntent] = useState(null);
  const [charSelectOpen, setCharSelectOpen] = useState(false);
  const [charSaveToast, setCharSaveToast] = useState(false);
  const charSaveToastTimerRef = useRef(null);
  const [profileHintToast, setProfileHintToast] = useState(false);
  const profileHintToastTimerRef = useRef(null);
  const [lobbyExpiredToast, setLobbyExpiredToast] = useState(false);
  const lobbyExpiredToastTimerRef = useRef(null);
  const mobileChatOpenRef = useRef(false);
  // Join notifications — each entry: { id, displayName, avatarUrl }
  const [joinToasts, setJoinToasts] = useState([]);
  const [totalPairs, setTotalPairs] = useState(null);
  const [pairsLoading, setPairsLoading] = useState(true);
  // Clear the lobby-return sessionStorage key if present (no toast shown).
  useEffect(() => {
    try {
      window.sessionStorage?.removeItem("togetherus-lobby-return");
    } catch { /* best-effort */ }
  }, []);

  useEffect(() => {
    if (!activeLobbyId) {
      setTotalPairs(null);
      setPairsLoading(false);
      return undefined;
    }

    let cancelled = false;
    setPairsLoading(true);

    const fetchPairs = async () => {
      try {
        const res = await fetch(`${API_BASE}/stats/lobbies/${encodeURIComponent(activeLobbyId)}/matched-pairs`);
        const data = await res.json();
        if (!cancelled) setTotalPairs(data.totalPairsMatched ?? 0);
      } catch {
        if (!cancelled) setTotalPairs(null);
      } finally {
        if (!cancelled) setPairsLoading(false);
      }
    };

    fetchPairs();

    const interval = setInterval(fetchPairs, 60_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeLobbyId]);

  useEffect(() => {
    if (!charSelectOpen) return undefined;
    setCardProfile(null);
    setSelectedFullProfile(null);
    setProfileMenuOpen(false);
    setMobileChatOpen(false);
    window.dispatchEvent(new CustomEvent("characterModalOpen"));
    return () => {
      window.dispatchEvent(new CustomEvent("characterModalClose"));
    };
  }, [charSelectOpen]);

  useEffect(
    () => () => {
      if (copyNoticeTimeoutRef.current) {
        clearTimeout(copyNoticeTimeoutRef.current);
        copyNoticeTimeoutRef.current = null;
      }
      if (sessionNoticeTimeoutRef.current) {
        clearTimeout(sessionNoticeTimeoutRef.current);
        sessionNoticeTimeoutRef.current = null;
      }
      if (charSaveToastTimerRef.current) {
        clearTimeout(charSaveToastTimerRef.current);
        charSaveToastTimerRef.current = null;
      }
      if (profileHintToastTimerRef.current) {
        clearTimeout(profileHintToastTimerRef.current);
        profileHintToastTimerRef.current = null;
      }
      if (lobbyExpiredToastTimerRef.current) {
        clearTimeout(lobbyExpiredToastTimerRef.current);
        lobbyExpiredToastTimerRef.current = null;
      }
    },
    [],
  );

  // Auto-dismiss mobile/tablet beta notice toast 10 seconds after user joins
  useEffect(() => {
    if (!lobbyJoined) return undefined;
    const timer = setTimeout(() => {
      setShowBetaNotice(false);
    }, 10000); // 10 seconds
    return () => clearTimeout(timer);
  }, [lobbyJoined]);

  // Fix 5A: Dispatch resize events after mount so Phaser reads correct
  // container dimensions when navigating here programmatically.
  useEffect(() => {
    const t1 = setTimeout(() => window.dispatchEvent(new Event("resize")), 100);
    const t2 = setTimeout(() => window.dispatchEvent(new Event("resize")), 500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    if (disabledZoneTimerRef.current) {
      clearTimeout(disabledZoneTimerRef.current);
      disabledZoneTimerRef.current = null;
    }
  }, []);

  // Lobby entry profile click guide toast (shows every time the user joins, auto-dismisses after 6s)
  useEffect(() => {
    if (!lobbyJoined) return;

    const showTimer = setTimeout(() => {
      setProfileHintToast(true);

      if (profileHintToastTimerRef.current)
        clearTimeout(profileHintToastTimerRef.current);
      profileHintToastTimerRef.current = setTimeout(() => {
        setProfileHintToast(false);
        profileHintToastTimerRef.current = null;
      }, 6000);
    }, 1500);

    return () => {
      clearTimeout(showTimer);
      if (profileHintToastTimerRef.current) {
        clearTimeout(profileHintToastTimerRef.current);
        profileHintToastTimerRef.current = null;
      }
    };
  }, [lobbyJoined]);

  // Monitor cardProfile opening to dismiss Phaser floating hints and React toast
  useEffect(() => {
    if (cardProfile) {
      if (sceneRef.current?.dismissProfileHints) {
        sceneRef.current.dismissProfileHints();
      }
      setProfileHintToast(false);
      if (profileHintToastTimerRef.current) {
        clearTimeout(profileHintToastTimerRef.current);
        profileHintToastTimerRef.current = null;
      }
    }
  }, [cardProfile]);

  // Sync mobileChatOpenRef and clear unread indicator when chat is opened
  useEffect(() => {
    mobileChatOpenRef.current = mobileChatOpen;
    if (mobileChatOpen) setHasUnreadChat(false);
  }, [mobileChatOpen]);

  const showSessionNotice = useCallback((message, duration = 4200) => {
    setSessionNotice(message);
    if (sessionNoticeTimeoutRef.current) {
      clearTimeout(sessionNoticeTimeoutRef.current);
    }
    sessionNoticeTimeoutRef.current = setTimeout(() => {
      setSessionNotice("");
      sessionNoticeTimeoutRef.current = null;
    }, duration);
  }, []);

  useEffect(() => {
    const reason = String(location.state?.reason || "").trim();
    if (!reason) return;
    if (reason === "partner_left") {
      showSessionNotice("They wandered off - back to lobby");
      return;
    }
    if (reason === "left_private_room") {
      showSessionNotice("You left the private room");
    }
  }, [location.key, location.state?.reason, showSessionNotice]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "togetherus-lobby-audio-enabled",
        audioEnabled ? "true" : "false",
      );
    } catch {}
  }, [audioEnabled]);

  useEffect(() => {
    if (!lobbyJoined || !activeLobbyId || !token) return;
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

    fetch(`${API_BASE}/session/join`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomId: `lobby:${activeLobbyId}` }),
    })
      .then((res) => res.json())
      .then((data) => {
        const joinedSessionId = data?.sessionId;
        if (!joinedSessionId) return;
        if (mounted) {
          sessionIdRef.current = joinedSessionId;
          return;
        }
        if (cleanedUp) sendLeaveBeacon(joinedSessionId);
      })
      .catch(() => {});

    const handleUnload = () => {
      if (sessionIdRef.current) sendLeaveBeacon(sessionIdRef.current);
    };

    window.addEventListener("beforeunload", handleUnload);

    return () => {
      mounted = false;
      cleanedUp = true;
      handleUnload();
      window.removeEventListener("beforeunload", handleUnload);
      sessionIdRef.current = null;
    };
  }, [activeLobbyId, lobbyJoined, token]);

  useEffect(() => {
    if (!lobbyJoined) return;
    const key = `togetherus-lobby-beta-popup-${activeLobbyId || "default"}`;
    try {
      if (sessionStorage.getItem(key) === "true") return;
      sessionStorage.setItem(key, "true");
    } catch {
      // best effort
    }
    setBetaPopupOpen(true);
  }, [activeLobbyId, lobbyJoined]);

  // Drive the desktop key hint position above the player nametag in real time.
  useEffect(() => {
    if (!desktopMapAction) {
      if (proxHintRafRef.current) {
        cancelAnimationFrame(proxHintRafRef.current);
        proxHintRafRef.current = null;
      }
      return;
    }

    const keyOffsetTs = desktopMapAction.type === "proximity" ? 2.55 : 2.35;
    const tick = () => {
      const el = proxHintRef.current;
      const scene = sceneRef.current;
      if (el && scene) {
        const container = scene._myContainer;
        const cam = scene.cameras?.main;
        const canvas = scene.scale?.canvas;
        if (container && cam && canvas) {
          const rect = canvas.getBoundingClientRect();
          const cssScaleX = canvas.width ? rect.width / canvas.width : 1;
          const cssScaleY = canvas.height ? rect.height / canvas.height : 1;
          const wv = cam.worldView;
          const ts = scene._tileSize || 32;
          const canvasX = (container.x - wv.x) * cam.zoom;
          const canvasY = (container.y - ts * keyOffsetTs - wv.y) * cam.zoom;
          el.style.left = `${Math.round(rect.left + canvasX * cssScaleX)}px`;
          el.style.top = `${Math.round(rect.top + canvasY * cssScaleY)}px`;
        }
      }
      proxHintRafRef.current = requestAnimationFrame(tick);
    };

    proxHintRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (proxHintRafRef.current) {
        cancelAnimationFrame(proxHintRafRef.current);
        proxHintRafRef.current = null;
      }
    };
  }, [desktopMapAction]);

  useEffect(() => {
    sceneRef.current?.setMovementLocked?.(leaderboardOpen);
    return () => sceneRef.current?.setMovementLocked?.(false);
  }, [leaderboardOpen]);

  useEffect(() => {
    sceneRef.current?.setMovementLocked?.(jukeboxOpen);
    return () => sceneRef.current?.setMovementLocked?.(false);
  }, [jukeboxOpen]);

  useEffect(() => {
    if (!jukeboxOpen) return;
    const handleEscape = (e) => {
      if (e.key === "Escape") setJukeboxOpen(false);
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [jukeboxOpen]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    handleFullscreenChange();
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
      return;
    }
    document.exitFullscreen?.();
    sceneRef.current?.setMovementLocked?.(false);
    return () => sceneRef.current?.setMovementLocked?.(false);
  }, []);

  const handleZoomIn  = useCallback(() => { sceneRef.current?.stepZoom?.(1);  }, []);
  const handleZoomOut = useCallback(() => { sceneRef.current?.stepZoom?.(-1); }, []);

  useEffect(() => {
    if (!membersOpen) return;
    const handleOutside = (e) => {
      if (membersRef.current && !membersRef.current.contains(e.target)) {
        setMembersOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [membersOpen]);

  useEffect(() => {
    if (!leaderboardOpen) return undefined;
    const handleEscape = (event) => {
      if (event.key === "Escape") setLeaderboardOpen(false);
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [leaderboardOpen]);

  useEffect(() => {
    const mediaNodes = document.querySelectorAll("audio");
    mediaNodes.forEach((node) => {
      node.muted = !audioEnabled;
    });
  }, [audioEnabled, cardProfile, profileMenuOpen]);

  useEffect(() => {
    if (!profileMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!profileMenuRef.current?.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setProfileMenuOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [profileMenuOpen]);

  // Lobby users snapshot (userId -> data)
  const usersRef = useRef(new Map());
  // True once lobby:join ACK has returned — gates move events sent to socket
  const lobbyJoinedRef = useRef(false);
  // Authoritative spawn position returned by the server after join
  const selfPositionRef = useRef(null);
  // Interval handle for periodic snapshot recovery
  const snapshotIntervalRef = useRef(null);

  const getOnlineCountFromUsers = useCallback(
    (usersMap = usersRef.current) => {
      const selfMissing =
        lobbyJoinedRef.current && user?.id && !usersMap.has(user.id);
      return usersMap.size + (selfMissing ? 1 : 0);
    },
    [user?.id],
  );

  const syncLobbyRoster = useCallback(
    (usersMap = usersRef.current) => {
      const rows = [...usersMap.values()];
      if (lobbyJoinedRef.current && user?.id && !usersMap.has(user.id)) {
        rows.push({
          ...(selfPositionRef.current || {}),
          userId: user.id,
          displayName: myProfile?.display_name || user?.name || "You",
          vibeTag: Array.isArray(myProfile?.interests)
            ? myProfile.interests[0] || ""
            : "",
          likesCount: getLikeCount(myProfile),
          likes_count: getLikeCount(myProfile),
          overallTimeSeconds:
            getOverallTimeSeconds(selfPositionRef.current) ||
            getOverallTimeSeconds(myProfile),
          overall_time_seconds:
            getOverallTimeSeconds(selfPositionRef.current) ||
            getOverallTimeSeconds(myProfile),
          overallTimeUpdatedAt:
            selfPositionRef.current?.overallTimeUpdatedAt ||
            selfPositionRef.current?.overall_time_updated_at ||
            selfPositionRef.current?.joinedAt ||
            Date.now(),
          overall_time_updated_at:
            selfPositionRef.current?.overallTimeUpdatedAt ||
            selfPositionRef.current?.overall_time_updated_at ||
            selfPositionRef.current?.joinedAt ||
            Date.now(),
          joinedAt: selfPositionRef.current?.joinedAt || Date.now(),
        });
      }
      lobbyRosterRef.current = rows;
      setLobbyRoster(rows);
    },
    [myProfile, user?.id, user?.name],
  );

  const applyLobbySnapshot = useCallback(
    (users = []) => {
      const normalizedUsers = Array.isArray(users)
        ? users.filter((u) => u?.userId)
        : [];
      const nextUsers = new Map(normalizedUsers.map((u) => [u.userId, u]));
      usersRef.current = nextUsers;
      setOnlineCount(getOnlineCountFromUsers(nextUsers));
      syncLobbyRoster(nextUsers);

      const scene = sceneRef.current;
      if (!scene) return;
      scene.removeRemoteAvatarsNotIn?.(
        new Set(
          normalizedUsers
            .filter((u) => u.userId !== user?.id)
            .map((u) => u.userId),
        ),
      );
      normalizedUsers.forEach((u) => {
        if (u.userId === user?.id) return;
        scene.spawnRemoteAvatar(
          u.userId,
          u.avatarId,
          u.x,
          u.y,
          u.displayName,
          u.vibeTag,
          u.direction || "down",
        );
      });
    },
    [getOnlineCountFromUsers, syncLobbyRoster, user?.id],
  );

  const handleSnapshot = useCallback(
    (users) => {
      applyLobbySnapshot(users);
    },
    [applyLobbySnapshot],
  );

  const handleUserJoined = useCallback(
    (data) => {
      if (data.userId === user?.id) return;
      usersRef.current.set(data.userId, data);
      setOnlineCount(getOnlineCountFromUsers());
      syncLobbyRoster();
      sceneRef.current?.spawnRemoteAvatar(
        data.userId,
        data.avatarId,
        data.x,
        data.y,
        data.displayName,
        data.vibeTag,
        data.direction || "down",
      );

      // Show join notification
      const toastId = `${data.userId}-${Date.now()}`;
      setJoinToasts((prev) => {
        const next = [
          ...prev,
          {
            id: toastId,
            displayName: data.displayName || "Someone",
            avatarUrl: data.avatar_url || null,
          },
        ];
        return next.slice(-3); // keep at most 3 visible at once
      });
      setTimeout(() => {
        setJoinToasts((prev) => prev.filter((t) => t.id !== toastId));
      }, 3000);
    },
    [getOnlineCountFromUsers, syncLobbyRoster, user?.id],
  );

  const handleUserMoved = useCallback(
    (data) => {
      if (data.userId === user?.id) return;
      usersRef.current.set(data.userId, {
        ...(usersRef.current.get(data.userId) || {}),
        ...data,
      });
      setOnlineCount(getOnlineCountFromUsers());
      syncLobbyRoster();
      sceneRef.current?.updateRemoteAvatar(
        data.userId,
        data.x,
        data.y,
        data.direction,
        data,
      );
    },
    [getOnlineCountFromUsers, syncLobbyRoster, user?.id],
  );

  const handleUserLeft = useCallback(
    (userId) => {
      if (userId === user?.id) return;
      usersRef.current.delete(userId);
      setOnlineCount(getOnlineCountFromUsers());
      syncLobbyRoster();
      sceneRef.current?.removeRemoteAvatar(userId);
    },
    [getOnlineCountFromUsers, syncLobbyRoster, user?.id],
  );

  const handleInviteReceived = useCallback(
    (data) => {
      const senderId = String(data?.fromUserId || "").trim();
      if (senderId && blockedInviteSenderIds.has(senderId)) return;
      setIncomingInvite(data);
    },
    [blockedInviteSenderIds],
  );

  const handleInviteAccepted = useCallback(
    (roomId) => {
      if (!roomId) return;
      setPendingInvite(null);
      setPendingTrialRoom(null);
      setIncomingInvite(null);
      navigatingToPrivateRoomRef.current = true;
      navigate(
        `/home?autoJoin=1&inviteSession=1&privateRoomId=${encodeURIComponent(String(roomId))}`,
        {
          state: { autoJoin: true, lobbyInviteRoom: true },
        },
      );
    },
    [navigate],
  );

  const handleInviteDeclined = useCallback(() => {
    setPendingInvite(null);
    setInviteStatus("declined");
    setTimeout(() => setInviteStatus(null), 3500);
  }, []);

  const handleInviteExpired = useCallback(() => {
    setPendingInvite(null);
    setInviteStatus("expired");
    setTimeout(() => setInviteStatus(null), 3500);
  }, []);

  const handleInviteFailed = useCallback((payload = {}) => {
    const reason = String(payload?.reason || "").trim();
    setPendingInvite(null);
    if (reason === "user_offline") {
      setInviteError("Invite could not be delivered - user is offline");
      return;
    }
    if (reason === "not_delivered") {
      setInviteError("Invite could not be delivered - user may be away");
      return;
    }
    setInviteError("Invite failed");
  }, []);

  const handlePrivateRoomJoinFailed = useCallback((payload = {}) => {
    const reason = String(payload?.reason || "").trim();
    setIncomingInvite(null);
    setPendingInvite(null);
    if (reason === "sender_left") {
      setInviteError("User left before you could join");
      return;
    }
    setInviteError("Could not join private room");
  }, []);

  const handleInviteBlocked = useCallback((payload = {}) => {
    const blockedById = String(payload?.blockedBy || "").trim();
    if (!blockedById) return;

    setPendingInvite(null);
    setInviteStatus(null);
    setBlockedInviteUserIds((prev) => {
      const next = new Set(prev);
      next.add(blockedById);
      return next;
    });
    setCardProfile((current) => {
      if (!current) return current;
      const currentUserId = String(
        current.user_id || current.userId || current.id || "",
      ).trim();
      if (!currentUserId || currentUserId !== blockedById) return current;
      return {
        ...current,
        invites_disabled: true,
        invitesDisabled: true,
      };
    });
    setInviteError("");
  }, []);

  const handleStartTrialRoom = useCallback(async () => {
    if (!pendingTrialRoom || startingRoom) return;
    navigatingToPrivateRoomRef.current = true;
    setStartingRoom(true);
    try {
      await startTrialRoom(pendingTrialRoom.roomId);
      navigate(
        `/home?autoJoin=1&inviteSession=1&privateRoomId=${encodeURIComponent(String(pendingTrialRoom.roomId))}`,
        { state: { autoJoin: true, lobbyInviteRoom: true } },
      );
    } catch {
      navigatingToPrivateRoomRef.current = false;
      setStartingRoom(false);
    }
  }, [navigate, pendingTrialRoom, startingRoom]);

  const handleTrialRoomStarted = useCallback(
    (roomId, roomUrl) => {
      const targetPath =
        roomUrl ||
        (roomId
          ? `/home?autoJoin=1&inviteSession=1&privateRoomId=${encodeURIComponent(String(roomId))}`
          : null);
      if (!targetPath) return;
      setPendingTrialRoom(null);
      setPendingInvite(null);
      setIncomingInvite(null);
      navigatingToPrivateRoomRef.current = true;
      if (String(targetPath).startsWith("/home")) {
        navigate(targetPath, {
          state: { autoJoin: true, lobbyInviteRoom: true },
        });
        return;
      }
      navigate(targetPath);
    },
    [navigate],
  );

  useEffect(() => {
    if (!pendingTrialRoom?.roomId) return;
    navigatingToPrivateRoomRef.current = true;
    navigate(
      `/home?autoJoin=1&inviteSession=1&privateRoomId=${encodeURIComponent(String(pendingTrialRoom.roomId))}`,
      { state: { autoJoin: true, lobbyInviteRoom: true } },
    );
  }, [navigate, pendingTrialRoom?.roomId]);

  const handleProfileLikeUpdated = useCallback(
    (data = {}) => {
      const likedUserId = data.userId || data.likedUserId;
      if (!likedUserId) return;
      const nextCount = Number.isFinite(Number(data.likesCount))
        ? Number(data.likesCount)
        : Number.isFinite(Number(data.likes_count))
          ? Number(data.likes_count)
          : null;

      const applyUpdate = (profile) => {
        if (!profile) return profile;
        const profileUserId = profile.user_id || profile.userId || profile.id;
        if (profileUserId !== likedUserId) return profile;
        const next = {
          ...profile,
          ...(nextCount !== null
            ? { likesCount: nextCount, likes_count: nextCount }
            : {}),
        };
        if (data.likerId === user?.id) {
          const nextIsLiked = Boolean(data.isLiked ?? data.is_liked);
          next.isLiked = nextIsLiked;
          next.is_liked = nextIsLiked;
        }
        return next;
      };

      setCardProfile(applyUpdate);
      setSelectedFullProfile(applyUpdate);
      const lobbyUser = usersRef.current.get(likedUserId);
      if (lobbyUser && nextCount !== null) {
        usersRef.current.set(likedUserId, {
          ...lobbyUser,
          likesCount: nextCount,
          likes_count: nextCount,
        });
        syncLobbyRoster();
      }
      setMyProfile((current) => {
        const currentUserId =
          current?.user_id || current?.userId || current?.id || user?.id;
        if (currentUserId !== likedUserId) return current;
        return applyUpdate({ ...current, user_id: currentUserId });
      });
    },
    [syncLobbyRoster, user?.id],
  );

  // getLobbyUserLabel must be declared before the DM consent handlers and
  // before useLobbySocket, because DM callbacks are passed into that hook.
  const getLobbyUserLabel = useCallback((targetUserId) => {
    const id = String(targetUserId || "");
    const entry =
      usersRef.current.get(id) ||
      lobbyRosterRef.current.find((row) => String(row?.userId || "") === id);
    return entry?.name || entry?.displayName || entry?.display_name || "Player";
  }, []);

  // ── DM consent handlers ────────────────────────────────────────────────────

  const handleDmRequestReceived = useCallback(
    (data) => {
      const senderId = String(data?.requesterId || "").trim();
      if (!senderId) return;
      if (
        blockedDmSenderIds.has(senderId) ||
        blockedInviteSenderIds.has(senderId)
      )
        return;
      setIncomingDmRequest(data);
    },
    [blockedDmSenderIds, blockedInviteSenderIds],
  );

  const handleDmRequestAccepted = useCallback(
    ({ withUserId, withDisplayName } = {}) => {
      if (!withUserId) return;
      setApprovedDmPeers((prev) => {
        const n = new Set(prev);
        n.add(withUserId);
        return n;
      });
      setPendingDmRequest(null);
      setPendingDmStatus(null);
      setCardProfile(null);
      setDirectChatPeer({
        userId: withUserId,
        displayName: withDisplayName || getLobbyUserLabel(withUserId),
      });
    },
    [getLobbyUserLabel],
  );

  const handleDmRequestDeclined = useCallback(() => {
    setPendingDmRequest(null);
    setPendingDmStatus("declined");
    setTimeout(() => setPendingDmStatus(null), 3500);
  }, []);

  const handleDmRequestBlocked = useCallback(() => {
    setPendingDmRequest(null);
    setPendingDmStatus(null);
  }, []);

  // Received when the OTHER user blocks us mid-chat — close our panel silently.
  const handleDmBlocked = useCallback(({ byUserId } = {}) => {
    const uid = String(byUserId || "").trim();
    if (uid) {
      setBlockedInviteSenderIds((prev) => {
        const n = new Set(prev);
        n.add(uid);
        return n;
      });
      setBlockedDmSenderIds((prev) => {
        const n = new Set(prev);
        n.add(uid);
        return n;
      });
      setApprovedDmPeers((prev) => {
        const n = new Set(prev);
        n.delete(uid);
        return n;
      });
    }
    setDirectChatPeer((current) => {
      if (current && String(current.userId || "") === uid) return null;
      return current;
    });
  }, []);

  const handleZoneChange = useCallback((zoneId) => {
    setMusicZoneActive(zoneId === "music");
    setLeaderboardZoneActive(zoneId === "leaderboard");
  }, []);

  const handleFeatureInteract = useCallback((zone) => {
    if (zone?.feature === "leaderboard") {
      setLeaderboardOpen(true);
    } else if (zone?.feature === "music") {
      setJukeboxOpen(true);
    }
  }, []);

  const handleDisabledZoneEnter = useCallback(() => {
    setDisabledZonePopup(true);
    clearTimeout(disabledZoneTimerRef.current);
    disabledZoneTimerRef.current = setTimeout(
      () => setDisabledZonePopup(false),
      3000,
    );
  }, []);

  const handleMobileMapAction = useCallback((action) => {
    if (action?.type === "view-profile" && action?.userId) {
      handleAvatarClickRef.current?.(action.userId);
      return;
    }
    sceneRef.current?.requestMobileAction?.(action);
  }, []);

  const {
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
    socket,
  } = useLobbySocket({
    onSnapshot: handleSnapshot,
    onUserJoined: handleUserJoined,
    onUserMoved: handleUserMoved,
    onUserLeft: handleUserLeft,
    onInviteReceived: handleInviteReceived,
    onInviteAccepted: handleInviteAccepted,
    onInviteDeclined: handleInviteDeclined,
    onInviteExpired: handleInviteExpired,
    onInviteFailed: handleInviteFailed,
    onInviteBlocked: handleInviteBlocked,
    onPrivateRoomJoinFailed: handlePrivateRoomJoinFailed,
    onTrialRoomStarted: handleTrialRoomStarted,
    onProfileLikeUpdated: handleProfileLikeUpdated,
    onDmRequestReceived: handleDmRequestReceived,
    onDmRequestAccepted: handleDmRequestAccepted,
    onDmRequestDeclined: handleDmRequestDeclined,
    onDmRequestBlocked: handleDmRequestBlocked,
    onDmBlocked: handleDmBlocked,
  });

  // Track unread lobby chat messages — set dot when new message arrives while chat is closed
  useEffect(() => {
    if (!socket) return;
    const onChatRecv = () => {
      if (!mobileChatOpenRef.current) setHasUnreadChat(true);
    };
    socket.on("lobby:chat:recv", onChatRecv);
    return () => {
      socket.off("lobby:chat:recv", onChatRecv);
    };
  }, [socket]);

  const interceptExit = useCallback(
    (intent) => {
      if (intent === "leave") {
        leaveLobby();
        navigate("/lobby/directory", { replace: true });
        return;
      }
      setExitIntent(intent);
      setExitModalOpen(true);
    },
    [leaveLobby, navigate],
  );

  // Called when the LOCAL user clicks Block inside the chat panel.
  // Must be after useLobbySocket so sendDmBlock is in scope.
  const handleBlockDmPeer = useCallback(async () => {
    if (!directChatPeer?.userId) return;
    const peerId = String(directChatPeer.userId);
    setDirectChatPeer(null);
    setApprovedDmPeers((prev) => {
      const n = new Set(prev);
      n.delete(peerId);
      return n;
    });
    setBlockedInviteUserIds((prev) => {
      const n = new Set(prev);
      n.add(peerId);
      return n;
    });
    await sendDmBlock(peerId).catch(() => {});
  }, [directChatPeer, sendDmBlock]);

  const { roomState: lobbyMusicState, syncInitialized: musicSyncDone } =
    useMusicSync(socket, lobbyJoined);
  // lobbyMusicState tracks server-side events (load/play/pause from remote clients).
  // localMusicState tracks MusicPlayer's own state, which IS updated by the local
  // emitPlay/emitPause calls — the server uses socket.to() which excludes the sender,
  // so lobbyMusicState.isPlaying is never flipped for the client who initiated playback.
  // Use localMusicState as the authoritative source for isPlaying so the mini-player
  // and the queue auto-play guard both reflect the actual player state.
  const activeMusicState = (() => {
    const base = lobbyMusicState?.trackUri ? lobbyMusicState : localMusicState;
    if (!base) return null;
    return { ...base, isPlaying: localMusicState?.isPlaying ?? base.isPlaying };
  })();

  // On mobile the topbar is 72px tall and the mini music player sits at ~y=80-124.
  // Status banners use fixed positioning so they're always in the viewport,
  // z-[35] clears the mini player (z-30) while staying below the topbar (z-50).
  // When the mini player is visible we push the banner below it; otherwise we
  // anchor it 8px below the topbar. On xl+ the mini player is hidden so we
  // keep the original top-[60px] (12px below the 48px desktop topbar).
  const hasMiniPlayer = Boolean(activeMusicState?.trackUri && !jukeboxOpen);
  const statusBannerClass = hasMiniPlayer
    ? 'fixed top-[132px] xl:top-[60px] left-1/2 -translate-x-1/2 z-[35]'
    : 'fixed top-[80px] xl:top-[60px] left-1/2 -translate-x-1/2 z-[35]';

  const { queue, queueError, addToQueue, popFromQueue, upvote, voteSkip, skipVotes, clearQueueError } =
    useLobbyMusicQueue(socket, lobbyJoined);

  const selfUserIdRef = useRef(user?.id);
  useEffect(() => {
    selfUserIdRef.current = user?.id;
  }, [user?.id]);

  const appendDirectMessage = useCallback((peerUserId, message) => {
    const key = String(peerUserId || "");
    if (!key || !message?.id) return;
    setDirectMessages((prev) => {
      const existing = prev[key] || [];
      if (existing.some((item) => item.id === message.id)) return prev;
      const updated = [...existing.slice(-49), message];
      writeDmChatHistory(selfUserIdRef.current, key, updated);
      return { ...prev, [key]: updated };
    });
  }, []);

  // Load persisted DM history when opening a chat panel with a peer.
  useEffect(() => {
    const peerId = String(directChatPeer?.userId || "");
    const selfId = selfUserIdRef.current;
    if (!peerId || !selfId) return;
    const saved = readDmChatHistory(selfId, peerId);
    if (!saved.length) return;
    setDirectMessages((prev) => {
      const existing = prev[peerId] || [];
      const merged = [...saved, ...existing];
      const seen = new Set();
      const deduped = [];
      for (const m of merged) {
        if (m?.id && !seen.has(m.id)) {
          seen.add(m.id);
          deduped.push(m);
        }
      }
      return { ...prev, [peerId]: deduped.slice(-50) };
    });
  }, [directChatPeer?.userId]);

  // Opens the chat panel directly — only call when the pair is already approved
  // (e.g. when receiving an incoming DM message or after consent is granted).
  const openDirectChatForUser = useCallback(
    (targetUserId) => {
      const id =
        typeof targetUserId === "object"
          ? String(targetUserId?.userId || targetUserId?.socketId || "")
          : String(targetUserId || "");
      if (!id || id === String(user?.id || "")) return;
      setCardProfile(null);
      setInviteError("");
      setDirectChatPeer({
        userId: id,
        displayName: getLobbyUserLabel(id),
      });
    },
    [getLobbyUserLabel, user?.id],
  );

  // Consent-gated entry point for DM initiation (proximity trigger, etc.).
  // If the pair is already approved we open the panel directly; otherwise
  // we emit a DM request and wait for the target to accept.
  const initiateDmRequest = useCallback(
    async (targetUserId) => {
      const id =
        typeof targetUserId === "object"
          ? String(targetUserId?.userId || targetUserId?.socketId || "")
          : String(targetUserId || "");
      if (!id || id === String(user?.id || "")) return;

      if (approvedDmPeers.has(id)) {
        openDirectChatForUser(id);
        return;
      }

      try {
        const res = await sendDmRequest(id);
        if (res?.alreadyApproved) {
          setApprovedDmPeers((prev) => {
            const n = new Set(prev);
            n.add(id);
            return n;
          });
          openDirectChatForUser(id);
          return;
        }
        if (res?.ok) {
          setPendingDmRequest({
            toUserId: id,
            displayName: getLobbyUserLabel(id),
          });
        }
      } catch (err) {
        setInviteError(err?.message || "Could not send chat request");
        if (inviteErrorTimeoutRef.current)
          clearTimeout(inviteErrorTimeoutRef.current);
        inviteErrorTimeoutRef.current = setTimeout(() => {
          setInviteError("");
          inviteErrorTimeoutRef.current = null;
        }, 3500);
      }
    },
    [
      approvedDmPeers,
      getLobbyUserLabel,
      openDirectChatForUser,
      sendDmRequest,
      user?.id,
    ],
  );

  useEffect(() => {
    if (!socket) return;
    const handleDirectMessage = ({ message } = {}) => {
      const fromUserId = String(message?.fromUser?.id || "");
      if (!fromUserId) return;
      appendDirectMessage(fromUserId, message);
      // Receiving a message implies the pair is approved — cache it so subsequent
      // proximity triggers open the panel directly without re-requesting.
      setApprovedDmPeers((prev) => {
        const n = new Set(prev);
        n.add(fromUserId);
        return n;
      });
      setCardProfile(null);
      setDirectChatPeer({
        userId: fromUserId,
        displayName:
          message?.fromUser?.displayName || getLobbyUserLabel(fromUserId),
      });
    };
    socket.on("lobby:dm:recv", handleDirectMessage);
    return () => {
      socket.off("lobby:dm:recv", handleDirectMessage);
    };
  }, [appendDirectMessage, getLobbyUserLabel, socket]);

  useEffect(() => {
    const handleDirectMessageEvent = (event) => {
      const message = event?.detail?.message;
      const fromUserId = String(message?.fromUser?.id || "");
      if (!fromUserId) return;
      appendDirectMessage(fromUserId, message);
      setApprovedDmPeers((prev) => {
        const n = new Set(prev);
        n.add(fromUserId);
        return n;
      });
      setCardProfile(null);
      setDirectChatPeer({
        userId: fromUserId,
        displayName:
          message?.fromUser?.displayName || getLobbyUserLabel(fromUserId),
      });
    };
    window.addEventListener(
      "togetherus:lobby-dm-recv",
      handleDirectMessageEvent,
    );
    return () => {
      window.removeEventListener(
        "togetherus:lobby-dm-recv",
        handleDirectMessageEvent,
      );
    };
  }, [appendDirectMessage, getLobbyUserLabel]);

  // Disable/enable the Phaser LobbyScene keyboard while the jukebox search input is focused
  const disableLobbyPhaser = useCallback(() => {
    const scene = sceneRef.current;
    if (scene?.input?.keyboard) scene.input.keyboard.enabled = false;
  }, []);
  const enableLobbyPhaser = useCallback(() => {
    const scene = sceneRef.current;
    if (scene?.input?.keyboard) scene.input.keyboard.enabled = true;
  }, []);

  const handlePlayPause = useCallback(() => {
    musicPlayerRef.current?.handlePlayPause();
  }, []);

  const handleMuteToggle = useCallback(() => {
    musicPlayerRef.current?.toggleMute();
  }, []);

  // Auto-play the top queue item when no track is loaded yet.
  // Once any track is loading or playing (trackUri set), this effect is suppressed —
  // further queue advancement is handled server-side via music:auto-next when the
  // track ends. Guarding on trackUri (not isPlaying) prevents a re-fire loop:
  // loadAndPlay sets isPlaying=false briefly while the YT player is initialising,
  // which would retrigger the effect and chain-load every queued song at once.
  // Guard: wait for music:sync to complete so we don't race against an already-playing track.
  useEffect(() => {
    if (!socket || !musicSyncDone) return;
    if (queue.length === 0) return;
    if (activeMusicState?.trackUri) return;
    if (!musicPlayerRef.current?.loadAndPlay) return;

    const sorted = [...queue].sort(
      (a, b) => b.votes - a.votes || a.addedAt - b.addedAt,
    );
    const next = sorted[0];
    if (!next?.videoId) return;

    musicPlayerRef.current.loadAndPlay(next.videoId, {
      videoId: next.videoId,
      title: next.title,
      channel: next.channel,
      thumbnail: next.thumbnail,
    });
    // Optimistically remove from local queue before the server's queue:updated
    // broadcast arrives — prevents this effect from re-firing with a stale non-empty
    // queue in the window between the emit and the broadcast.
    popFromQueue(next.id);
  }, [queue, socket, activeMusicState?.trackUri, musicSyncDone, popFromQueue]);

  useEffect(() => {
    const musicIsPlaying = Boolean(
      activeMusicState?.trackUri && activeMusicState?.isPlaying,
    );
    sceneRef.current?.setMusicDanceFloorActive?.(musicIsPlaying);
    sceneRef.current?.setMusicDanceFloorSpotlightActive?.(musicZoneActive);
    sceneRef.current?.setLeaderboardSpotlightActive?.(leaderboardZoneActive);
    return () => {
      sceneRef.current?.setMusicDanceFloorActive?.(false);
      sceneRef.current?.setMusicDanceFloorSpotlightActive?.(false);
      sceneRef.current?.setLeaderboardSpotlightActive?.(false);
    };
  }, [
    activeMusicState?.trackUri,
    activeMusicState?.isPlaying,
    mapReady,
    musicZoneActive,
    leaderboardZoneActive,
  ]);

  // Track whether the user has clicked since music started so we know audio is unlocked.
  // Keep listening while a track exists: if the YT iframe misses the first
  // gesture during load/reconnect/HMR, the next real gesture can recover audio.
  useEffect(() => {
    if (!activeMusicState?.trackUri) return;
    const onUnlock = () => {
      const wasUnlocked = audioUnlocked;
      if (!wasUnlocked) setAudioUnlocked(true);
      // Also tell the MusicPlayer to unmute regardless of whether its own
      // playerReady-gated listener has registered yet (race condition fix).
      musicPlayerRef.current?.unlockAudio?.();
      if (!wasUnlocked && !activeMusicState?.isPlaying) {
        musicPlayerRef.current?.ensurePlay?.();
      }
    };
    document.addEventListener("click", onUnlock, { capture: true });
    document.addEventListener("keydown", onUnlock, { capture: true });
    return () => {
      document.removeEventListener("click", onUnlock, true);
      document.removeEventListener("keydown", onUnlock, true);
    };
  }, [activeMusicState?.trackUri, audioUnlocked]);

  const handleExitConfirm = useCallback(() => {
    const intent = exitIntent;
    setExitModalOpen(false);
    setExitIntent(null);
    if (intent === "leave") {
      leaveLobby();
      navigate("/lobby/directory", { replace: true });
    } else if (intent === "logout") {
      leaveLobby();
      useAuthStore.getState().logout();
    }
  }, [exitIntent, leaveLobby, navigate]);

  // Load own public profile
  useEffect(() => {
    Promise.all([getLobbyEligibility(), getMyPublicProfile()])
      .then(([eligibility, res]) => {
        if (!eligibility?.eligible || !res?.profile?.is_complete) {
          navigate("/public-room");
          return;
        }
        setMyProfile(res.profile);
      })
      .catch(() =>
        navigate("/create-profile", {
          replace: true,
          state: { from: "/lobby" },
        }),
      )
      .finally(() => setProfileLoading(false));
    getMyBlockList()
      .then((data) => {
        const rows = Array.isArray(data?.blocks) ? data.blocks : [];
        const ids = new Set(rows.map((b) => String(b.blocked_id)));
        setMyBlockedIds(ids);
        // Keep invite button disabled for users blocked in previous sessions
        setBlockedInviteUserIds(ids);
        setBlockedUsersList(rows);
      })
      .catch(() => {});
  }, []);

  // Init Phaser once profile is loaded
  useEffect(() => {
    if (profileLoading || !myProfile || !canvasRef.current) return;
    setLobbySceneStarted(true);

    const config = {
      // Canvas renderer avoids WebGL sub-pixel UV seams between tiles when FIT scaling is non-integer
      type: Phaser.CANVAS,
      banner: false,
      autoRound: true,
      parent: canvasRef.current,
      pixelArt: true,
      roundPixels: true,
      backgroundColor: "#0d1b3e",
      render: {
        antialias: false,
        antialiasGL: false,
        roundPixels: true,
        pixelArt: true,
        imageSmoothingEnabled: false,
      },
      physics: { default: "arcade", arcade: { debug: false } },
      scene: LobbyScene,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.NO_CENTER,
        autoRound: false,
      },
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;

    let resizeObserver = null;
    let lastResize = { w: 0, h: 0 };
    const resizeTarget = canvasRef.current;
    const handleResize = (width, height) => {
      const nextW = Math.max(1, Math.floor(width));
      const nextH = Math.max(1, Math.floor(height));
      if (nextW === lastResize.w && nextH === lastResize.h) return;
      lastResize = { w: nextW, h: nextH };
      gameRef.current?.scale?.resize?.(nextW, nextH);
      gameRef.current?.scale?.refresh?.();
    };
    if (resizeTarget && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const rect = entry?.contentRect;
          if (rect) handleResize(rect.width, rect.height);
        }
      });
      resizeObserver.observe(resizeTarget);
    }

    // On programmatic return-navigation (e.g. leaving a private room back to lobby)
    // the flex container may not have its final dimensions when Phaser reads them at
    // init time, producing a squished canvas. game.scale.refresh() re-measures the
    // parent and resizes the canvas. Both timers fire while the "Building lobby map..."
    // overlay is still visible, so the correction is invisible to the user.
    const scaleFixTimer1 = setTimeout(
      () => gameRef.current?.scale?.refresh(),
      100,
    );
    const scaleFixTimer2 = setTimeout(
      () => gameRef.current?.scale?.refresh(),
      500,
    );

    // Non-passive wheel listener: must be on the DOM element (not Phaser's input system)
    // so we can call e.preventDefault(), which cancels Mac trackpad momentum scrolling
    // and prevents the browser scroll system from competing with our zoom interpolation.
    const wheelTarget = canvasRef.current;
    const onWheelEvent = (e) => {
      e.preventDefault();
      sceneRef.current?.adjustZoomFromWheel?.(e.deltaY, e.deltaMode);
    };
    wheelTarget.addEventListener("wheel", onWheelEvent, { passive: false });

    game.events.once(Phaser.Core.Events.READY, () => {
      const scene = game.scene.getScene("LobbyScene");
      sceneRef.current = scene;

      const avatarId =
        user?.selectedCharacterId ||
        getDefaultCharacterIdForGender(myProfile.gender);

      // scene.scene.restart(data) triggers the full init→preload→create lifecycle with data
      scene.scene.restart({
        userId: user.id,
        onAvatarClick: (uid) => handleAvatarClickRef.current(uid),
        onProximityChat: (uid) => initiateDmRequestRef.current(uid),
        onZoneChange: handleZoneChange,
        onFeatureInteract: handleFeatureInteract,
        onDisabledZoneEnter: handleDisabledZoneEnter,
        onMobileActionChange: setMobileMapAction,
        // Gate moves: don't emit to socket until lobby:join ACK has returned
        onMove: (pos) => {
          if (!lobbyJoinedRef.current) return;
          const currentLobbyId = String(
            selfPositionRef.current?.lobbyId || routeLobbyId || "",
          ).trim();
          if (currentLobbyId) saveLobbyPosition(currentLobbyId, pos);
          sendMove(pos);
        },
      });

      scene.events.once("create", () => {
        setMapReady(true);
        const restoredPosition = readLobbyPosition(routeLobbyId);
        const { x: spawnX, y: spawnY } =
          restoredPosition || pickLobbySpawnPoint();
        scene.spawnMyAvatar(user.id, avatarId, spawnX, spawnY);
        // If join already resolved, apply the authoritative position and force one sync
        if (lobbyJoinedRef.current && selfPositionRef.current) {
          scene.correctMyAvatarPosition(
            selfPositionRef.current.x,
            selfPositionRef.current.y,
          );
          sendMove({
            x: Math.round(selfPositionRef.current.x),
            y: Math.round(selfPositionRef.current.y),
            direction: "down",
          });
        }
        usersRef.current.forEach((u) => {
          if (u.userId === user?.id) return;
          scene.spawnRemoteAvatar(
            u.userId,
            u.avatarId,
            u.x,
            u.y,
            u.displayName,
            u.vibeTag,
            u.direction || "down",
          );
        });
      });
    });

    return () => {
      clearTimeout(scaleFixTimer1);
      clearTimeout(scaleFixTimer2);
      wheelTarget.removeEventListener("wheel", onWheelEvent);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      game.destroy(true);
      gameRef.current = null;
      sceneRef.current = null;
      setLobbySceneStarted(false);
    };
  }, [
    profileLoading,
    myProfile,
    sendMove,
    user?.id,
    handleZoneChange,
    handleFeatureInteract,
    openDirectChatForUser,
  ]);

  // Join lobby socket once connected + profile ready
  useEffect(() => {
    if (!connected || !myProfile) return;
    lobbyJoinedRef.current = false;
    const occupied = [...usersRef.current.values()].map((u) => ({
      x: u.x,
      y: u.y,
    }));
    const { x: spawnX, y: spawnY } = pickLobbySpawnPoint(occupied);
    const myAvatarId =
      user?.selectedCharacterId ||
      getDefaultCharacterIdForGender(myProfile?.gender);
    const requestedLobbyId = String(routeLobbyId || "").trim() || undefined;
    joinLobby({
      avatarId: myAvatarId,
      x: spawnX,
      y: spawnY,
      lobbyId: requestedLobbyId,
    })
      .then((result) => {
        lobbyJoinedRef.current = true;
        setLobbyJoined(true);
        if (result?.self) selfPositionRef.current = result.self;
        if (result?.self?.lobbyId) {
          setActiveLobbyId(result.self.lobbyId);
          saveLobbyPosition(result.self.lobbyId, result.self);
        }
        if (Array.isArray(result?.users)) {
          applyLobbySnapshot(result.users);
        } else {
          setOnlineCount(getOnlineCountFromUsers());
        }
        // Update URL to reflect the assigned shard (replaces /lobby with /lobby/:lobbyId)
        if (result?.self?.lobbyId) {
          const joinedLobbyId = String(result.self.lobbyId);
          if (joinedLobbyId && joinedLobbyId !== routeLobbyId) {
            navigate(`/lobby/${joinedLobbyId}`, { replace: true });
            // If the user came via a direct invite link for a specific lobby that
            // no longer exists, the server assigns a fallback — surface a toast.
            if (requestedLobbyId && requestedLobbyId !== joinedLobbyId) {
              setLobbyExpiredToast(true);
              if (lobbyExpiredToastTimerRef.current)
                clearTimeout(lobbyExpiredToastTimerRef.current);
              lobbyExpiredToastTimerRef.current = setTimeout(() => {
                setLobbyExpiredToast(false);
                lobbyExpiredToastTimerRef.current = null;
              }, 4000);
            }
          }
        }
        // Correct spawn if scene is already up; otherwise create effect handles it
        const scene = sceneRef.current;
        if (scene && result?.self) {
          scene.correctMyAvatarPosition(result.self.x, result.self.y);
          saveLobbyPosition(
            result.self.lobbyId || requestedLobbyId,
            result.self,
          );
          sendMove({
            x: Math.round(result.self.x),
            y: Math.round(result.self.y),
            direction: "down",
          });
        }
      })
      .catch(() => {});

    return () => {
      if (
        !navigatingToPrivateRoomRef.current &&
        !String(window.location.pathname || "").startsWith("/lobby")
      ) {
        leaveLobby();
      }
      lobbyJoinedRef.current = false;
      setLobbyJoined(false);
      setActiveLobbyId(null);
    };
  }, [
    connected,
    myProfile,
    joinLobby,
    leaveLobby,
    sendMove,
    applyLobbySnapshot,
    getOnlineCountFromUsers,
    navigate,
  ]);

  // Keep lobby presence alive even while the user is idle or the browser is backgrounded.
  useEffect(() => {
    if (!connected || !myProfile) return;

    const heartbeatInterval = setInterval(() => {
      if (!lobbyJoinedRef.current) return;
      sendHeartbeat();
    }, 15000);

    return () => {
      clearInterval(heartbeatInterval);
    };
  }, [connected, myProfile, sendHeartbeat]);

  useEffect(() => {
    if (!lobbyJoined) return undefined;
    const intervalId = setInterval(() => setLeaderboardNowMs(Date.now()), 1000);
    return () => clearInterval(intervalId);
  }, [lobbyJoined]);

  // One-shot sync: fires once when BOTH the Phaser scene and the lobby socket join are
  // ready. Handles the race where the scene's `create` event fired before the join ACK
  // populated usersRef, or vice-versa, leaving remote avatars unspawned.
  useEffect(() => {
    if (!mapReady || !lobbyJoined) return;
    const scene = sceneRef.current;
    if (!scene) return;
    usersRef.current.forEach((u) => {
      if (u.userId === user?.id) return;
      scene.spawnRemoteAvatar(
        u.userId,
        u.avatarId,
        u.x,
        u.y,
        u.displayName,
        u.vibeTag,
        u.direction || 'down',
      );
    });
  }, [mapReady, lobbyJoined, user?.id]);

  // Periodic snapshot recovery — re-hydrates avatars that were missed while offline/joining
  useEffect(() => {
    if (!mapReady || !connected) return;
    snapshotIntervalRef.current = setInterval(async () => {
      const scene = sceneRef.current;
      if (!scene || !lobbyJoinedRef.current) return;
      // Skip if live move events are flowing; let the fresh stream win
      if (Date.now() - scene._lastRemoteMoveAt < 1500) return;
      try {
        const users = await getLobbyPositions();
        applyLobbySnapshot(users);
      } catch {
        // best effort
      }
    }, 2000);
    return () => {
      clearInterval(snapshotIntervalRef.current);
      snapshotIntervalRef.current = null;
    };
  }, [mapReady, connected, getLobbyPositions, applyLobbySnapshot]);

  const handleAvatarClick = useCallback(
    async (targetUserId) => {
      const overlayActive = Boolean(
        jukeboxOpen ||
        leaderboardOpen ||
        mobileChatOpen ||
        exitModalOpen ||
        cardProfile ||
        selectedFullProfile ||
        incomingInvite ||
        incomingDmRequest ||
        charSelectOpen ||
        pendingInvite ||
        inviteStatus,
      );
      if (overlayActive) return;

      // Show own profile card directly without a network request
      if (targetUserId === user?.id && myProfile) {
        setCardProfile({ ...myProfile, user_id: user.id });
        return;
      }
      setCardLoading(true);
      setInviteError("");
      try {
        const profile = await getProfile(targetUserId);
        const profileUserId = String(
          profile?.user_id || profile?.id || targetUserId || "",
        ).trim();
        const isSessionBlocked = profileUserId
          ? blockedInviteUserIds.has(profileUserId)
          : false;
        const invitesDisabled = Boolean(
          profile?.invites_disabled ??
          profile?.invitesDisabled ??
          isSessionBlocked,
        );
        // normalise to user_id so invite handler has a consistent field
        setCardProfile({
          ...profile,
          user_id: profile.user_id || targetUserId,
          invites_disabled: invitesDisabled,
          invitesDisabled,
        });
      } catch {
        // avatar no longer in lobby
      } finally {
        setCardLoading(false);
      }
    },
    [
      blockedInviteUserIds,
      cardProfile,
      charSelectOpen,
      exitModalOpen,
      getProfile,
      incomingDmRequest,
      incomingInvite,
      inviteStatus,
      jukeboxOpen,
      leaderboardOpen,
      mobileChatOpen,
      myProfile,
      pendingInvite,
      selectedFullProfile,
      user?.id,
    ],
  );

  const handleToggleFollow = useCallback(async () => {
    if (!cardProfile?.user_id) return;
    const prev = cardProfile;
    const wasFollowing = Boolean(prev.isFollowing);
    const nextCount = Math.max(
      0,
      (Number(prev.followersCount) || 0) + (wasFollowing ? -1 : 1),
    );
    setCardProfile({
      ...prev,
      followersCount: nextCount,
      isFollowing: !wasFollowing,
    });
    try {
      const result = await toggleFollowUser(cardProfile.user_id);
      setCardProfile((current) =>
        current
          ? {
              ...current,
              followersCount: result.followersCount,
              isFollowing: result.isFollowing,
            }
          : current,
      );
    } catch {
      setCardProfile(prev);
    }
  }, [cardProfile]);

  const getProfileLikeCount = useCallback((profile) => {
    if (Number.isFinite(Number(profile?.likesCount)))
      return Number(profile.likesCount);
    if (Number.isFinite(Number(profile?.likes_count)))
      return Number(profile.likes_count);
    return 0;
  }, []);

  const applyLikeState = useCallback(
    (next) => {
      setCardProfile((current) =>
        current
          ? {
              ...current,
              likesCount: getProfileLikeCount(next),
              likes_count: getProfileLikeCount(next),
              isLiked: Boolean(next.isLiked ?? next.is_liked),
              is_liked: Boolean(next.isLiked ?? next.is_liked),
            }
          : current,
      );
    },
    [getProfileLikeCount],
  );

  const handleToggleLike = useCallback(async () => {
    if (!cardProfile?.user_id) return;
    const prev = cardProfile;
    const wasLiked = Boolean(prev.isLiked ?? prev.is_liked);
    const nextCount = Math.max(
      0,
      getProfileLikeCount(prev) + (wasLiked ? -1 : 1),
    );
    applyLikeState({ likesCount: nextCount, isLiked: !wasLiked });
    try {
      const result = await toggleLikeUser(cardProfile.user_id);
      applyLikeState(result);
    } catch {
      applyLikeState({
        likesCount: getProfileLikeCount(prev),
        isLiked: wasLiked,
      });
    }
  }, [cardProfile, applyLikeState, getProfileLikeCount]);

  const handleEnsureLike = useCallback(async () => {
    if (!cardProfile?.user_id) return;
    if (cardProfile.isLiked ?? cardProfile.is_liked) return;
    const prev = cardProfile;
    const nextCount = Math.max(0, getProfileLikeCount(prev) + 1);
    applyLikeState({ likesCount: nextCount, isLiked: true });
    try {
      const result = await toggleLikeUser(cardProfile.user_id, {
        forceLike: true,
      });
      applyLikeState(result);
    } catch {
      applyLikeState({ likesCount: getProfileLikeCount(prev), isLiked: false });
    }
  }, [cardProfile, applyLikeState, getProfileLikeCount]);

  const handleViewFullProfile = useCallback((profile) => {
    if (!profile) return;
    setSelectedFullProfileId(profile.user_id || profile.id || null);
    setSelectedFullProfile(profile);
  }, []);

  const handleCloseFullProfile = useCallback(() => {
    setSelectedFullProfileId(null);
    setSelectedFullProfile(null);
  }, []);

  // Stable refs so Phaser scene always calls the latest callback without re-init
  const handleAvatarClickRef = useRef(handleAvatarClick);
  useEffect(() => {
    handleAvatarClickRef.current = handleAvatarClick;
  }, [handleAvatarClick]);

  const initiateDmRequestRef = useRef(initiateDmRequest);
  useEffect(() => {
    initiateDmRequestRef.current = initiateDmRequest;
  }, [initiateDmRequest]);

  const handleSendInvite = useCallback(async () => {
    if (!cardProfile) return;
    const targetUserId = String(
      cardProfile.user_id || cardProfile.userId || cardProfile.id || "",
    ).trim();
    const inviteDisabled = Boolean(
      cardProfile.invites_disabled ||
      cardProfile.invitesDisabled ||
      (targetUserId ? blockedInviteUserIds.has(targetUserId) : false),
    );
    if (inviteDisabled) {
      setInviteError("This user is not accepting invites");
      return;
    }
    setInviteLoading(true);
    setInviteError("");
    try {
      const res = await sendInvite(cardProfile.user_id);
      if (res?.roomId) {
        setPendingInvite({
          roomId: res.roomId,
          displayName: cardProfile.display_name || "them",
        });
        setCardProfile(null);
      }
    } catch (err) {
      const code = err.response?.code;
      if (code === 'USER_BLOCKED') {
        setInviteError("You have blocked this user. Unblock them to send an invite.");
      } else if (code === 'BLOCKED_BY_USER') {
        setInviteError("This user has blocked you.");
      } else {
        setInviteError(err.message || "Could not send invite");
      }
    } finally {
      setInviteLoading(false);
    }
  }, [blockedInviteUserIds, cardProfile, sendInvite]);

  // Generic unblock — removes the user from every block-related set and the
  // managed blocked list. Called from both the profile card and the blocked
  // users panel (which is the only way to unblock users who are hidden from the
  // lobby snapshot and therefore can't be reached via their profile card).
  const handleUnblockUser = useCallback(async (targetId) => {
    const tid = String(targetId || "").trim();
    if (!tid) return;
    await unblockUser(tid);
    const remove = (prev) => { const n = new Set(prev); n.delete(tid); return n; };
    setMyBlockedIds(remove);
    setBlockedInviteUserIds(remove);
    setBlockedInviteSenderIds(remove);
    setBlockedDmSenderIds(remove);
    setBlockedUsersList((prev) => prev.filter((b) => String(b.blocked_id) !== tid));
  }, []);

  const handleBlockProfileUser = useCallback(async () => {
    if (!cardProfile) return;
    const targetId = String(cardProfile.user_id || cardProfile.userId || cardProfile.id || "").trim();
    if (!targetId) return;
    await blockUser(targetId);
    setMyBlockedIds((prev) => new Set([...prev, targetId]));
    setBlockedInviteUserIds((prev) => new Set([...prev, targetId]));
    setBlockedUsersList((prev) => {
      if (prev.some((b) => String(b.blocked_id) === targetId)) return prev;
      return [
        {
          blocked_id: targetId,
          display_name: cardProfile.display_name || cardProfile.displayName || "Unknown",
          avatar_url: cardProfile.avatar_url || cardProfile.avatarUrl || null,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ];
    });
    setCardProfile(null);
  }, [cardProfile]);

  const handleUnblockProfileUser = useCallback(async () => {
    if (!cardProfile) return;
    const targetId = String(cardProfile.user_id || cardProfile.userId || cardProfile.id || "").trim();
    await handleUnblockUser(targetId);
    // The server embeds invites_disabled:true into cardProfile at fetch time.
    // handleSendInvite and the inviteDisabled prop both read that field, so
    // without this patch the button stays greyed-out until the card is reopened.
    setCardProfile((prev) =>
      prev ? { ...prev, invites_disabled: false, invitesDisabled: false } : prev,
    );
  }, [cardProfile, handleUnblockUser]);

  const handleAcceptInvite = useCallback(async () => {
    if (!incomingInvite) return;
    try {
      const res = await respondToInvite(incomingInvite.roomId, true);
      setIncomingInvite(null);
      if (res?.spawnData && typeof res.spawnData === "object") {
        try {
          if (res.spawnData.position) {
            sessionStorage.setItem(
              "lobbyInviteSpawn",
              JSON.stringify({ position: res.spawnData.position }),
            );
          }
          if (res.spawnData.character) {
            sessionStorage.setItem(
              "lobbyInviteCharacter",
              JSON.stringify(res.spawnData.character),
            );
          }
        } catch {}
      }
      if (res?.roomUrl || res?.roomId) {
        navigatingToPrivateRoomRef.current = true;
      }
      if (res?.roomUrl) {
        if (String(res.roomUrl).startsWith("/home")) {
          navigate(res.roomUrl, {
            state: { autoJoin: true, lobbyInviteRoom: true },
          });
        } else {
          navigate(res.roomUrl);
        }
      } else if (res?.roomId) {
        navigate(
          `/home?autoJoin=1&inviteSession=1&privateRoomId=${encodeURIComponent(String(res.roomId))}`,
          {
            state: { autoJoin: true, lobbyInviteRoom: true },
          },
        );
      }
    } catch (err) {
      setIncomingInvite(null);
      const code = err.response?.code;
      if (code === 'USER_BLOCKED') {
        setInviteError("You have blocked this user. Unblock them to join their room.");
      } else if (code === 'BLOCKED_BY_USER') {
        setInviteError("This user has blocked you.");
      } else {
        setInviteError(err?.message || "Could not accept invite");
      }
    }
  }, [incomingInvite, respondToInvite, navigate]);

  const handleDeclineInvite = useCallback(async () => {
    if (!incomingInvite) return;
    await respondToInvite(incomingInvite.roomId, false).catch(() => {});
    setIncomingInvite(null);
  }, [incomingInvite, respondToInvite]);

  const handleBlockInvite = useCallback(async () => {
    if (!incomingInvite) return;
    const senderId = String(incomingInvite.fromUserId || "").trim();
    if (senderId) {
      const add = (prev) => new Set([...prev, senderId]);
      setMyBlockedIds(add);
      setBlockedInviteUserIds(add);
      setBlockedInviteSenderIds(add);
      setBlockedUsersList((prev) => {
        if (prev.some((b) => String(b.blocked_id) === senderId)) return prev;
        return [
          { blocked_id: senderId, display_name: incomingInvite.fromDisplayName || "Unknown", avatar_url: null, created_at: new Date().toISOString() },
          ...prev,
        ];
      });
    }
    setIncomingInvite(null);
    await blockInviteSender(incomingInvite.roomId, senderId).catch(() => {});
  }, [blockInviteSender, incomingInvite]);

  // Returns a direct lobby URL so friends join the same public lobby shard.
  // No server call — this is purely a shareable join link, not a private room invite.
  const getLobbyInviteUrl = useCallback(() => {
    const lobbyId = activeLobbyId;
    return lobbyId
      ? `${window.location.origin}/lobby/${lobbyId}`
      : `${window.location.origin}/lobby`;
  }, [activeLobbyId]);

  const handleAcceptDmRequest = useCallback(async () => {
    if (!incomingDmRequest) return;
    try {
      const res = await respondToDmRequest({
        requesterId: incomingDmRequest.requesterId,
        accept: true,
      });
      setIncomingDmRequest(null);
      if (res?.peerUserId) {
        const peerId = res.peerUserId;
        setApprovedDmPeers((prev) => {
          const n = new Set(prev);
          n.add(peerId);
          return n;
        });
        setDirectChatPeer({
          userId: peerId,
          displayName:
            incomingDmRequest.fromDisplayName || getLobbyUserLabel(peerId),
        });
      }
    } catch {
      setIncomingDmRequest(null);
    }
  }, [incomingDmRequest, respondToDmRequest, getLobbyUserLabel]);

  const handleDeclineDmRequest = useCallback(async () => {
    if (!incomingDmRequest) return;
    await respondToDmRequest({
      requesterId: incomingDmRequest.requesterId,
      accept: false,
    }).catch(() => {});
    setIncomingDmRequest(null);
  }, [incomingDmRequest, respondToDmRequest]);

  const handleBlockDmRequester = useCallback(async () => {
    if (!incomingDmRequest) return;
    const senderId = String(incomingDmRequest.requesterId || "").trim();
    if (senderId) {
      const add = (prev) => new Set([...prev, senderId]);
      setMyBlockedIds(add);
      setBlockedInviteUserIds(add);
      setBlockedInviteSenderIds(add);
      setBlockedDmSenderIds(add);
      setBlockedUsersList((prev) => {
        if (prev.some((b) => String(b.blocked_id) === senderId)) return prev;
        return [
          { blocked_id: senderId, display_name: incomingDmRequest.fromDisplayName || "Unknown", avatar_url: null, created_at: new Date().toISOString() },
          ...prev,
        ];
      });
    }
    setIncomingDmRequest(null);
    await blockDmRequester(senderId).catch(() => {});
  }, [blockDmRequester, incomingDmRequest]);

  const ensureLobbyInviteUrl = useCallback(async () => {
    if (linkInvite?.inviteCode) {
      return `${window.location.origin}/lobby/invite/${linkInvite.inviteCode}`;
    }

    setLinkInviteLoading(true);
    try {
      const data = await createLobbyInvite();
      const nextInvite = {
        inviteCode: data.inviteCode,
        expiresIn: data.expiresIn,
      };
      setLinkInvite(nextInvite);
      return `${window.location.origin}/lobby/invite/${nextInvite.inviteCode}`;
    } finally {
      setLinkInviteLoading(false);
    }
  }, [linkInvite?.inviteCode]);

  const markInviteCopied = useCallback(() => {
    setCodeCopied(true);
    if (copyNoticeTimeoutRef.current) {
      clearTimeout(copyNoticeTimeoutRef.current);
    }
    copyNoticeTimeoutRef.current = setTimeout(() => {
      setCodeCopied(false);
      copyNoticeTimeoutRef.current = null;
    }, 2000);
  }, []);

  const handleCopyLobbyInvite = useCallback(async () => {
    try {
      const inviteUrl = getLobbyInviteUrl();
      await navigator.clipboard.writeText(inviteUrl);
      markInviteCopied();
    } catch {}
  }, [getLobbyInviteUrl, markInviteCopied]);

  const handleShareLobbyInvite = useCallback(async () => {
    try {
      const inviteUrl = getLobbyInviteUrl();
      if (navigator.share) {
        await navigator.share({
          title: "Join my TogetherUs lobby",
          text: "Join me in TogetherUs lobby using this invite link.",
          url: inviteUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(inviteUrl);
      markInviteCopied();
    } catch {}
  }, [getLobbyInviteUrl, markInviteCopied]);

  // ── Lobby directory ───────────────────────────────────────────────────────

  const handleSwitchLobby = useCallback(
    async (targetLobbyId) => {
      if (!targetLobbyId || targetLobbyId === activeLobbyId) return;

      leaveLobby();
      lobbyJoinedRef.current = false;
      setLobbyJoined(false);
      setActiveLobbyId(null);
      usersRef.current = new Map();
      setOnlineCount(0);
      syncLobbyRoster(new Map());
      sceneRef.current?.removeRemoteAvatarsNotIn?.(new Set());

      const myAvatarId =
        user?.selectedCharacterId ||
        getDefaultCharacterIdForGender(myProfile?.gender);
      const occupied = [];
      const { x: spawnX, y: spawnY } = pickLobbySpawnPoint(occupied);

      try {
        const result = await joinLobby({
          avatarId: myAvatarId,
          x: spawnX,
          y: spawnY,
          lobbyId: targetLobbyId,
        });
        lobbyJoinedRef.current = true;
        setLobbyJoined(true);
        if (result?.self) selfPositionRef.current = result.self;
        const assignedId = result?.self?.lobbyId || targetLobbyId;
        setActiveLobbyId(assignedId);
        if (result?.self) saveLobbyPosition(assignedId, result.self);
        if (Array.isArray(result?.users)) applyLobbySnapshot(result.users);
        navigate(`/lobby/${assignedId}`, { replace: true });
        const scene = sceneRef.current;
        if (scene && result?.self) {
          scene.correctMyAvatarPosition(result.self.x, result.self.y);
          sendMove({
            x: Math.round(result.self.x),
            y: Math.round(result.self.y),
            direction: "down",
          });
        }
      } catch {
        navigate("/lobby", { replace: true });
      }
    },
    [
      activeLobbyId,
      leaveLobby,
      joinLobby,
      user,
      myProfile,
      applyLobbySnapshot,
      syncLobbyRoster,
      navigate,
      sendMove,
    ],
  );

  if (profileLoading) {
    return (
      <div className="w-screen h-screen bg-[rgb(92,185,255)] flex items-center justify-center">
        <div className="text-white/50 text-sm font-mono">Loading lobby...</div>
      </div>
    );
  }

  const displayName = (
    myProfile?.display_name ||
    "Explorer"
  ).split(" ")[0];

  const profileAvatarSrc =
    getProfileAvatarSrc(myProfile) || getProfileAvatarSrc(user);
  const mobileMiniTitle =
    activeMusicState?.trackMeta?.title ||
    activeMusicState?.trackMeta?.videoId ||
    activeMusicState?.trackUri ||
    "Unknown track";
  const mobileMiniArtist =
    activeMusicState?.trackMeta?.channel ||
    activeMusicState?.trackMeta?.artist ||
    "TogetherUs Radio";
  const mobileMiniThumbnail = activeMusicState?.trackMeta?.thumbnail;
  const mobileMiniIsPlaying = Boolean(activeMusicState?.isPlaying);

  // Always mount the audio engine once the socket is ready so every lobby
  // member receives music:load / music:play events from the moment they join,
  // regardless of whether they have entered the music zone.
  const musicPlayerMounted = Boolean(socket);
  const leaderboardRows = (() => {
    const seen = new Set();
    return lobbyRoster
      .filter((entry) => {
        const id = entry?.userId || entry?.user_id || entry?.id;
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((entry) => {
        const overallTimeSeconds = getLiveOverallTimeSeconds(
          entry,
          leaderboardNowMs,
        );
        const likes = getLikeCount(entry);
        const avatarSrc =
          getProfileAvatarSrc(entry) ||
          getProfileAvatarSrc(entry.profile) ||
          getProfileAvatarSrc(entry.public_profile);

        return {
          id: entry.userId || entry.user_id || entry.id,
          name:
            entry.displayName ||
            entry.display_name ||
            (entry.userId === user?.id ? displayName : "Wanderer"),
          vibe: entry.vibeTag || entry.vibe_tag || "",
          likes,
          overallTimeSeconds,
          score: Math.floor(overallTimeSeconds / 180) + likes * 10,
          isSelf: (entry.userId || entry.user_id || entry.id) === user?.id,
          avatarSrc,
          // Keep the original entry for fallbacks during render
          raw: entry,
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.overallTimeSeconds - a.overallTimeSeconds ||
          b.likes - a.likes ||
          a.name.localeCompare(b.name),
      );
  })();

  const navButtonClass =
    "lobby-nav-control h-5 px-0.5 sm:h-8 sm:px-2.5 border-2 border-ink bg-cloud text-ink shadow-neo-sm font-pixel text-[8px] sm:text-[11px] lg:text-[8px] xl:text-[8px] uppercase inline-flex items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap leading-none transition-all hover:-translate-y-[1px] active:translate-y-[1px] disabled:opacity-60 disabled:pointer-events-none";
  const navInviteButtonClass =
    "lobby-nav-control h-5 px-0.5 sm:h-8 sm:px-2.5 border-2 border-ink bg-action text-cloud shadow-neo-sm font-pixel text-[8px] sm:text-[11px] lg:text-[8px] xl:text-[8px] uppercase inline-flex items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap leading-none transition-all hover:-translate-y-[1px] active:translate-y-[1px] disabled:opacity-60 disabled:pointer-events-none";
  const navAudioButtonClass =
    "lobby-nav-control h-5 px-0.5 sm:h-8 sm:px-2.5 border-2 border-ink bg-sunny text-ink shadow-neo-sm font-pixel text-[8px] sm:text-[11px] lg:text-[8px] xl:text-[8px] uppercase inline-flex items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap leading-none transition-all hover:-translate-y-[1px] active:translate-y-[1px] disabled:opacity-60 disabled:pointer-events-none";
  const navLeaveButtonClass =
    "lobby-nav-control h-5 px-0.5 sm:h-8 sm:px-2.5 border-2 border-ink bg-alert text-cloud shadow-neo-sm font-pixel text-[8px] sm:text-[11px] lg:text-[8px] xl:text-[8px] uppercase inline-flex items-center justify-center gap-0.5 sm:gap-1 whitespace-nowrap leading-none transition-all hover:-translate-y-[1px] active:translate-y-[1px] disabled:opacity-60 disabled:pointer-events-none";

  const mobileActions = mapActions.flatMap((action) => {
    if (!action) return [];
    if (action.type !== "proximity") return [action];
    const next = [action];
    if (action.userId) {
      next.push({
        type: "view-profile",
        userId: action.userId,
        label: "VIEW PROFILE",
      });
    }
    return next;
  });

  return (
    <div className="w-screen h-screen bg-[rgb(92,185,255)] overflow-hidden flex flex-col relative">
      {/* Pixel-art top bar */}
      <div className="lobby-topbar flex-shrink-0 h-[72px] xl:h-12 bg-cloud border-b-4 border-ink flex items-center justify-between px-0.5 sm:px-3 md:px-4 box-border relative z-50 gap-0.5 sm:gap-2 overflow-visible">
        {/* Left: Lobby + Online */}
        <div className="lobby-topbar-left flex h-full items-center gap-0.5 flex-shrink-0 min-w-0 sm:gap-2">
          <span className="lobby-topbar-dot h-1.5 w-1.5 flex-shrink-0 border border-ink bg-grass sm:h-2 sm:w-2 sm:border-2" />
          <span className="lobby-topbar-title font-pixel text-[8px] sm:text-[11px] md:text-[12px] text-ink whitespace-nowrap">
            Lobby
          </span>
          <div ref={membersRef} className="relative">
            <button
              type="button"
              onClick={() => setMembersOpen((v) => !v)}
              aria-label="Show lobby members"
              title="Show lobby members"
              className={`flex h-6 items-center gap-0.5 border-2 border-ink bg-cloud px-0.5 shadow-neo-sm transition-all hover:-translate-y-px active:translate-y-px sm:h-auto sm:gap-1 sm:px-2 sm:py-1 ${membersOpen ? "bg-sunny" : ""}`}
            >
              <div
                className={`h-1.5 w-1.5 rounded-full flex-shrink-0 sm:h-2 sm:w-2 ${
                  connected ? "bg-green-500" : "bg-red-500"
                }`}
              />
              <Users size={14} className="text-ink/70 sm:h-[15px] sm:w-[15px]" />
              <span className="font-pixel text-[9px] text-ink leading-none sm:text-[11px] md:text-[12px]">
                {onlineCount}
              </span>
            </button>

            {membersOpen && (
              <div className="absolute left-0 top-full mt-1 z-[200] border-4 border-ink bg-cloud shadow-neo min-w-[200px] max-w-[280px]">
                <div className="px-3 py-2 border-b-4 border-ink bg-sunny flex items-center gap-2">
                  <Users size={11} className="text-ink flex-shrink-0" />
                  <span className="font-pixel text-[9px] uppercase text-ink">
                    In Lobby ({onlineCount})
                  </span>
                </div>

                {/* Member list */}
                <div className="max-h-[240px] overflow-y-auto">
                  {lobbyRoster.length === 0 ? (
                    <div className="px-3 py-3 font-sans text-[11px] text-ink/50 text-center">
                      No users found
                    </div>
                  ) : (
                    lobbyRoster.map((entry) => {
                      const uid = entry?.userId || entry?.user_id || entry?.id;
                      const name =
                        entry?.displayName ||
                        entry?.display_name ||
                        uid ||
                        "Wanderer";
                      const isSelf = uid === user?.id;
                      const gender = String(
                        entry?.gender ||
                          entry?.profileGender ||
                          entry?.avatarId ||
                          "",
                      ).toLowerCase();
                      const isFemale =
                        gender.includes("female") || gender.includes("girl");
                      const avatarSrc = isSelf
                        ? profileAvatarSrc
                        : getProfileAvatarSrc(entry) ||
                          getProfileAvatarSrc(entry?.profile) ||
                          getProfileAvatarSrc(entry?.public_profile);
                      const GenderIcon = isFemale ? FaVenus : FaMars;
                      return (
                        <div
                          key={uid}
                          className={`flex items-center gap-2 px-3 py-2 border-b-2 border-ink/10 ${isSelf ? "bg-[#FFE28A]" : "hover:bg-sky/10"}`}
                        >
                          <PhotoAvatar
                            src={avatarSrc}
                            name={name}
                            className="w-6 h-6 object-cover border-2 border-ink bg-cloud flex-shrink-0 text-[8px]"
                          />
                          <span className="font-pixel text-[8px] text-ink truncate flex-1">
                            {name}
                            {isSelf ? " (You)" : ""}
                          </span>
                          <GenderIcon
                            className={`w-3.5 h-3.5 flex-shrink-0 ${isFemale ? "text-pink-500" : "text-blue-500"}`}
                            title={isFemale ? "Female" : "Male"}
                            aria-label={isFemale ? "Female" : "Male"}
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center: Invite actions */}
        <div className="lobby-topbar-center flex h-full flex-shrink-0 min-w-0 items-center justify-center md:flex-1">
          <div className="lobby-topbar-actions flex items-center gap-0.5 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setLobbyDirectoryOpen(true)}
              className={navButtonClass}
              title="Browse all lobbies"
            >
              <Globe size={12} className="sm:w-[16px] sm:h-[16px]" />
              <span className="hidden sm:inline">Lobbies</span>
            </button>
            {!pairsLoading && totalPairs !== null && (
              <div
                className={`${navButtonClass} lobby-pairs-badge cursor-default pointer-events-none flex items-center gap-1`}
                aria-hidden>
                <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-green-500 inline-block flex-shrink-0" />
                <span className="lobby-pairs-count h-4 min-w-[16px] px-0.5 border border-ink bg-cloud text-[7px] sm:h-5 sm:min-w-[22px] sm:text-[8px] inline-flex items-center justify-center leading-none font-bold text-blue-600">
                  {totalPairs.toLocaleString()}
                </span>
                <span className="lobby-pairs-full">
                  {totalPairs === 1 ? "pair matched" : "pairs matched"}
                </span>
                <span className="lobby-pairs-short">
                  <span>{totalPairs === 1 ? "pair" : "pairs"}</span>
                  <span>matched</span>
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={handleCopyLobbyInvite}
              className={navButtonClass}
              title="Copy lobby invite link"
            >
              <Copy size={12} className="sm:h-[16px] sm:w-[16px]" />
              <span className="hidden sm:inline">
                {codeCopied ? "Copied" : "Copy"}
              </span>
            </button>
            <button
              type="button"
              onClick={handleShareLobbyInvite}
              className={navInviteButtonClass}
              title="Share lobby invite link"
            >
              <Share2 size={12} className="sm:h-[16px] sm:w-[16px]" />
              <span className="hidden sm:inline">Invite</span>
            </button>
          </div>
        </div>

        {/* Right: Controls */}
        <div className="lobby-topbar-right flex h-full flex-shrink-0 items-center gap-0.5 sm:gap-1.5 relative overflow-visible">
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className={`${navButtonClass} !hidden sm:!inline-flex`}
            title="How to use the lobby"
          >
            <Info size={12} className="sm:h-[16px] sm:w-[16px]" />
            <span className="hidden sm:inline">INFO</span>
          </button>

          <button
            type="button"
            onClick={() => interceptExit("leave")}
            className={`${navLeaveButtonClass} !hidden sm:!inline-flex`}
            title="Leave lobby"
          >
            <LogOut size={12} className="sm:h-[16px] sm:w-[16px]" />
            <span className="hidden sm:inline">Leave</span>
          </button>

          <div
            className="relative flex h-full items-center"
            ref={profileMenuRef}
          >
            <button
              type="button"
              className={navButtonClass}
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              title={`${displayName} profile menu`}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                gap: 0,
                boxShadow: "none",
              }}
              onMouseEnter={(e) => {
                const img = e.currentTarget.querySelector("img, div");
                if (img) img.style.boxShadow = "0 0 6px rgba(255,215,0,0.6)";
              }}
              onMouseLeave={(e) => {
                const img = e.currentTarget.querySelector("img, div");
                if (img) img.style.boxShadow = "none";
              }}
            >
              <PhotoAvatar
                src={profileAvatarSrc}
                name={displayName}
                className="h-11 w-11 shrink-0 sm:h-10 sm:w-10 text-[10px]"
                style={{ border: "2px solid #FFD700", cursor: "pointer" }}
              />
            </button>

            {profileMenuOpen && (
              <div className="absolute right-0 top-[calc(100%+8px)] w-40 border-4 border-ink bg-cloud shadow-neo p-1.5 z-[90]">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    if (!myProfile) return;
                    setCardProfile({
                      ...myProfile,
                      user_id: user?.id || myProfile?.id,
                    });
                    setInviteError("");
                  }}
                  className="w-full text-left font-pixel text-[8px] uppercase px-2 py-2 border-2 border-ink bg-white text-ink hover:bg-[#FFE28A] transition-colors"
                >
                  My Card
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    navigate("/profile");
                  }}
                  className="w-full text-left font-pixel text-[8px] uppercase px-2 py-2 border-2 border-ink bg-white text-ink hover:bg-[#FFE28A] transition-colors mt-1.5"
                >
                  Edit Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setCharSelectOpen(true);
                  }}
                  className="w-full text-left font-pixel text-[8px] uppercase px-2 py-2 border-2 border-ink bg-white text-ink hover:bg-[#FFE28A] transition-colors mt-1.5"
                >
                  Change Character
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setBlockedListOpen(true);
                  }}
                  className="w-full text-left font-pixel text-[8px] uppercase px-2 py-2 border-2 border-ink bg-white text-ink hover:bg-[#FFE28A] transition-colors mt-1.5"
                >
                  Blocked Users
                  {blockedUsersList.length > 0 && (
                    <span className="ml-1 text-ink/40">({blockedUsersList.length})</span>
                  )}
                </button>
                {/* Mobile-only: Info + Leave */}
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setInfoOpen(true);
                  }}
                  className="sm:hidden w-full text-left font-pixel text-[8px] uppercase px-2 py-2 border-2 border-ink bg-white text-ink hover:bg-[#FFE28A] transition-colors mt-1.5 flex items-center gap-2"
                >
                  <Info size={11} />
                  Info
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    interceptExit("leave");
                  }}
                  className="sm:hidden w-full text-left font-pixel text-[8px] uppercase px-2 py-2 border-2 border-ink bg-alert text-cloud hover:bg-red-600 transition-colors mt-1.5 flex items-center gap-2"
                >
                  <LogOut size={11} />
                  Leave
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Main area: left music panel | center canvas | right chat */}
      <div
        className={`flex-1 min-h-0 flex ${charSelectOpen ? "pb-0" : "pb-[76px]"}`}
      >
        {/* Left sidebar: Music mini player */}
        <aside className="hidden xl:flex w-[220px] shrink-0 border-r-4 border-ink bg-[rgb(78,164,235)] px-3 py-3 flex-col gap-3 overflow-hidden">
          <div className="pointer-events-auto flex flex-col gap-3">
            <AnimatePresence>
              {activeMusicState?.trackUri ? (
                <LobbyMiniPlayer
                  key="mini-player"
                  roomState={activeMusicState}
                  queue={queue}
                  isMuted={musicIsMuted}
                  onMuteToggle={handleMuteToggle}
                  onOpenFull={() => setJukeboxOpen(true)}
                  audioNeedsUnlock={!audioUnlocked}
                />
              ) : (
                <motion.div
                  key="mini-player-idle"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="border-4 border-ink bg-cloud shadow-neo-lg overflow-hidden select-none"
                >
                  {/* Header */}
                  <div className="flex items-center gap-2 px-3 py-1.5 border-b-4 border-ink bg-cloud">
                    <div className="w-5 h-5 border-2 border-ink/20 bg-ink/5 flex items-center justify-center flex-shrink-0">
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        fill="none"
                        className="text-ink/30"
                      >
                        <path
                          d="M3 2h5v5.5a1.5 1.5 0 1 1-1-1.4V3.5H3V2z"
                          fill="currentColor"
                        />
                      </svg>
                    </div>
                    <span className="font-pixel text-[8px] text-ink/30 uppercase tracking-wider flex-1">
                      ♪ Jukebox
                    </span>
                  </div>

                  {/* Body */}
                  <div className="px-4 py-4 flex flex-col items-center gap-3 bg-[#FFFDF7]">
                    <span className="font-sans text-[11px] text-ink/50 text-center leading-relaxed">
                      No music playing.
                      <br />
                      <span className="text-ink/40">
                        Visit the music zone to queue a track.
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setJukeboxOpen(true)}
                      className="w-full font-pixel text-[8px] uppercase py-2 bg-sunny border-4 border-ink shadow-neo-sm text-ink hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 active:shadow-none transition-all"
                    >
                      Open Jukebox
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </aside>

        {/* Game canvas — center, takes remaining horizontal space */}
        <div
          id="lobby-phaser-container"
          ref={canvasRef}
          className="flex-1 min-w-0 min-h-0 h-full relative touch-none overflow-hidden"
        >
          <div className="lobby-responsive-water-band lobby-responsive-water-band--top" />
          <div className="lobby-responsive-water-band lobby-responsive-water-band--bottom" />
          {activeMusicState?.trackUri && !jukeboxOpen && (
            <div className="xl:hidden pointer-events-none absolute inset-x-2 top-2 z-30 flex justify-center">
              <div
                className="pointer-events-auto flex h-11 w-[min(340px,calc(100vw-16px))] items-center gap-2 overflow-hidden border-4 border-ink bg-cloud px-2 shadow-neo"
                onClick={() => setJukeboxOpen(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setJukeboxOpen(true);
                  }
                }}
                title="Open Jukebox"
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center border-2 border-ink ${mobileMiniIsPlaying ? "bg-sunny" : "bg-cloud"}`}
                >
                  {mobileMiniThumbnail ? (
                    <img
                      src={mobileMiniThumbnail}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Music2 size={13} className="text-ink/60" />
                  )}
                </div>
                <div className="min-w-0 flex-1 pr-1">
                  <div className="truncate font-pixel text-[6px] uppercase leading-[1.25] text-ink min-[380px]:text-[7px]">
                    {mobileMiniTitle}
                  </div>
                  <div className="truncate font-sans text-[8px] leading-[1.15] text-ink/55 min-[380px]:text-[9px]">
                    {mobileMiniIsPlaying ? "Now playing" : "Paused"} -{" "}
                    {mobileMiniArtist}
                  </div>
                </div>
                {!audioUnlocked && (
                  <span className="shrink-0 border-2 border-ink bg-sunny px-1 py-0.5 font-pixel text-[5px] uppercase text-ink">
                    Tap
                  </span>
                )}
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleMuteToggle();
                  }}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center border-2 border-ink ${
                    musicIsMuted
                      ? "bg-alert/10 text-alert"
                      : "bg-cloud text-ink/65"
                  }`}
                  title={musicIsMuted ? "Unmute" : "Mute"}
                >
                  {musicIsMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
                </button>
              </div>
            </div>
          )}

          {/* ── WIP popup — centered inside the canvas room ── */}
          <AnimatePresence>
            {disabledZonePopup && (
              <motion.div
                key="disabled-zone-popup"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="absolute inset-0 z-50 flex items-center justify-center"
                style={{
                  background: "rgba(8,8,8,0.58)",
                  backdropFilter: "blur(3px)",
                  WebkitBackdropFilter: "blur(3px)",
                }}
              >
                <motion.div
                  initial={{ scale: 0.68, y: 32, rotate: -3 }}
                  animate={{ scale: 1, y: 0, rotate: 0 }}
                  exit={{ scale: 0.8, y: 20, opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.34, 1.56, 0.64, 1] }}
                  className="w-[min(360px,92vw)] overflow-hidden"
                  style={{ boxShadow: "8px 8px 0px #000, 0 0 0 4px #000" }}
                >
                  {/* Caution stripe — top */}
                  <div className="wip-caution-stripe h-10" />

                  {/* Main body */}
                  <div className="bg-[#FFD12B] border-x-4 border-ink flex flex-col items-center text-center">
                    {/* Icon row */}
                    <div className="pt-5 pb-3 flex items-center justify-center gap-5">
                      <motion.span
                        animate={{ rotate: [-5, 5, -5], y: [0, -2, 0] }}
                        transition={{
                          repeat: Infinity,
                          duration: 1.2,
                          ease: "easeInOut",
                        }}
                        className="text-[30px] sm:text-[36px] leading-none select-none"
                      >
                        🚧
                      </motion.span>
                      <motion.span
                        animate={{ rotate: [5, -5, 5], y: [0, -2, 0] }}
                        transition={{
                          repeat: Infinity,
                          duration: 1.2,
                          ease: "easeInOut",
                          delay: 0.15,
                        }}
                        className="text-[30px] sm:text-[36px] leading-none select-none"
                      >
                        🚧
                      </motion.span>
                    </div>

                    {/* Title badge */}
                    <div className="w-full border-y-4 border-ink bg-ink px-4 py-3">
                      <span className="font-pixel text-[11px] sm:text-[14px] uppercase tracking-[0.15em] leading-tight text-[#FFD12B]">
                        Work In Progress
                      </span>
                    </div>

                    {/* Body content */}
                    <div className="px-5 pt-4 pb-5 flex flex-col items-center gap-4 w-full">
                      {/* Subtitle */}
                      <p className="font-pixel text-[7px] sm:text-[8px] text-ink/75 leading-loose">
                        This room is currently under construction.
                        <br />
                        Come back soon!
                      </p>

                      {/* Countdown bar */}
                      <div className="w-full flex flex-col items-center gap-1.5">
                        <span className="font-pixel text-[6px] sm:text-[7px] text-ink/50 uppercase tracking-widest">
                          Auto-dismiss in 3s
                        </span>
                        <div className="w-full h-2 border-2 border-ink bg-ink/10 overflow-hidden">
                          <div
                            key={String(disabledZonePopup)}
                            className="h-full bg-ink wip-countdown-bar"
                          />
                        </div>
                      </div>

                      {/* Dismiss button */}
                      <button
                        type="button"
                        onClick={() => setDisabledZonePopup(false)}
                        className="w-full border-4 border-ink bg-ink text-[#FFD12B] font-pixel text-[8px] sm:text-[9px] uppercase py-2.5 transition-all hover:-translate-y-[2px] active:translate-y-[1px]"
                        style={{ boxShadow: "4px 4px 0px #333" }}
                      >
                        ✕ Got It
                      </button>
                    </div>
                  </div>

                  {/* Caution stripe — bottom */}
                  <div className="wip-caution-stripe h-10" />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

        </div>

        {/* Right sidebar: Chat */}
        <aside className="hidden xl:flex w-[300px] xl:w-[360px] shrink-0 border-l-4 border-ink bg-[rgb(78,164,235)] px-3 py-3 flex-col h-full overflow-hidden">
          <div className="pointer-events-auto flex flex-col flex-1 min-h-0">
            {/* Public lobby chat with local browser persistence */}
            <LobbyChatPanel
              socket={socket}
              lobbyId={activeLobbyId}
              connected={connected}
              myProfile={myProfile}
              lobbyRoster={lobbyRoster}
            />
          </div>
        </aside>
      </div>
      {/* Zoom controls — fixed above the bottom action bar on mobile, bottom-left on desktop */}
      {!charSelectOpen && (
        <div
          className="fixed bottom-[88px] left-3 z-[45] flex items-center border-2 border-black overflow-hidden xl:bottom-3"
          style={{ borderRadius: 8, boxShadow: "2px 2px 0px 0px rgba(0,0,0,0.85)" }}
        >
          <button
            type="button"
            onClick={handleZoomOut}
            className="flex items-center justify-center transition-all duration-150 active:brightness-90"
            title="Zoom out"
            aria-label="Zoom out"
            style={{ width: 32, height: 32, background: "linear-gradient(180deg,#ffffff 0%,#e2e8f0 100%)", color: "#1e293b", borderRight: "2px solid black" }}
          >
            <span className="font-bold text-base leading-none select-none">−</span>
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            className="flex items-center justify-center transition-all duration-150 active:brightness-90"
            title="Zoom in"
            aria-label="Zoom in"
            style={{ width: 32, height: 32, background: "linear-gradient(180deg,#ffffff 0%,#e2e8f0 100%)", color: "#1e293b" }}
          >
            <span className="font-bold text-base leading-none select-none">+</span>
          </button>
        </div>
      )}
      {/* Loading overlay */}
      {(!lobbySceneStarted || !mapReady) && (
        <div
          className="absolute inset-x-0 top-[72px] xl:top-12 bottom-[76px] z-20 flex items-center justify-center bg-[#5cb8ff]"
          style={{
            backgroundImage:
              "radial-gradient(circle, rgba(255, 255, 255, 0.28) 1px, transparent 1px), radial-gradient(circle, rgba(255, 255, 255, 0.16) 1px, transparent 1px)",
            backgroundSize: "16px 16px",
            backgroundPosition: "0 0, 8px 8px",
          }}
        >
          <div
            className="uppercase text-ink bg-cloud border-4 border-ink px-4 py-3 shadow-neo-sm"
            style={{
              fontFamily: "monospace",
              fontSize: "10px",
              lineHeight: "10px",
              letterSpacing: "0.08em",
            }}
          >
            Loading map...
          </div>
        </div>
      )}
      {/* Pending DM request — outgoing */}
      <AnimatePresence>
        {(pendingDmRequest || pendingDmStatus) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`${statusBannerClass} flex items-center gap-2 px-3 py-1.5 border-4 border-ink bg-cloud shadow-neo`}
          >
            {pendingDmRequest && !pendingDmStatus && (
              <>
                <div className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                <span className="font-pixel text-[9px] uppercase text-ink">
                  Waiting for {pendingDmRequest.displayName}...
                </span>
                <button
                  type="button"
                  onClick={() => setPendingDmRequest(null)}
                  className="text-ink/40 hover:text-ink ml-1"
                  aria-label="Cancel chat request"
                >
                  <X size={12} />
                </button>
              </>
            )}
            {pendingDmStatus === "declined" && (
              <span className="font-pixel text-[9px] uppercase text-ink">
                Chat request declined
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {/* Pending invite */}
      <AnimatePresence>
        {(pendingInvite || inviteStatus) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`${statusBannerClass} flex items-center gap-2 px-3 py-1.5 border-4 border-ink bg-cloud shadow-neo`}
          >
            {pendingInvite && !inviteStatus && (
              <>
                <div className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
                <span className="font-pixel text-[9px] uppercase text-ink">
                  Waiting for {pendingInvite.displayName}...
                </span>
              </>
            )}

            {inviteStatus && (
              <span className="font-pixel text-[9px] uppercase text-ink">
                {inviteStatus === "declined"
                  ? "Invite declined"
                  : "Invite expired — no response"}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {/* Accepted invite — prompt to start private room */}
      <AnimatePresence>
        {pendingTrialRoom && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`${statusBannerClass} flex items-center gap-3 px-3 py-2 border-4 border-ink bg-cloud shadow-neo`}
          >
            <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
            <span className="font-pixel text-[9px] uppercase text-ink whitespace-nowrap">
              {pendingTrialRoom.displayName} is in the lobby
            </span>
            <button
              onClick={handleStartTrialRoom}
              disabled={startingRoom}
              className="font-pixel text-[8px] uppercase px-2 py-1 border-2 border-ink bg-ink text-cloud shadow-neo-sm disabled:opacity-50 disabled:pointer-events-none"
            >
              {startingRoom ? "Starting..." : "Start Room"}
            </button>
            <button
              onClick={() => setPendingTrialRoom(null)}
              className="text-ink/50 hover:text-ink"
            >
              <X size={12} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Invite error */}
      <AnimatePresence>
        {inviteError && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="absolute bottom-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl text-sm text-red-300"
            style={{
              background: "rgba(200,50,50,0.2)",
              border: "1px solid rgba(200,50,50,0.3)",
            }}
          >
            {inviteError}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {sessionNotice && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute bottom-32 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg text-sm"
            style={{
              background: "rgba(16,24,40,0.92)",
              color: "#ffffff",
              border: "1px solid rgba(255,255,255,0.18)",
            }}
          >
            {sessionNotice}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {leaderboardOpen && (
          <motion.div
            className="absolute inset-0 z-[95] bg-ink/45 backdrop-blur-md flex items-center justify-center px-3 py-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setLeaderboardOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.98 }}
              className="w-full max-w-3xl max-h-[86vh] border-4 border-ink bg-cloud shadow-neo overflow-hidden"
            >
              <div className="border-b-4 border-ink bg-sunny px-3 sm:px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-9 w-9 border-4 border-ink bg-cloud shadow-neo-sm grid place-items-center flex-shrink-0">
                    <Trophy size={18} className="text-ink" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-pixel text-[12px] sm:text-[14px] uppercase text-ink leading-tight">
                      Lobby Leaderboard
                    </div>
                    <div className="mt-1 text-[11px] text-ink/70">
                      Ranked by overall time and profile likes.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setLeaderboardHelpOpen((v) => !v)}
                    className={`h-8 w-8 border-2 border-ink shadow-neo-sm grid place-items-center font-pixel text-[11px] font-bold hover:-translate-y-[1px] active:translate-y-[1px] transition-colors ${leaderboardHelpOpen ? "bg-action text-cloud" : "bg-cloud text-ink"}`}
                    title="How it works"
                  >
                    ?
                  </button>
                  <button
                    type="button"
                    onClick={() => { setLeaderboardOpen(false); setLeaderboardHelpOpen(false); }}
                    className="h-8 w-8 border-2 border-ink bg-cloud text-ink shadow-neo-sm grid place-items-center hover:-translate-y-[1px] active:translate-y-[1px]"
                    title="Close leaderboard"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <AnimatePresence>
                {leaderboardHelpOpen && (
                  <motion.div
                    key="lb-help"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden border-b-4 border-ink"
                  >
                    <div className="bg-[#1a1a2e] px-4 py-2 flex items-center gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-sunny animate-pulse" />
                      <span className="font-pixel text-[8px] uppercase tracking-widest text-sunny">How it works</span>
                    </div>
                    <div className="bg-[#f7f3e8] px-3 py-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[
                        [Clock,     "#e0f0ff", "#3b82f6", "Score",    "Total time spent across all lobby sessions counts toward your rank."],
                        [Heart,     "#fce7f3", "#ec4899", "Likes",    "Profile likes from other players add bonus points to your score."],
                        [Star,      "#fef9c3", "#eab308", "You",      "Your own row is highlighted in yellow — easy to find yourself."],
                        [RefreshCw, "#e8f5e9", "#22c55e", "Live",     "Rankings refresh every second while the leaderboard is open."],
                      ].map(([Icon, bg, color, label, text]) => (
                        <div key={label} className="flex items-start gap-2.5 bg-white border-2 border-ink/15 px-2.5 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.08)]">
                          <div className="w-7 h-7 flex-shrink-0 flex items-center justify-center border-2 border-ink/20 mt-px" style={{ background: bg }}>
                            <Icon size={13} style={{ color }} strokeWidth={2.5} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-pixel text-[8px] uppercase text-ink leading-none mb-0.5">{label}</div>
                            <div className="font-sans text-[10.5px] text-ink/70 leading-snug">{text}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="bg-[rgb(78,164,235)] border-b-4 border-ink px-3 sm:px-4 py-2 grid grid-cols-[44px_minmax(0,1fr)_52px_52px] sm:grid-cols-[44px_1fr_82px_72px] gap-2 items-center font-pixel text-[8px] uppercase text-cloud">
                <span>Rank</span>
                <span>Player</span>
                <span className="text-center">Likes</span>
                <span className="text-right">Score</span>
              </div>

              <div className="max-h-[58vh] overflow-y-auto bg-cloud">
                {leaderboardRows.length > 0 ? (
                  leaderboardRows.map((row, index) => (
                    <div
                      key={row.id}
                      className={`grid grid-cols-[44px_minmax(0,1fr)_52px_52px] sm:grid-cols-[44px_1fr_82px_72px] gap-2 items-center px-3 sm:px-4 py-2 border-b-2 border-ink/20 ${
                        row.isSelf
                          ? "bg-[#FFE28A]"
                          : index % 2 === 0
                            ? "bg-white"
                            : "bg-[#EAF6FF]"
                      }`}
                    >
                      <div className="flex items-center gap-1 font-pixel text-[9px] text-ink">
                        {index === 0 ? (
                          <span className="text-[15px] leading-none">🥇</span>
                        ) : index === 1 ? (
                          <span className="text-[15px] leading-none">🥈</span>
                        ) : index === 2 ? (
                          <span className="text-[15px] leading-none">🥉</span>
                        ) : (
                          <span>#{index + 1}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex items-center gap-2">
                        <PhotoAvatar
                          src={row.avatarSrc}
                          name={row.name}
                          className="h-6 w-6 sm:h-9 sm:w-9 object-cover border-2 border-ink bg-cloud flex-shrink-0 text-[8px]"
                        />
                        <div className="min-w-0">
                          <div className="font-pixel text-[8px] sm:text-[9px] md:text-[10px] uppercase text-ink truncate whitespace-nowrap max-w-full">
                            {row.name}
                          </div>
                          {row.isSelf ? (
                            <div className="font-pixel text-[7px] sm:text-[8px] text-ink/60 uppercase truncate whitespace-nowrap max-w-full">
                              (You)
                            </div>
                          ) : null}
                          <div className="mt-1 text-[9px] sm:text-[10px] text-ink/60 truncate whitespace-nowrap max-w-full">
                            {row.vibe || "Exploring the lobby"}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-center gap-1 text-ink">
                        <Heart
                          size={13}
                          className={
                            row.likes > 0 ? "fill-alert text-alert" : ""
                          }
                        />
                        <span className="font-pixel text-[8px]">
                          {row.likes}
                        </span>
                      </div>
                      <div className="font-pixel text-[9px] text-ink text-right">
                        {row.score}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="px-4 py-10 text-center">
                    <div className="font-pixel text-[10px] uppercase text-ink">
                      No lobby players yet
                    </div>
                    <div className="mt-2 text-[12px] text-ink/60">
                      The board fills as people enter this lobby.
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {directChatPeer && (
          <LobbyDirectChatPanel
            socket={socket}
            connected={connected}
            selfUserId={user?.id}
            peer={directChatPeer}
            messages={directMessages[String(directChatPeer.userId)] || []}
            onSent={appendDirectMessage}
            onClose={() => setDirectChatPeer(null)}
            onBlock={handleBlockDmPeer}
            myProfile={myProfile}
            lobbyRoster={lobbyRoster}
          />
        )}
      </AnimatePresence>
      {/* ── Blocked Users Management Panel ─────────────────────────────────── */}
      {blockedListOpen && (
        <div
          className="fixed inset-0 z-[9990] flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.72)" }}
          onClick={() => setBlockedListOpen(false)}
        >
          <div
            className="w-full max-w-xs mx-4 border-4 border-ink bg-cloud shadow-neo overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2.5 border-b-4 border-ink bg-ink">
              <span className="font-pixel text-[10px] uppercase text-cloud tracking-wide">
                Blocked Users
              </span>
              <button
                type="button"
                onClick={() => setBlockedListOpen(false)}
                className="text-cloud/60 hover:text-cloud transition-colors"
                aria-label="Close blocked users panel"
              >
                <X size={14} />
              </button>
            </div>
            {/* List */}
            {blockedUsersList.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <div className="font-pixel text-[9px] uppercase text-ink/40">
                  No blocked users
                </div>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y-2 divide-ink/10">
                {blockedUsersList.map((b) => (
                  <div
                    key={b.blocked_id}
                    className="flex items-center gap-3 px-3 py-2.5"
                  >
                    <div className="w-8 h-8 rounded-full border-2 border-ink bg-ink shrink-0 overflow-hidden flex items-center justify-center">
                      {b.avatar_url ? (
                        <img
                          src={b.avatar_url}
                          alt=""
                          className="w-full h-full object-cover"
                          onError={(e) => { e.currentTarget.style.display = "none"; }}
                        />
                      ) : (
                        <span className="font-pixel text-[9px] text-cloud uppercase">
                          {String(b.display_name || "?")[0]}
                        </span>
                      )}
                    </div>
                    <span className="font-pixel text-[9px] uppercase text-ink flex-1 truncate">
                      {b.display_name || "Unknown"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnblockUser(b.blocked_id)}
                      className="font-pixel text-[8px] uppercase px-2 py-1 border-2 border-ink bg-cloud text-ink hover:bg-ink hover:text-cloud transition-colors whitespace-nowrap shadow-neo-sm"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <AnimatePresence>
        {cardProfile && (
          <LobbyProfileCard
            profile={cardProfile}
            myProfile={myProfile}
            loading={inviteLoading}
            inviteDisabled={Boolean(
              cardProfile?.invites_disabled ||
              cardProfile?.invitesDisabled ||
              blockedInviteUserIds.has(
                String(
                  cardProfile?.user_id ||
                    cardProfile?.userId ||
                    cardProfile?.id ||
                    "",
                ),
              ),
            )}
            isBlockedByMe={myBlockedIds.has(
              String(
                cardProfile?.user_id ||
                  cardProfile?.userId ||
                  cardProfile?.id ||
                  "",
              ),
            )}
            onInvite={handleSendInvite}
            onBlock={
              Boolean(cardProfile?.user_id && cardProfile.user_id === user?.id)
                ? undefined
                : handleBlockProfileUser
            }
            onUnblock={
              Boolean(cardProfile?.user_id && cardProfile.user_id === user?.id)
                ? undefined
                : handleUnblockProfileUser
            }
            onToggleLike={handleToggleLike}
            onDoubleTapLike={handleEnsureLike}
            isCurrentUser={Boolean(
              cardProfile?.user_id && cardProfile.user_id === user?.id,
            )}
            onClose={() => {
              setCardProfile(null);
              setInviteError("");
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {selectedFullProfileId && selectedFullProfile && (
          <FullProfileModal
            profile={selectedFullProfile}
            onClose={handleCloseFullProfile}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {lobbyDirectoryOpen && (
          <LobbyDirectoryPanel
            compact
            onClose={() => setLobbyDirectoryOpen(false)}
            onJoinLobby={(lobbyId) => {
              setLobbyDirectoryOpen(false);
              navigate(`/lobby/${lobbyId}`);
            }}
            currentLobbyId={activeLobbyId}
          />
        )}
      </AnimatePresence>
      <LobbyInfoModal open={infoOpen} onClose={() => setInfoOpen(false)} />
      <AnimatePresence>
        {incomingInvite && (
          <LobbyInvitePopup
            invite={incomingInvite}
            onAccept={handleAcceptInvite}
            onDecline={handleDeclineInvite}
            onBlock={handleBlockInvite}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {incomingDmRequest && (
          <LobbyDmRequestPopup
            request={incomingDmRequest}
            onAccept={handleAcceptDmRequest}
            onDecline={handleDeclineDmRequest}
            onBlock={handleBlockDmRequester}
          />
        )}
      </AnimatePresence>
      <ExitFeedbackModal
        isOpen={exitModalOpen}
        onConfirmExit={handleExitConfirm}
        onClose={() => {
          setExitModalOpen(false);
          setExitIntent(null);
        }}
      />
      {/* ── Change Character modal ─────────────────────────────────────────── */}
      {charSelectOpen && (
        <CharacterSelect
          isModal
          gender={myProfile?.gender || user?.gender || null}
          initialCharacterId={user?.selectedCharacterId}
          initialName={user?.name || ""}
          onClose={() => setCharSelectOpen(false)}
          onSelect={async (c) => {
            setCharSelectOpen(false);
            try {
              localStorage.setItem("togetheros-character", JSON.stringify(c));
              const profile = await updateProfile({
                name: c.name,
                gender: c.gender,
                selectedCharacterId: c.selectedCharacterId,
              });
              const { token: profileToken, ...nextUser } = profile || {};
              if (nextUser?.id) {
                useAuthStore
                  .getState()
                  .setAuth(
                    nextUser,
                    profileToken || useAuthStore.getState().token,
                  );
              } else {
                useAuthStore.getState().updateUser({
                  selectedCharacterId: c.selectedCharacterId,
                  gender: c.gender,
                  name: c.name,
                });
              }
              // Update scene sprite immediately
              sceneRef.current?.updateMyAvatarId?.(c.selectedCharacterId);
              // Tell other lobby members about the change
              updateAvatar(c.selectedCharacterId);
              // Toast
              setCharSaveToast(true);
              if (charSaveToastTimerRef.current)
                clearTimeout(charSaveToastTimerRef.current);
              charSaveToastTimerRef.current = setTimeout(() => {
                setCharSaveToast(false);
                charSaveToastTimerRef.current = null;
              }, 2800);
            } catch {
              // best-effort
            }
          }}
        />
      )}
      {/* User joined notifications — stacked at bottom-left, slide in/out */}
      <div className="fixed bottom-6 left-3 sm:left-4 z-[300] flex flex-col-reverse gap-1.5 pointer-events-none">
        <AnimatePresence initial={false}>
          {joinToasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: -28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -28 }}
              transition={{ duration: 0.18 }}
              className="flex items-center gap-2 pl-1.5 pr-3 py-1 border-4 border-ink bg-cloud shadow-neo max-w-[180px] sm:max-w-[220px]"
            >
              {/* avatar */}
              <div className="w-6 h-6 sm:w-7 sm:h-7 flex-shrink-0 rounded-full border-2 border-ink overflow-hidden bg-sky flex items-center justify-center">
                {toast.avatarUrl ? (
                  <img
                    src={toast.avatarUrl}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                  />
                ) : (
                  <span className="font-pixel text-[7px] uppercase text-ink leading-none">
                    {(toast.displayName?.[0] || "?").toUpperCase()}
                  </span>
                )}
              </div>
              {/* label */}
              <span className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink leading-none truncate">
                {toast.displayName} joined
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Character updated toast */}
      <AnimatePresence>
        {charSaveToast && (
          <motion.div
            key="char-save-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-0 right-0 mx-auto w-max z-[300] px-4 py-2 border-4 border-ink bg-sunny shadow-neo font-pixel text-[9px] uppercase text-ink whitespace-nowrap"
          >
            Character updated!
          </motion.div>
        )}
      </AnimatePresence>
      {/* Profile click hint guide toast */}
      <AnimatePresence>
        {profileHintToast && (
          <motion.div
            key="profile-hint-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-0 right-0 mx-auto w-[90%] sm:w-max max-w-md z-[300] px-3 py-2 sm:px-4 sm:py-2.5 border-4 border-ink bg-sky shadow-neo font-pixel text-[8px] sm:text-[9px] uppercase text-white text-center"
          >
            Click on other players to view their profile!
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lobby expired / not found toast */}
      <AnimatePresence>
        {lobbyExpiredToast && (
          <motion.div
            key="lobby-expired-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-0 right-0 mx-auto w-max z-[300] px-4 py-2 border-4 border-ink bg-red-400 shadow-neo font-pixel text-[9px] uppercase text-white whitespace-nowrap"
          >
            That lobby has expired — joining another one!
          </motion.div>
        )}
      </AnimatePresence>
      {/* ── Music zone modal ─────────────────────────────────────────────────
           Centered modal matching leaderboard pattern.
           Auto-opens on zone entry; closes via backdrop click, Escape, or X.
      ──────────────────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {jukeboxOpen && (
          <motion.div
            key="lobby-jukebox-backdrop"
            className="absolute inset-0 z-[95] bg-ink/45 backdrop-blur-md flex items-center justify-center px-3 py-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setJukeboxOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.98 }}
              className="w-full max-w-2xl max-h-[86vh] border-4 border-ink bg-cloud shadow-neo overflow-hidden"
            >
              <LobbyJukeboxPanel
                roomState={activeMusicState}
                queue={queue}
                queueError={queueError}
                musicZoneActive={musicZoneActive}
                myUserId={user?.id}
                onAddToQueue={addToQueue}
                onUpvote={upvote}
                onClearQueueError={clearQueueError}
                onDisablePhaser={disableLobbyPhaser}
                onEnablePhaser={enableLobbyPhaser}
                onClose={() => setJukeboxOpen(false)}
                onMuteToggle={handleMuteToggle}
                isMuted={musicIsMuted}
                skipVotes={skipVotes}
                onVoteSkip={voteSkip}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* White bottom strip — matches private room GameHUD style */}
      {!charSelectOpen && (
        <div
          className="fixed left-0 right-0 bottom-0 h-[76px] border-t-4 border-black z-[40]"
          style={{ background: "#ffffff" }}
        >
          {/* Fixed buttons for mobile/tablet — hidden on desktop (xl+) */}
          <div className="xl:hidden flex items-center justify-center gap-3 h-full px-4">
            <button
              type="button"
              onClick={() => setMobileChatOpen((open) => !open)}
              className={`relative hud-btn lobby-mobile-hud-btn flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none ${
                mobileChatOpen ? "active" : ""
              }`}
              title="Lobby chat"
              aria-label="Lobby chat"
              style={{
                borderRadius: "10px",
                background: mobileChatOpen
                  ? "linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%)"
                  : "linear-gradient(180deg, #ffffff 0%, #e0f2fe 100%)",
                color: mobileChatOpen ? "#ffffff" : "#1e293b",
                boxShadow: "3px 3px 0px 0px rgba(0,0,0,1)",
              }}
            >
              <MessageSquare size={20} />
              {hasUnreadChat && !mobileChatOpen && (
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-red-500 rounded-full border-2 border-white shadow-md animate-pulse z-10" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="hud-btn lobby-mobile-hud-btn flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              style={{
                borderRadius: "10px",
                background: "linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)",
                color: "#1e293b",
                boxShadow: "3px 3px 0px 0px rgba(0,0,0,1)",
              }}
            >
              {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
            </button>
          </div>
        </div>
      )}
      {/* Desktop Beta Notice (Always visible at the bottom) */}
      {!charSelectOpen && (
        <div className="hidden xl:flex fixed left-0 right-0 bottom-0 h-[76px] z-[45] items-center justify-center px-3 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-[560px] flex items-center justify-center px-3 py-2">
            <div className="font-pixel text-[7px] sm:text-[8px] uppercase text-ink leading-snug text-center xl:bg-transparent p-0">
              This is beta version. Tap feedback anytime to share thoughts.
            </div>
          </div>
        </div>
      )}
      {/* Mobile/Tablet Beta Notice Toast (Dismisses 10s after joining) */}
      <AnimatePresence>
        {!charSelectOpen && showBetaNotice && (
          <motion.div
            key="lobby-beta-notice-mobile"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ type: "spring", damping: 22, stiffness: 140 }}
            className="xl:hidden fixed left-0 right-0 top-[72px] xl:top-12 z-[300] flex items-center justify-center px-3 pointer-events-none"
          >
            <div className="pointer-events-auto w-full max-w-[560px] flex items-center justify-center px-3 py-2 mt-2">
              <div className="font-pixel text-[7px] sm:text-[8px] uppercase text-ink leading-snug text-center bg-white/90 px-2.5 py-1.5 rounded">
                This is beta version. Tap feedback anytime to share thoughts.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Desktop proximity key hint — tracks player position via rAF, shown above nametag */}
      {!charSelectOpen &&
        !leaderboardOpen &&
        !jukeboxOpen &&
        desktopMapAction && (
          <ProximityKeyHint
            ref={proxHintRef}
            keyText={desktopMapAction.type === "proximity" ? "E" : "X"}
            label={
              desktopMapAction.type === "proximity"
                ? "Chat"
                : desktopMapAction.feature === "music"
                  ? "Add Song"
                  : "Leaderboard"
            }
          />
        )}
      {mobileActions.length > 0 &&
        !charSelectOpen &&
        !leaderboardOpen &&
        !mobileChatOpen &&
        !jukeboxOpen && (
          <div className="xl:hidden fixed left-0 right-0 bottom-[96px] z-[1001] flex justify-center px-3 pointer-events-none">
            <div className="pointer-events-none flex max-w-[calc(100vw-24px)] flex-row items-center justify-center gap-2">
              {mobileActions.map((action) => (
                <button
                  key={`${action.type}-${action.action || action.userId || action.label}`}
                  type="button"
                  onClick={() => handleMobileMapAction(action)}
                  className="pointer-events-auto min-h-[40px] w-[136px] max-w-[44vw] border-4 border-ink bg-sunny shadow-neo px-1.5 py-1 flex items-center justify-center active:translate-y-0.5 active:shadow-none"
                >
                  <span className="font-pixel text-[7px] text-ink uppercase tracking-[0.06em] text-center leading-[1.3] whitespace-pre-line">
                    {action.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      <AnimatePresence>
        {mobileChatOpen && !charSelectOpen && (
          <motion.div
            key="mobile-lobby-chat"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            className="lobby-mobile-public-chat xl:hidden fixed inset-x-3 bottom-[88px] z-[1000] pointer-events-auto overflow-hidden"
          >
            <LobbyChatPanel
              socket={socket}
              lobbyId={activeLobbyId}
              connected={connected}
              myProfile={myProfile}
              lobbyRoster={lobbyRoster}
              onClose={() => setMobileChatOpen(false)}
            />
          </motion.div>
        )}
      </AnimatePresence>
      {!charSelectOpen && (
        <>
          <div className="hidden md:flex fixed bottom-[18px] right-5 z-[45] items-center gap-2">
            <SupportPayment chatOpen={false} inline />
            <FeedbackWidget showLabel label="FEEDBACK" inline />
          </div>
          <div className="md:hidden fixed bottom-[18px] right-5 z-[45] flex items-center gap-3">
            <SupportPayment chatOpen={false} inline />
            <FeedbackWidget inline />
          </div>
        </>
      )}
      {/* Audio engine — absolutely positioned with real dimensions so the YouTube
          IFrame loads correctly. opacity:0 + pointerEvents:none hides it visually
          without clipping the iframe or preventing audio playback. */}
      {musicPlayerMounted && socket && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 480,
            height: 270,
            opacity: 0,
            pointerEvents: "none",
            zIndex: 1,
          }}
          aria-hidden
        >
          <MusicPlayer
            ref={musicPlayerRef}
            socket={socket}
            onClose={() => {}}
            embedded
            isLobby
            onRoomStateChange={setLocalMusicState}
            onMuteChange={setMusicIsMuted}
            forceUnlocked={audioUnlocked}
            syncReady={lobbyJoined}
            externalRoomState={lobbyMusicState}
          />
        </div>
      )}
    </div>
  );
}
