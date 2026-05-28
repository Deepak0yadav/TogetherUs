import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import {
  Maximize,
  Minimize,
  X,
  Settings,
  LogOut,
  Copy,
  ArrowRightLeft,
  Video,
  MessageSquare,
  GripHorizontal,
  Share2,
  Info,
  Menu,
} from "lucide-react";
import {
  PixelButton,
  PixelInput,
  PixelPanel,
  PixelBadge,
} from "./PixelUIComponents";
import FeedbackWidget from "./FeedbackWidget";
import ExitFeedbackModal from "./ExitFeedbackModal";
import { detectTabletLikeDevice } from "../lib/deviceLayout";

function HudButton({
  icon,
  label,
  active,
  danger,
  onClick,
  id,
  badge,
  buttonSize = 48,
  iconSize = 20,
  borderWidth = 3,
}) {
  return (
    <button
      id={id}
      onClick={onClick}
      className={`hud-btn${active ? " active" : ""}${danger ? " danger" : ""}`}
      title={label}
      aria-label={label}
      style={{
        position: "relative",
        width: buttonSize,
        height: buttonSize,
        borderWidth,
      }}>
      <span className="tooltip">{label}</span>
      <span style={{ fontSize: iconSize, lineHeight: 1 }}>{icon}</span>
      {Number.isInteger(badge) && badge > 0 && (
        <div className="absolute -top-1 -right-1 bg-alert text-cloud border-2 border-ink w-5 h-5 flex items-center justify-center text-[10px] font-bold font-pixel shadow-neo-sm">
          {badge > 99 ? "99+" : badge}
        </div>
      )}
    </button>
  );
}

function useDraggableBar() {
  const [pos, setPos] = useState({ bottom: 18, left: null, right: null });
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, elX: 0, elY: 0 });
  const barRef = useRef(null);

  const onGripDown = useCallback((e) => {
    e.preventDefault();
    const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
    const bar = barRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    startRef.current = {
      x: clientX,
      y: clientY,
      elX: rect.left,
      elY: rect.top,
    };
    setDragging(true);
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const getCoords = (e) => ({
      x: e.clientX ?? e.touches?.[0]?.clientX ?? 0,
      y: e.clientY ?? e.touches?.[0]?.clientY ?? 0,
    });
    const onMove = (e) => {
      const { x, y } = getCoords(e);
      const dx = x - startRef.current.x;
      const dy = y - startRef.current.y;
      const newLeft = Math.max(0, startRef.current.elX + dx);
      const newTop = Math.max(48, startRef.current.elY + dy);
      const maxLeft = window.innerWidth - (barRef.current?.offsetWidth || 200);
      const maxTop = window.innerHeight - (barRef.current?.offsetHeight || 50);
      setPos({
        left: Math.min(newLeft, maxLeft),
        top: Math.min(newTop, maxTop),
        bottom: null,
        right: null,
      });
    };
    const onUp = () => setDragging(false);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onUp);
    return () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onUp);
    };
  }, [dragging]);

  // Build the position style — centered at bottom by default, free-placed after drag
  const isSmallScreen = typeof window !== "undefined" && window.innerWidth < 640;
  const posStyle =
    pos.left != null
      ? { left: pos.left, top: pos.top }
      : {
          bottom: pos.bottom,
          left: isSmallScreen ? "42%" : "50%",
          transform: "translateX(-50%)",
        };

  return { barRef, posStyle, onGripDown, dragging };
}

