import { useState, useEffect, useRef, useCallback } from "react";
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
  Tv,
  BookOpen,
  Headphones,
  MonitorSmartphone,
  CircleHelp,
} from "lucide-react";
import {
  PixelButton,
  PixelInput,
  PixelPanel,
  PixelBadge,
} from "./PixelUIComponents";

function HudButton({ icon, label, active, danger, onClick, id, badge }) {
  return (
    <button
      id={id}
      onClick={onClick}
      className={`hud-btn${active ? " active" : ""}${danger ? " danger" : ""}`}
      title={label}
      aria-label={label}
      style={{ position: "relative" }}>
      <span className="tooltip">{label}</span>
      <span style={{ fontSize: 20, lineHeight: 1 }}>{icon}</span>
      {Number.isInteger(badge) && badge > 0 && (
        <div className="absolute -top-1 -right-1 bg-alert text-cloud border-2 border-ink w-5 h-5 flex items-center justify-center text-[10px] font-bold font-pixel shadow-neo-sm">
          {badge > 99 ? "99+" : badge}
        </div>
      )}
    </button>
  );
}

const topIconButtonClass =
  "bg-cloud border-2 border-ink text-ink flex items-center justify-center w-6 h-6 md:w-7 md:h-7 text-sm cursor-pointer hover:bg-sunny active:translate-y-0.5 active:shadow-none shadow-neo-sm transition-none shrink-0";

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
  const posStyle =
    pos.left != null
      ? { left: pos.left, top: pos.top }
      : { bottom: pos.bottom, left: "50%", transform: "translateX(-50%)" };

  return { barRef, posStyle, onGripDown, dragging };
}

