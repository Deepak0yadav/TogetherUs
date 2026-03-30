import { useState, useEffect, useRef, useCallback } from "react";
import { useAuthStore } from "../store/authStore";
import {
  Mic,
  MicOff,
  Maximize,
  Minimize,
  Settings,
  LogOut,
  Copy,
  ArrowRightLeft,
  Video,
  MessageSquare,
  GripHorizontal,
  Share2,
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

function useDraggableBar() {
  const [pos, setPos] = useState({ bottom: 20, left: null, right: null });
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
  micOn,
  onToggleMic,
  onOpenSettings,
  pipOpen,
  onTogglePip,
  chatOpen,
  onToggleChat,
  unreadCount = 0,
}) {
  const user = useAuthStore((s) => s.user);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const { barRef, posStyle, onGripDown, dragging } = useDraggableBar();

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

  function handleSwitchSubmit() {
    if (joinCodeInput.trim() && onChangeSpace) {
      onChangeSpace(joinCodeInput.trim());
      setShowSwitchModal(false);
      setJoinCodeInput("");
    }
  }

  const displayName = user?.name || user?.email?.split("@")[0] || "You";

  return (
    <>
      {/* ── Top bar ─────────────────────────────────────────── */}
      {!isFullscreen && (
        <div className="fixed top-0 left-0 right-0 h-10 bg-cloud border-b-4 border-ink flex items-center justify-between px-3 md:px-4 z-[1001] pointer-events-auto box-border">
        {/* Left: room name */}
        <div className="flex items-center gap-1.5 min-w-[96px]">
          <span className="w-2 h-2 bg-grass border-2 border-ink flex-shrink-0" />
          <span className="font-pixel text-[7px] md:text-[8px] text-ink tracking-wide">
            {roomName || "Your Space"}
          </span>
        </div>

        {/* Center: space code controls */}
        {spaceCode && (
          <div className="flex items-center gap-1.5 md:gap-2">
            <span className="font-pixel text-[9px] md:text-[10px] text-ink/70">
              Space Code:
            </span>
            <input
              readOnly
              value={spaceCode}
              className="h-8 bg-sky/20 border-2 border-ink text-ink text-[9px] md:text-[10px] font-bold px-2 py-1 w-[110px] md:w-[130px] text-center outline-none font-pixel tracking-wider"
            />
            <PixelButton
              onClick={onCopyInvite}
              id="copy-invite-btn"
              style={{
                background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: "5px 14px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}>
              <Copy size={14} /> Copy Code
            </button>
            <button
              onClick={onShareInviteLink}
              style={{
                background: "rgba(255,255,255,0.1)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: 8,
                padding: "5px 14px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}>
              <Share2 size={14} /> Share via link
            </button>
            <div
              style={{
                width: 1,
                height: 20,
                background: "rgba(255,255,255,0.1)",
                margin: "0 4px",
              }}
            />
            <button
              onClick={() => setShowSwitchModal(true)}
              variant="secondary"
              className="h-8 text-[9px] md:text-[10px] px-2 md:px-3 py-1 shadow-neo-sm"
            >
              <ArrowRightLeft size={12} /> Switch
            </PixelButton>
          </div>
        )}

        {/* Right: Settings + Profile */}
        <div className="flex items-center gap-2 min-w-[96px] justify-end">
          {/* Two-User Profile Pill */}
          <div className="hidden md:flex items-center bg-sky/20 border-2 border-ink px-2 py-1 gap-2 cursor-default">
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
            onClick={onOpenSettings}
            title="Settings"
            className="bg-cloud border-2 border-ink text-ink flex items-center justify-center w-7 h-7 md:w-8 md:h-8 cursor-pointer hover:bg-sunny active:translate-y-0.5 active:shadow-none shadow-neo-sm transition-none"
          >
            <Settings size={15} />
          </button>

          <button
            onClick={onLeaveRoom}
            title="Leave room"
            style={{
              background: "rgba(239,68,68,0.12)",
              border: "1px solid rgba(239,68,68,0.25)",
              borderRadius: 8,
              color: "#f87171",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              height: 32,
              cursor: "pointer",
              transition: "background 0.2s",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.background = "rgba(239,68,68,0.3)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.background = "rgba(239,68,68,0.12)")
            }>
            <LogOut size={15} />
          </button>
        </div>
        </div>
      )}

      {/* ── Switch Space Modal ───────────────────────────────── */}
      {showSwitchModal && (
        <div className="fixed inset-0 z-[1050] bg-ink/60 flex items-center justify-center">
          <PixelPanel className="w-[380px] p-8 text-center">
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

      {/* ── Bottom HUD — draggable: Mic · Video · Chat · Fullscreen ── */}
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
          gap: 6,
          padding: "8px 8px 8px 4px",
          userSelect: "none",
        }}>
        {/* Drag grip */}
        {!isFullscreen && (
          <div
            onMouseDown={onGripDown}
            onTouchStart={onGripDown}
            title="Drag to move"
            className="flex items-center justify-center w-6 h-9 flex-shrink-0 border-r-2 border-ink mr-0.5 text-ink/30"
            style={{
              cursor: dragging ? "grabbing" : "grab",
            }}>
            <GripHorizontal size={16} />
          </div>
        )}

        <HudButton
          id="hud-mic"
          icon={micOn ? <Mic size={20} /> : <MicOff size={20} />}
          label={micOn ? "Mute mic" : "Unmute mic"}
          active={micOn}
          danger={!micOn}
          onClick={onToggleMic}
        />
        <HudButton
          id="hud-video"
          icon={<Video size={20} />}
          label={pipOpen ? "Stop video call" : "Start video call"}
          active={pipOpen}
          onClick={onTogglePip}
        />
        <HudButton
          id="hud-chat"
          icon={<MessageSquare size={20} />}
          label="Chat"
          active={chatOpen}
          onClick={onToggleChat}
          badge={unreadCount}
        />
        <div className="w-[3px] h-8 bg-ink mx-0.5" />
        <HudButton
          id="hud-fullscreen"
          icon={isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
          label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          onClick={toggleFullscreen}
        />
      </div>
    </>
  );
}