export default function GameHUD({
  character,
  spaceCode,
  roomName,
  partner,
  partnerOnline,
  onCopyInvite,
  onShareInviteLink,
  onChangeSpace,
  onLeaveRoom,
  onLogout,
  onOpenSettings,
  pipOpen,
  onTogglePip,
  chatOpen,
  onToggleChat,
  unreadCount = 0,
  activeZone = null,
  hideBottomToolbar = false,
  hideBottomStrip = false,
}) {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const location = useLocation();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const [isTabletViewport, setIsTabletViewport] = useState(false);
  const [isCompactResponsiveNav, setIsCompactResponsiveNav] = useState(false);
  const [mobileViewportWidth, setMobileViewportWidth] = useState(0);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [switchRoomType, setSwitchRoomType] = useState('private');
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitIntent, setExitIntent] = useState(null);
  const feedbackTriggeredRef = useRef(false);
  const { barRef, posStyle, onGripDown, dragging } = useDraggableBar();

  const runAndReleaseButton = useCallback(
    (action) => (event) => {
      action?.(event);
      const button = event?.currentTarget;
      if (button?.blur) {
        requestAnimationFrame(() => button.blur());
      }
    },
    [],
  );

  // Exit-intent interceptor: shows feedback modal before executing exit action
  const interceptExit = useCallback(
    (intent) => {
      setExitIntent(intent);
      setExitModalOpen(true);
    },
    [],
  );

  const triggerLeaveRoomFeedback = useCallback((exitFn) => {
    if (feedbackTriggeredRef.current) return;
    const hasExitFn = typeof exitFn === "function";
    if (!hasExitFn && typeof onLeaveRoom !== "function") return;
    feedbackTriggeredRef.current = true;
    interceptExit(hasExitFn ? exitFn : "leave");
  }, [interceptExit, onLeaveRoom]);

  const handleExitConfirm = useCallback(() => {
    const intent = exitIntent;
    setExitModalOpen(false);
    setExitIntent(null);
    feedbackTriggeredRef.current = false;

    if (typeof intent === "function") {
      intent();
      return;
    }

    if (intent === "leave") {
      onLeaveRoom?.();
      return;
    }

    if (intent === "logout") {
      onLogout?.();
    }
  }, [exitIntent, onLeaveRoom, onLogout]);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  }

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    onFullscreenChange();
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
    };
  }, []);

  useEffect(() => {
    const detectMobile = () => {
      const ua = navigator.userAgent || "";
      const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const compactViewport = viewportWidth < 768;
      const classicTabletViewport =
        viewportWidth >= 768 && viewportWidth < 1024;
      const largeTabletViewport =
        viewportWidth >= 1024 && detectTabletLikeDevice();
      const tabletViewport = classicTabletViewport || largeTabletViewport;
      const compactResponsiveNav =
        viewportWidth < 768 && (viewportWidth <= 720 || viewportHeight <= 700);
      setIsMobileDevice(Boolean(mobileUa || coarsePointer || compactViewport));
      setIsTabletViewport(tabletViewport);
      setIsCompactResponsiveNav(compactResponsiveNav);
      setMobileViewportWidth(viewportWidth);
    };
    detectMobile();
    window.addEventListener("resize", detectMobile);
    return () => {
      window.removeEventListener("resize", detectMobile);
    };
  }, []);

  function handleSwitchSubmit() {
    if (joinCodeInput.trim() && onChangeSpace) {
      onChangeSpace(joinCodeInput.trim());
      setShowSwitchModal(false);
      setJoinCodeInput("");
    }
  }

  const characterDisplayName =
    typeof character?.name === "string" ? character.name.trim() : "";
  const rawDisplayName = characterDisplayName || user?.name || "Adventurer";
  const displayName = rawDisplayName.split(" ")[0];
  
  const rawPartnerLabel = partner
    ? partner.name || partner.email?.split("@")[0] || "Partner"
    : "Waiting";
  const partnerLabel = rawPartnerLabel.split(" ")[0];
  const isNarrowMobileNav =
    isCompactResponsiveNav && mobileViewportWidth > 0 && mobileViewportWidth <= 430;
  const isVeryNarrowMobileNav =
    isCompactResponsiveNav && mobileViewportWidth > 0 && mobileViewportWidth <= 320;
  const isUltraNarrowMobileNav =
    isCompactResponsiveNav && mobileViewportWidth > 0 && mobileViewportWidth <= 260;
  const isExtremeMobileNav =
    isCompactResponsiveNav && mobileViewportWidth > 0 && mobileViewportWidth <= 230;
  const topBarIconSize = isExtremeMobileNav
    ? 10
    : isUltraNarrowMobileNav
      ? 11
      : isVeryNarrowMobileNav
        ? 12
        : isNarrowMobileNav
          ? 14
          : 16;
  const bottomHudButtonSize = isExtremeMobileNav
    ? 26
    : isUltraNarrowMobileNav
      ? 28
      : isVeryNarrowMobileNav
        ? 32
        : isNarrowMobileNav
          ? 36
          : isMobileDevice
            ? 40
            : 48;
  const bottomHudIconSize = isExtremeMobileNav
    ? 13
    : isUltraNarrowMobileNav
      ? 14
      : isVeryNarrowMobileNav
        ? 16
        : isNarrowMobileNav
          ? 18
          : 20;
  const bottomHudBorderWidth = isVeryNarrowMobileNav ? 2 : 3;
  const feedbackButtonSize = isExtremeMobileNav
    ? 26
    : isUltraNarrowMobileNav
      ? 28
      : isVeryNarrowMobileNav
        ? 31
        : isNarrowMobileNav
          ? 35
          : isMobileDevice
            ? 40
            : 48;
  const feedbackIconSize = isExtremeMobileNav
    ? 12
    : isUltraNarrowMobileNav
      ? 13
      : isVeryNarrowMobileNav
        ? 15
        : isNarrowMobileNav
          ? 17
          : 20;
  const feedbackBorderWidth = isVeryNarrowMobileNav ? 2 : 3;
  const mobileRoomLabel = roomName || "Your Room";
  
  const partnerNameMaxWidth = `${Math.min(160, Math.max(72, partnerLabel.length * 9))}px`;

  const openAboutUs = useCallback(() => {
    navigate("/aboutUs", {
      state: { backgroundLocation: location },
    });
  }, [location, navigate]);

  return (
    <>
      {/* ── Top bar ─────────────────────────────────────────── */}
      {!isFullscreen && (
        <div
          className={`game-hud-topbar fixed top-0 left-0 right-0 h-11 sm:h-12 bg-cloud border-b-4 border-ink flex items-center justify-between px-2 sm:px-3 md:px-4 pointer-events-auto box-border ${
            isMenuOpen ? "overflow-visible" : "overflow-hidden"
          } ${
            isMenuOpen ? "z-[26000]" : "z-[1001]"
          }`}
          style={
            isTabletViewport || isCompactResponsiveNav
              ? {
                  paddingLeft: isExtremeMobileNav ? 4 : isUltraNarrowMobileNav ? 6 : isNarrowMobileNav ? 8 : 10,
                  paddingRight: isExtremeMobileNav ? 4 : isUltraNarrowMobileNav ? 6 : isNarrowMobileNav ? 8 : 10,
                }
              : undefined
          }>
          {/* Left: room name */}
          <div
            className="flex items-center gap-1.5 min-w-[20px] md:min-w-[96px] overflow-hidden"
            style={
              isTabletViewport
                ? { minWidth: 108, maxWidth: 156 }
                : isCompactResponsiveNav
                ? {
                      minWidth: isExtremeMobileNav ? 34 : isUltraNarrowMobileNav ? 36 : isNarrowMobileNav ? 40 : 44,
                      maxWidth: isExtremeMobileNav ? 82 : isUltraNarrowMobileNav ? 92 : isVeryNarrowMobileNav ? 98 : isNarrowMobileNav ? 108 : 124,
                    }
                  : undefined
            }>
            <span className="w-2 h-2 bg-grass border-2 border-ink flex-shrink-0" />
            <span
              className={`font-pixel ${isExtremeMobileNav ? "text-[5px]" : isUltraNarrowMobileNav ? "text-[6px]" : isVeryNarrowMobileNav ? "text-[7px]" : isNarrowMobileNav ? "text-[8px]" : "text-[10px]"} sm:text-[10px] md:text-[11px] lg:text-[12px] text-ink whitespace-nowrap`}
              style={
                isCompactResponsiveNav
                  ? { letterSpacing: isExtremeMobileNav ? "0.01em" : isUltraNarrowMobileNav ? "0.015em" : "0.02em" }
                  : undefined
              }>
              {mobileRoomLabel}
            </span>
          </div>

          {/* Right: Settings + Profile */}
          <div
            className="flex items-center gap-3 min-w-[96px] justify-end"
            style={
              isTabletViewport
                ? { gap: 8, minWidth: 0 }
                : isCompactResponsiveNav
                  ? { gap: isExtremeMobileNav ? 1 : isUltraNarrowMobileNav ? 2 : isNarrowMobileNav ? 3 : 6, minWidth: 0 }
                  : undefined
            }>
            {/* Two-User Profile Pill */}
            <div
              className="flex items-center bg-cloud px-1 lg:px-2 py-1 gap-1 lg:gap-2 cursor-default flex-shrink min-w-0"
              style={
                isTabletViewport
                  ? { gap: 4 }
                  : isCompactResponsiveNav
                    ? {
                        gap: isExtremeMobileNav ? 0 : isUltraNarrowMobileNav ? 0.5 : isNarrowMobileNav ? 1 : 3,
                        paddingLeft: isExtremeMobileNav ? 2 : isUltraNarrowMobileNav ? 3 : isNarrowMobileNav ? 4 : undefined,
                        paddingRight: isExtremeMobileNav ? 2 : isUltraNarrowMobileNav ? 3 : isNarrowMobileNav ? 4 : undefined,
                        paddingTop: isExtremeMobileNav ? 2 : isUltraNarrowMobileNav ? 3 : undefined,
                        paddingBottom: isExtremeMobileNav ? 2 : isUltraNarrowMobileNav ? 3 : undefined,
                      }
                    : undefined
              }>
              {/* User 1 (Local) */}
              <div className="flex items-center gap-1">
                <span className="hidden md:inline font-pixel text-[7px] md:text-[8px] text-ink tracking-wide uppercase mr-1">
                  Room Code
                </span>
                <input
                  readOnly
                  value={spaceCode}
                  className="hidden md:block h-7 bg-sky/20 border-2 border-ink text-ink text-[8px] md:text-[9px] font-bold px-1.5 py-0.5 w-auto min-w-fit text-center outline-none font-pixel tracking-wider"
                  style={isTabletViewport ? { display: "none" } : undefined}
                />
                <PixelButton
                  onClick={runAndReleaseButton(onCopyInvite)}
                  id="copy-invite-btn"
                  variant="action"
                  className={`text-[8px] md:text-[9px] py-0.5 shadow-neo-sm flex items-center justify-center flex-shrink-0 ${
                    isExtremeMobileNav
                      ? "h-4 px-[3px]"
                      : isUltraNarrowMobileNav
                        ? "h-[18px] px-[4px]"
                        : isNarrowMobileNav
                          ? "h-5 px-1"
                          : isCompactResponsiveNav
                            ? "h-7 px-2"
                            : "h-7 px-2.5 md:px-3"
                  }`}>
                  <Copy size={topBarIconSize} />
                  {!isTabletViewport && !isCompactResponsiveNav ? <span className="hidden sm:inline ml-1">Copy</span> : null}
                </PixelButton>
                <PixelButton
                  onClick={runAndReleaseButton(onShareInviteLink)}
                  id="share-invite-link-btn"
                  variant="primary"
                  className={`text-[8px] md:text-[9px] py-0.5 shadow-neo-sm flex items-center justify-center flex-shrink-0 ${
                    isExtremeMobileNav
                      ? "h-4 px-[3px]"
                      : isUltraNarrowMobileNav
                        ? "h-[18px] px-[4px]"
                        : isNarrowMobileNav
                          ? "h-5 px-1"
                          : isCompactResponsiveNav
                            ? "h-7 px-2"
                            : "h-7 px-2.5 md:px-3"
                  }`}>
                  <Share2 size={topBarIconSize} />
                  {!isTabletViewport && !isCompactResponsiveNav ? <span className="hidden sm:inline ml-1">Invite Link</span> : null}
                </PixelButton>
                <div
                  className="hidden sm:block w-[2px] h-4 bg-ink mx-0.5"
                  style={isTabletViewport ? { display: "none" } : undefined}
                />
                <PixelButton
                  onClick={() => setShowSwitchModal(true)}
                  variant="secondary"
                  className={`text-[8px] md:text-[9px] py-0.5 shadow-neo-sm flex items-center justify-center flex-shrink-0 ${
                    isExtremeMobileNav
                      ? "h-4 px-[3px]"
                      : isUltraNarrowMobileNav
                        ? "h-[18px] px-[4px]"
                        : isNarrowMobileNav
                          ? "h-5 px-1"
                          : isCompactResponsiveNav
                            ? "h-7 px-2"
                            : "h-7 px-2.5 md:px-3"
                  }`}>
                  <ArrowRightLeft size={topBarIconSize} />
                  {!isTabletViewport && !isCompactResponsiveNav ? <span className="hidden sm:inline ml-1">Switch</span> : null}
                </PixelButton>
              </div>
            </div>

            {/* Right: Settings + Profile */}
            <div
              className="flex items-center gap-2 min-w-[96px] justify-end"
              style={
                isTabletViewport
                  ? { gap: 6, minWidth: 0 }
                  : isCompactResponsiveNav
                    ? { gap: isExtremeMobileNav ? 1 : isNarrowMobileNav ? 2 : 4, minWidth: 0 }
                    : undefined
              }>
              {/* Two-User Profile Pill */}
              <div
                className="flex items-center bg-sky/20 border-2 border-ink px-1 md:px-2 py-1 gap-1 md:gap-2 cursor-default"
                style={
                  isTabletViewport
                    ? { gap: 4, paddingRight: 6 }
                    : isCompactResponsiveNav
                      ? { display: "none" }
                      : undefined
                }>
                {/* User 1 (Local) */}
                <div className="flex items-center gap-1">
                  <div className="relative">
                    <div className="w-5 h-5 md:w-6 md:h-6 bg-action border-2 border-ink flex items-center justify-center text-[9px] md:text-[10px] font-bold text-cloud flex-shrink-0 font-pixel">
                      {displayName[0]?.toUpperCase()}
                    </div>
                    {/* Status Dot (Local always online) */}
                    <div className="absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 md:w-2 md:h-2 bg-grass border border-ink" />
                  </div>
                  <span
                    className="hidden sm:inline text-ink text-[9px] font-bold whitespace-nowrap font-pixel"
                    style={isTabletViewport ? { display: "none" } : undefined}>
                    {displayName}
                  </span>
                </div>

                {/* Divider */}
                <div className="w-[2px] h-4 bg-ink" />

                {/* User 2 (Partner) */}
                <div className="flex items-center gap-1">
                  <div className="relative">
                    <div
                      className={`w-5 h-5 md:w-6 md:h-6 border-2 border-ink flex items-center justify-center text-[9px] md:text-[10px] font-bold text-cloud flex-shrink-0 font-pixel ${
                        partner ? "bg-alert" : "bg-ink/20"
                      }`}>
                      {partner
                        ? (partner.name || partner.email)?.[0]?.toUpperCase()
                        : "?"}
                    </div>
                    {/* Status Dot (Partner) */}
                    <div
                      className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 md:w-2 md:h-2 border border-ink ${
                        partnerOnline ? "bg-grass" : "bg-ink/30"
                      }`}
                    />
                  </div>
                  <span
                    className={`hidden sm:inline text-[9px] font-bold overflow-hidden text-ellipsis whitespace-nowrap font-pixel ${
                      partner ? "text-ink" : "text-ink/40"
                    }`}
                    style={isTabletViewport ? { display: "none" } : { maxWidth: partnerNameMaxWidth }}
                    title={partnerLabel}>
                    {partnerLabel}
                  </span>
                </div>
              </div>

              {/* Desktop Buttons */}
              <div className="hidden md:flex items-center gap-2">
                <button
                  onClick={openAboutUs}
                  title="About Us"
                  className="bg-cloud border-2 border-ink text-ink flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 text-sm cursor-pointer hover:bg-ink hover:text-cloud hover:-translate-y-1 hover:shadow-neo active:translate-y-0.5 active:translate-x-0.5 active:shadow-none shadow-neo-sm transition-all">
                  <Info size={12} />
                </button>

                <button
                  onClick={onOpenSettings}
                  title="Settings"
                  className="bg-cloud border-2 border-ink text-ink flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 text-sm cursor-pointer hover:bg-sunny hover:-translate-y-1 hover:shadow-neo active:translate-y-0.5 active:translate-x-0.5 active:shadow-none shadow-neo-sm transition-all">
                  <Settings size={12} />
                </button>

                <PixelButton
                  onClick={triggerLeaveRoomFeedback}
                  title="Leave room"
                  variant="danger"
                  className="!px-0 !py-0 w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8 shadow-neo-sm flex items-center justify-center p-0">
                  <X
                    size={15}
                    strokeWidth={3}
                    className="text-cloud"
                  />
                </PixelButton>

                <PixelButton
                  onClick={() => interceptExit("logout")}
                  title="Logout"
                  variant="secondary"
                  className="!px-0 !py-0 w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8 shadow-neo-sm flex items-center justify-center p-0">
                  <LogOut
                    size={15}
                    strokeWidth={3}
                    className="text-ink"
                  />
                </PixelButton>
              </div>

              {/* Mobile Hamburger Menu */}
              <div className="md:hidden relative">
                <PixelButton
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  title="Menu"
                  variant="secondary"
                  aria-expanded={isMenuOpen}
                  aria-haspopup="menu"
                  className={`${isExtremeMobileNav ? "w-4 h-4" : isUltraNarrowMobileNav ? "w-4.5 h-4.5" : isNarrowMobileNav ? "w-5 h-5" : "w-6 h-6 sm:w-7 sm:h-7"} md:w-8 md:h-8 !px-0 !py-0 shadow-neo-sm flex items-center justify-center p-0`}>
                  <Menu
                    size={isExtremeMobileNav ? 11 : isUltraNarrowMobileNav ? 12 : isNarrowMobileNav ? 14 : 16}
                    strokeWidth={3}
                    className="text-ink"
                  />
                </PixelButton>

                {isMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[1040]"
                      onClick={() => setIsMenuOpen(false)}
                    />
                    <div className="absolute top-full right-0 mt-2 w-52 bg-cloud border-4 border-ink shadow-neo z-[1050] flex flex-col font-pixel text-[11px] sm:text-xs">
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          openAboutUs();
                        }}
                        className="flex items-center gap-3 px-4 py-3.5 border-b-4 border-ink hover:bg-grass hover:text-cloud text-ink text-left uppercase leading-none transition-colors">
                        <Info size={17} strokeWidth={3} /> About Us
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenSettings();
                        }}
                        className="flex items-center gap-3 px-4 py-3.5 border-b-4 border-ink hover:bg-sunny hover:text-ink text-ink text-left uppercase leading-none transition-colors">
                        <Settings size={17} strokeWidth={3} /> Settings
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          triggerLeaveRoomFeedback();
                        }}
                        className="flex items-center gap-3 px-4 py-3.5 border-b-4 border-ink hover:bg-alert hover:text-cloud text-ink text-left uppercase leading-none transition-colors">
                        <X size={17} strokeWidth={3} /> Leave Room
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          interceptExit("logout");
                        }}
                        className="flex items-center gap-3 px-4 py-3.5 hover:bg-action hover:text-cloud text-ink text-left uppercase leading-none transition-colors">
                        <LogOut size={17} strokeWidth={3} /> Logout
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Switch Space Modal ───────────────────────────────── */}
      {showSwitchModal && (
        <div className="fixed inset-0 z-[1050] bg-ink/60 flex items-center justify-center">
          <PixelPanel className="w-[90%] max-w-[380px] p-6 sm:p-8 text-center mx-auto">
            <h3 className="font-pixel text-sm text-ink mb-3">Switch Room</h3>
            
            <div className="flex justify-center border-2 border-ink w-fit mx-auto bg-cloud p-1 shadow-neo-sm mb-5">
              <button 
                onClick={() => setSwitchRoomType('private')} 
                className={`font-pixel text-[9px] uppercase px-4 py-2 cursor-pointer ${switchRoomType === 'private' ? 'bg-action text-cloud border-2 border-ink' : 'bg-transparent text-ink/60 border-2 border-transparent hover:text-ink'}`}>
                Private Room
              </button>
              <button 
                onClick={() => setSwitchRoomType('public')} 
                className={`font-pixel text-[9px] uppercase px-4 py-2 cursor-pointer ${switchRoomType === 'public' ? 'bg-action text-cloud border-2 border-ink' : 'bg-transparent text-ink/60 border-2 border-transparent hover:text-ink'}`}>
                Public Room
              </button>
            </div>

            {switchRoomType === 'public' ? (
              <div className="text-center font-pixel p-4 bg-sunny border-4 border-ink shadow-neo-sm mb-5">
                <p className="text-[10px] text-ink mb-3 uppercase tracking-wide">
                  Explore live group events!
                </p>
                <button
                  onClick={() => {
                    if (typeof window !== "undefined" && window.sessionStorage) {
                      window.sessionStorage.setItem("togetherus-refresh-on-lobby", "true");
                    }
                    navigate('/public-room');
                  }}
                  className="font-pixel text-[9px] uppercase px-4 py-2 bg-action text-cloud border-4 border-ink shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:shadow-none transition-all duration-100 cursor-pointer">
                  Go to Public Room →
                </button>
              </div>
            ) : (
              <>
                <p className="font-sans text-ink/60 text-sm mb-5">
                  Enter the Room Code for the room you want to join.
                </p>
                <PixelInput
                  autoFocus
                  type="text"
                  placeholder="e.g. 74424b7f7d37"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") handleSwitchSubmit();
                  }}
                  onFocus={() => {
                    const g = window.__phaserGame;
                    const s = g?.scene?.getScene?.("RoomScene");
                    if (s?.input?.keyboard) s.input.keyboard.enabled = false;
                  }}
                  onBlur={() => {
                    const g = window.__phaserGame;
                    const s = g?.scene?.getScene?.("RoomScene");
                    if (s?.input?.keyboard) s.input.keyboard.enabled = true;
                  }}
                  className="text-center mb-5 min-w-0 box-border"
                />
              </>
            )}

            <div className="flex gap-3">
              <PixelButton
                onClick={() => setShowSwitchModal(false)}
                variant="ghost"
                className="flex-1">
                Cancel
              </PixelButton>
              {switchRoomType === 'private' && (
                <PixelButton
                  onClick={handleSwitchSubmit}
                  disabled={!joinCodeInput.trim()}
                  variant="action"
                  className="flex-1">
                  Join
                </PixelButton>
              )}
            </div>
          </PixelPanel>
        </div>
      )}

      {!isFullscreen && !hideBottomStrip && (
        <div
          className={`fixed left-0 right-0 bottom-0 ${isExtremeMobileNav ? "h-[52px]" : isUltraNarrowMobileNav ? "h-[58px]" : isVeryNarrowMobileNav ? "h-[64px]" : "h-[76px]"} sm:h-[76px] md:h-[88px] border-t-4 border-black z-[40] pointer-events-none`}
          style={{
            background: "#ffffff",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
          }}
        />
      )}

      {/* ── Bottom HUD — draggable: Video · Chat · Fullscreen ── */}
      {!hideBottomToolbar && (
        <div
          ref={barRef}
          className="bg-cloud border-4 border-ink shadow-neo"
          style={{
            position: "fixed",
            ...(isFullscreen
              ? {
                  bottom: 24,
                  left: "50%",
                  transform: "translateX(-50%)",
                }
              : posStyle),
            zIndex: isFullscreen ? 1051 : 1001,
            pointerEvents: "auto",
            display: "flex",
            alignItems: "center",
            gap: isExtremeMobileNav ? 2 : isUltraNarrowMobileNav ? 3 : isVeryNarrowMobileNav ? 4 : 6,
            padding: isExtremeMobileNav
              ? "3px 3px 3px 2px"
              : isUltraNarrowMobileNav
                ? "4px 4px 4px 2px"
                : isVeryNarrowMobileNav
                  ? "5px 5px 5px 3px"
                  : isMobileDevice
                    ? "6px 6px 6px 3px"
                    : "8px 8px 8px 4px",
            userSelect: "none",
          }}>
          {/* Drag grip */}
          {!isFullscreen && (
            <div
              onMouseDown={onGripDown}
              onTouchStart={onGripDown}
              title="Drag to move"
              className={`${isExtremeMobileNav ? "w-3.5 h-6" : isUltraNarrowMobileNav ? "w-4 h-6.5" : isVeryNarrowMobileNav ? "w-4.5 h-7" : "w-5 sm:w-6 h-8 sm:h-9"} flex items-center justify-center flex-shrink-0 border-r-2 border-ink mr-0.5 text-ink/30`}
              style={{
                cursor: dragging ? "grabbing" : "grab",
              }}>
              <GripHorizontal size={isExtremeMobileNav ? 10 : isUltraNarrowMobileNav ? 12 : isVeryNarrowMobileNav ? 14 : 16} />
            </div>
          )}

          <HudButton
            id="hud-video"
            icon={pipOpen ? <X size={bottomHudIconSize} /> : <Video size={bottomHudIconSize} />}
            label={pipOpen ? "Stop video call" : "Start video call"}
            active={pipOpen}
            onClick={onTogglePip}
            buttonSize={bottomHudButtonSize}
            iconSize={bottomHudIconSize}
            borderWidth={bottomHudBorderWidth}
          />
          <HudButton
            id="hud-chat"
            icon={<MessageSquare size={bottomHudIconSize} />}
            label="Chat"
            active={chatOpen}
            onClick={runAndReleaseButton(onToggleChat)}
            badge={unreadCount}
            buttonSize={bottomHudButtonSize}
            iconSize={bottomHudIconSize}
            borderWidth={bottomHudBorderWidth}
          />
          <div className={`${isExtremeMobileNav ? "w-[2px] h-5" : isUltraNarrowMobileNav ? "w-[2px] h-6" : isVeryNarrowMobileNav ? "w-[2px] h-7" : "w-[3px] h-8"} bg-ink mx-0.5`} />
          <HudButton
            id="hud-fullscreen"
            icon={
              isFullscreen ? <Minimize size={bottomHudIconSize} /> : <Maximize size={bottomHudIconSize} />
            }
            label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            onClick={toggleFullscreen}
            buttonSize={bottomHudButtonSize}
            iconSize={bottomHudIconSize}
            borderWidth={bottomHudBorderWidth}
          />
        </div>
      )}

      <FeedbackWidget />

      {/* Exit-intent feedback interceptor */}
      <ExitFeedbackModal
        isOpen={exitModalOpen}
        onConfirmExit={handleExitConfirm}
        onClose={() => {
          setExitModalOpen(false);
          setExitIntent(null);
          feedbackTriggeredRef.current = false;
        }}
      />
    </>
  );
}