export default function GameHUD({
  spaceCode,
  roomName,
  partner,
  partnerOnline,
  onCopyInvite,
  onShareInviteLink,
  onChangeSpace,
  onLeaveRoom,
  onLogout,
  onOpenAbout,
  onOpenSettings,
  pipOpen,
  onTogglePip,
  chatOpen,
  onToggleChat,
  unreadCount = 0,
  hideBottomToolbar = false,
  hideBottomStrip = false,
  mobileContextAction = null,
  onOpenWatch,
  onOpenStudy,
  onOpenMusic,
  onOpenGames,
}) {
  const user = useAuthStore((s) => s.user);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const { barRef, posStyle, onGripDown, dragging } = useDraggableBar();

  function emitFullscreenFallbackState(enabled) {
    document.body.dataset.togetherFullscreenFallback = enabled ? "true" : "false";
    document.body.style.overflow = enabled ? "hidden" : "";
    window.dispatchEvent(
      new CustomEvent("together:fullscreen-fallback", {
        detail: { enabled },
      }),
    );
  }

  function getFullscreenElement() {
    return (
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      (document.body.dataset.togetherFullscreenFallback === "true"
        ? document.body
        : null)
    );
  }

  function toggleFullscreen() {
    const fullscreenElement =
      getFullscreenElement();

    if (!fullscreenElement) {
      const root =
        document.getElementById("root") ||
        document.documentElement ||
        document.body;
      const requestFullscreen =
        root.requestFullscreen ||
        root.webkitRequestFullscreen ||
        root.mozRequestFullScreen ||
        root.msRequestFullscreen;

      if (!requestFullscreen) {
        emitFullscreenFallbackState(true);
        setIsFullscreen(true);
        return;
      }

      requestFullscreen.call(root).catch?.(() => {
        emitFullscreenFallbackState(true);
        setIsFullscreen(true);
      });
      return;
    }

    if (document.body.dataset.togetherFullscreenFallback === "true") {
      emitFullscreenFallbackState(false);
      setIsFullscreen(false);
      return;
    }

    const exitFullscreen =
      document.exitFullscreen ||
      document.webkitExitFullscreen ||
      document.mozCancelFullScreen ||
      document.msExitFullscreen;

    if (!exitFullscreen) {
      emitFullscreenFallbackState(false);
      setIsFullscreen(false);
      return;
    }

    exitFullscreen.call(document).catch?.(() => {
      emitFullscreenFallbackState(false);
      setIsFullscreen(false);
    });
  }

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(
        Boolean(getFullscreenElement()),
      );
    };
    const onFullscreenFallback = (event) => {
      setIsFullscreen(Boolean(event.detail?.enabled));
    };
    const onResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    document.addEventListener("mozfullscreenchange", onFullscreenChange);
    document.addEventListener("MSFullscreenChange", onFullscreenChange);
    window.addEventListener("together:fullscreen-fallback", onFullscreenFallback);
    window.addEventListener("resize", onResize);
    onFullscreenChange();
    onResize();
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      document.removeEventListener("mozfullscreenchange", onFullscreenChange);
      document.removeEventListener("MSFullscreenChange", onFullscreenChange);
      window.removeEventListener(
        "together:fullscreen-fallback",
        onFullscreenFallback,
      );
      window.removeEventListener("resize", onResize);
    };
  }, []);

  function handleSwitchSubmit() {
    if (joinCodeInput.trim() && onChangeSpace) {
      onChangeSpace(joinCodeInput.trim());
      setShowSwitchModal(false);
      setJoinCodeInput("");
    }
  }

  const displayName = user?.name || user?.email?.split("@")[0] || "You";
  const handleMobileContextAction = () => {
    switch (mobileContextAction?.feature) {
      case "watch":
        onOpenWatch?.();
        break;
      case "study":
        onOpenStudy?.();
        break;
      case "music":
        onOpenMusic?.();
        break;
      case "garden-call":
        onTogglePip?.();
        break;
      case "games":
        window.alert?.("Switch to PC to play games.");
        break;
      default:
        break;
    }
  };

  const getMobileContextIcon = () => {
    switch (mobileContextAction?.feature) {
      case "watch":
        return <Tv size={12} />;
      case "study":
        return <BookOpen size={12} />;
      case "music":
        return <Headphones size={12} />;
      case "games":
        return <MonitorSmartphone size={12} />;
      case "garden-call":
      default:
        return <Video size={12} />;
    }
  };

  return (
    <>
      {/* ── Top bar ─────────────────────────────────────────── */}
      {!isFullscreen && (
        <div className="fixed top-0 left-0 right-0 min-h-12 bg-cloud border-b-4 border-ink flex items-center justify-between gap-2 px-2 md:px-4 py-1 z-[1001] pointer-events-auto box-border mobile-safe-x overflow-hidden">
        {/* Left: room name */}
        <div className="flex items-center gap-1 min-w-0 flex-[0_1_92px] md:flex-[0_1_140px]">
          <span className="w-2 h-2 bg-grass border-2 border-ink flex-shrink-0" />
          <span className="font-pixel text-[6px] md:text-[8px] text-ink tracking-wide truncate">
            {roomName || "Your Space"}
          </span>
        </div>

        {/* Center: space code controls */}
        {spaceCode && (
          <div className="flex items-center justify-center gap-1 md:gap-1.5 min-w-0 flex-1 overflow-hidden">
            {isMobile ? (
              <>
                <button
                  onClick={onCopyInvite}
                  className="h-6 min-w-0 max-w-[88px] bg-sky/20 border-2 border-ink text-ink text-[7px] font-bold px-1.5 py-0 text-center outline-none font-pixel tracking-wider truncate shrink"
                  title={spaceCode}
                >
                  {spaceCode}
                </button>
                <button
                  onClick={onShareInviteLink}
                  title="Share invite link"
                  className={topIconButtonClass}
                >
                  <Share2 size={11} />
                </button>
              </>
            ) : (
              <>
            <span className="font-pixel text-[8px] md:text-[10px] text-ink/70 shrink-0">
              Space Code:
            </span>
            <input
              readOnly
              value={spaceCode}
              className="h-6 md:h-7 bg-sky/20 border-2 border-ink text-ink text-[7px] md:text-[9px] font-bold px-1.5 py-0.5 w-[92px] md:w-auto md:min-w-fit text-center outline-none font-pixel tracking-wider min-w-0"
            />
            <PixelButton
              onClick={onCopyInvite}
              id="copy-invite-btn"
              variant="action"
              className="h-6 md:h-7 text-[7px] md:text-[9px] px-1.5 md:px-2.5 py-0 shadow-neo-sm shrink-0"
            >
              <Copy size={11} /> Copy
            </PixelButton>
            <PixelButton
              onClick={onShareInviteLink}
              id="share-invite-link-btn"
              variant="primary"
              className="h-6 md:h-7 text-[7px] md:text-[9px] px-1.5 md:px-2.5 py-0 shadow-neo-sm shrink-0"
            >
              <Share2 size={11} /> Invite Link
            </PixelButton>
              </>
            )}
            <div className="w-[2px] h-4 bg-ink mx-0.5 shrink-0" />
            <PixelButton
              onClick={() => setShowSwitchModal(true)}
              variant="secondary"
              className={`h-6 md:h-7 text-[7px] md:text-[9px] py-0 shadow-neo-sm shrink-0 ${
                isMobile ? "px-1.5" : "px-1.5 md:px-2.5"
              }`}
            >
              <ArrowRightLeft size={11} /> {!isMobile && "Switch"}
            </PixelButton>
          </div>
        )}

        {/* Right: About + Settings + Profile */}
        <div className="flex items-center gap-1 md:gap-2 min-w-fit justify-end flex-[0_0_auto] shrink-0">
          {/* Two-User Profile Pill */}
          <div className="hidden lg:flex items-center bg-sky/20 border-2 border-ink px-2 py-1 gap-2 cursor-default min-w-0">
            {/* User 1 (Local) */}
            <div className="flex items-center gap-1">
              <div className="relative">
                <div className="w-6 h-6 bg-action border-2 border-ink flex items-center justify-center text-[10px] font-bold text-cloud flex-shrink-0 font-pixel">
                  {displayName[0]?.toUpperCase()}
                </div>
                {/* Status Dot (Local always online) */}
                <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 bg-grass border border-ink" />
              </div>
              <span className="text-ink text-xs font-bold max-w-[70px] overflow-hidden text-ellipsis whitespace-nowrap font-sans">
                {displayName}
              </span>
            </div>

            {/* Divider */}
            <div className="w-[2px] h-4 bg-ink" />

            {/* User 2 (Partner) */}
            <div className="flex items-center gap-1">
              <div className="relative">
                <div
                  className={`w-6 h-6 border-2 border-ink flex items-center justify-center text-[10px] font-bold text-cloud flex-shrink-0 font-pixel ${
                    partner ? "bg-alert" : "bg-ink/20"
                  }`}
                >
                  {partner
                    ? (partner.name || partner.email)?.[0]?.toUpperCase()
                    : "?"}
                </div>
                {/* Status Dot (Partner) */}
                <div
                  className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 border border-ink ${
                    partnerOnline ? "bg-grass" : "bg-ink/30"
                  }`}
                />
              </div>
              <span
                className={`text-xs font-bold max-w-[70px] overflow-hidden text-ellipsis whitespace-nowrap font-sans ${
                  partner ? "text-ink" : "text-ink/40"
                }`}
              >
                {partner
                  ? partner.name || partner.email?.split("@")[0] || "Partner"
                  : "Waiting"}
              </span>
            </div>
          </div>

          <button
            onClick={onOpenAbout}
            title="About Us"
            className={topIconButtonClass}
          >
            <CircleHelp size={11} />
          </button>

          <button
            onClick={onOpenSettings}
            title="Settings"
            className={topIconButtonClass}
          >
            <Settings size={11} />
          </button>

          <PixelButton
            onClick={onLeaveRoom}
            title="Leave room"
            variant="danger"
            className="!px-0 !py-0 w-6 h-6 md:w-8 md:h-8 shadow-neo-sm flex items-center justify-center p-0 shrink-0"
          >
            <X size={14} strokeWidth={3} className="text-cloud md:w-[17px] md:h-[17px]" />
          </PixelButton>

          <PixelButton
            onClick={onLogout}
            title="Logout"
            variant="secondary"
            className="!px-0 !py-0 w-6 h-6 md:w-8 md:h-8 shadow-neo-sm flex items-center justify-center p-0 hidden sm:inline-flex shrink-0"
          >
            <LogOut size={14} strokeWidth={3} className="text-ink md:w-[17px] md:h-[17px]" />
          </PixelButton>
        </div>
        </div>
      )}

      {/* ── Switch Space Modal ───────────────────────────────── */}
      {showSwitchModal && (
        <div className="fixed inset-0 z-[1050] bg-ink/60 flex items-center justify-center">
          <PixelPanel className="w-[min(380px,calc(100vw-24px))] p-5 md:p-8 text-center">
            <h3 className="font-pixel text-sm text-ink mb-3">
              Switch Space
            </h3>
            <p className="font-sans text-ink/60 text-sm mb-5">
              Enter the Space Code for the room you want to join.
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
              className="text-center mb-5"
            />
            <div className="flex gap-3">
              <PixelButton
                onClick={() => setShowSwitchModal(false)}
                variant="ghost"
                className="flex-1"
              >
                Cancel
              </PixelButton>
              <PixelButton
                onClick={handleSwitchSubmit}
                disabled={!joinCodeInput.trim()}
                variant="action"
                className="flex-1"
              >
                Join
              </PixelButton>
            </div>
          </PixelPanel>
        </div>
      )}

      {!isFullscreen && !hideBottomStrip && (
        <div className="fixed left-0 right-0 bottom-0 h-[76px] md:h-[88px] bg-white border-t-4 border-black z-[1000] pointer-events-none mobile-safe-bottom" />
      )}

      {!isFullscreen && !hideBottomStrip && isMobile && mobileContextAction && (
        <div
          className="fixed left-0 right-0 bottom-[84px] z-[1001] px-4 mobile-safe-x"
          style={{ pointerEvents: "auto" }}
        >
          <button
            onClick={handleMobileContextAction}
            className="mx-auto block min-w-[180px] border-[3px] border-ink bg-cloud/95 px-4 py-2 font-pixel text-[8px] text-ink shadow-neo-sm"
          >
            <span className="flex items-center justify-center gap-2">
              {getMobileContextIcon()}
              {mobileContextAction.label}
            </span>
          </button>
        </div>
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
          gap: isMobile ? 4 : 6,
          padding: isMobile ? "5px 6px" : "8px 8px 8px 4px",
          userSelect: "none",
          maxWidth: isMobile ? "calc(100vw - 16px)" : undefined,
        }}>
        {/* Drag grip */}
        {!isFullscreen && (
          <div
            onMouseDown={onGripDown}
            onTouchStart={(e) => {
              e.stopPropagation();
              onGripDown(e);
            }}
            title="Drag to move"
            className="flex items-center justify-center w-6 h-9 flex-shrink-0 border-r-2 border-ink mr-0.5 text-ink/30"
            style={{
              cursor: dragging ? "grabbing" : "grab",
            }}>
            <GripHorizontal size={16} />
          </div>
        )}

        <HudButton
          id="hud-video"
          icon={pipOpen ? <X size={isMobile ? 16 : 20} /> : <Video size={isMobile ? 16 : 20} />}
          label={pipOpen ? "Stop video call" : "Start video call"}
          active={pipOpen}
          onClick={onTogglePip}
        />
        <HudButton
          id="hud-chat"
          icon={<MessageSquare size={isMobile ? 16 : 20} />}
          label="Chat"
          active={chatOpen}
          onClick={onToggleChat}
          badge={unreadCount}
        />
        <div className="w-[3px] h-7 md:h-8 bg-ink mx-0.5 shrink-0" />
        <HudButton
          id="hud-fullscreen"
          icon={isFullscreen ? <Minimize size={isMobile ? 16 : 20} /> : <Maximize size={isMobile ? 16 : 20} />}
          label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          onClick={toggleFullscreen}
        />
      </div>
      )}
    </>
  );
}
