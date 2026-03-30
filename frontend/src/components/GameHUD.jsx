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
        <div
          style={{
            position: "absolute",
            top: -4,
            right: -4,
            background: "linear-gradient(135deg, #ef4444, #dc2626)",
            color: "#fff",
            borderRadius: "50%",
            width: 20,
            height: 20,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 11,
            fontWeight: 700,
            boxShadow: "0 0 10px rgba(239, 68, 68, 0.6)",
            border: "2px solid #0a0a14",
          }}>
          {badge > 99 ? "99+" : badge}
        </div>
      )}
    </button>
  );
}

function useDraggableBar(disabled = false) {
  const [pos, setPos] = useState({ bottom: 20, left: null, right: null });
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, elX: 0, elY: 0 });
  const barRef = useRef(null);

  const onGripDown = useCallback((e) => {
    if (disabled) return;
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
  }, [disabled]);

  useEffect(() => {
    if (disabled || !dragging) return;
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
  }, [disabled, dragging]);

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
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );
  const { barRef, posStyle, onGripDown, dragging } = useDraggableBar(isMobile);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  }

  function handleSwitchSubmit() {
    if (joinCodeInput.trim() && onChangeSpace) {
      onChangeSpace(joinCodeInput.trim());
      setShowSwitchModal(false);
      setJoinCodeInput("");
    }
  }

  const displayName = user?.name || user?.email?.split("@")[0] || "You";
  const topBarHeight = isMobile ? 56 : 48;
  const compactPill = {
    padding: isMobile ? "3px 6px" : "4px 8px",
    gap: isMobile ? 8 : 12,
  };

  return (
    <>
      {/* ── Top bar ─────────────────────────────────────────── */}
      <div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: topBarHeight,
          background: "rgba(10, 10, 20, 0.82)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
          display: "flex",
          alignItems: "center",
          justifyContent: isMobile ? "flex-start" : "space-between",
          gap: isMobile ? 10 : 16,
          padding: isMobile
            ? "0 max(10px, env(safe-area-inset-left)) 0 max(10px, env(safe-area-inset-right))"
            : "0 20px",
          zIndex: 1001,
          pointerEvents: "auto",
          overflowX: isMobile ? "auto" : "visible",
          overflowY: "hidden",
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}>
        {/* Left: room name */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: isMobile ? 8 : 10,
            minWidth: isMobile ? "auto" : 120,
            flex: "0 0 auto",
          }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "#22c55e",
              boxShadow: "0 0 6px #22c55e",
              flexShrink: 0,
            }}
          />
          <span
            className="pixel-font"
            style={{
              fontSize: isMobile ? 7 : 8,
              color: "#c4c4d4",
              letterSpacing: "1px",
              whiteSpace: "nowrap",
            }}>
            {roomName || "Your Space"}
          </span>
        </div>

        {/* Center: space code controls */}
        {spaceCode && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: isMobile ? 6 : 8,
              flex: "0 0 auto",
            }}>
            <span
              style={{
                color: "#6b7280",
                fontSize: isMobile ? 10 : 11,
                fontWeight: 500,
                whiteSpace: "nowrap",
              }}>
              Space Code:
            </span>
            <input
              readOnly
              value={spaceCode}
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 8,
                color: "#e8e8f0",
                fontSize: isMobile ? 11 : 12,
                fontWeight: 600,
                padding: isMobile ? "5px 10px" : "5px 12px",
                width: isMobile ? 110 : 140,
                textAlign: "center",
                outline: "none",
                fontFamily: "Inter, monospace",
                letterSpacing: "1px",
                flexShrink: 0,
              }}
            />
            <button
              onClick={onCopyInvite}
              id="copy-invite-btn"
              style={{
                background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                padding: isMobile ? "5px 10px" : "5px 14px",
                fontSize: isMobile ? 11 : 12,
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
                display: "flex",
                alignItems: "center",
                gap: isMobile ? 4 : 6,
              }}>
              <Copy size={isMobile ? 13 : 14} />
              {isMobile ? "Copy" : "Copy Code"}
            </button>
            <button
              onClick={onShareInviteLink}
              style={{
                background: "rgba(255,255,255,0.1)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: 8,
                padding: isMobile ? "5px 10px" : "5px 14px",
                fontSize: isMobile ? 11 : 12,
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
                display: "flex",
                alignItems: "center",
                gap: isMobile ? 4 : 6,
              }}>
              <Share2 size={isMobile ? 13 : 14} />
              {isMobile ? "Share" : "Share via link"}
            </button>
            {!isMobile && (
              <div
                style={{
                  width: 1,
                  height: 20,
                  background: "rgba(255,255,255,0.1)",
                  margin: "0 4px",
                }}
              />
            )}
            <button
              onClick={() => setShowSwitchModal(true)}
              style={{
                background: "rgba(255,255,255,0.1)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: 8,
                padding: isMobile ? "5px 10px" : "5px 14px",
                fontSize: isMobile ? 11 : 12,
                fontWeight: 600,
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.2s",
                display: "flex",
                alignItems: "center",
                gap: isMobile ? 4 : 6,
              }}>
              <ArrowRightLeft size={isMobile ? 13 : 14} />
              {isMobile ? "Switch" : "Switch Space"}
            </button>
          </div>
        )}

        {/* Right: Settings + Profile */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: isMobile ? 8 : 12,
            minWidth: isMobile ? "auto" : 120,
            justifyContent: "flex-end",
            flex: "0 0 auto",
          }}>
          {/* Two-User Profile Pill */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              background: "rgba(20, 20, 30, 0.7)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 24,
              ...compactPill,
              boxShadow: "inset 0 1px 4px rgba(0,0,0,0.5)",
              cursor: "default",
              flexShrink: 0,
            }}>
            {/* User 1 (Local) */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ position: "relative" }}>
                <div
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #7c3aed, #14b8a6)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#fff",
                    flexShrink: 0,
                  }}>
                  {displayName[0]?.toUpperCase()}
                </div>
                {/* Status Dot (Local always online) */}
                <div
                  style={{
                    position: "absolute",
                    bottom: -2,
                    right: -2,
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#22c55e",
                    border: "2px solid #14141e",
                  }}
                />
              </div>
              <span
                style={{
                  color: "#fff",
                  fontSize: isMobile ? 11 : 12,
                  fontWeight: 500,
                  maxWidth: isMobile ? 56 : 70,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}>
                {displayName}
              </span>
            </div>

            {/* Divider */}
            <div
              style={{
                width: 1,
                height: 16,
                background: "rgba(255,255,255,0.15)",
              }}
            />

            {/* User 2 (Partner) */}
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <div style={{ position: "relative" }}>
                <div
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    background: partner
                      ? "linear-gradient(135deg, #ec4899, #f43f5e)"
                      : "rgba(255,255,255,0.1)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#fff",
                    flexShrink: 0,
                  }}>
                  {partner
                    ? (partner.name || partner.email)?.[0]?.toUpperCase()
                    : "?"}
                </div>
                {/* Status Dot (Partner) */}
                <div
                  style={{
                    position: "absolute",
                    bottom: -2,
                    right: -2,
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: partnerOnline
                      ? "#22c55e"
                      : "rgba(255,255,255,0.45)",
                    border: "2px solid #14141e",
                  }}
                />
              </div>
              <span
                style={{
                  color: partner ? "#fff" : "rgba(255,255,255,0.4)",
                  fontSize: isMobile ? 11 : 12,
                  fontWeight: 500,
                  maxWidth: isMobile ? 56 : 70,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}>
                {partner
                  ? partner.name || partner.email?.split("@")[0] || "Partner"
                  : "Waiting"}
              </span>
            </div>
          </div>

          <button
            onClick={onOpenSettings}
            title="Settings"
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 8,
              color: "#c4c4d4",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: isMobile ? 30 : 32,
              height: isMobile ? 30 : 32,
              cursor: "pointer",
              transition: "background 0.2s",
              flexShrink: 0,
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.background = "rgba(124,58,237,0.3)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.background = "rgba(255,255,255,0.08)")
            }>
            <Settings size={isMobile ? 14 : 15} />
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
              width: isMobile ? 30 : 32,
              height: isMobile ? 30 : 32,
              cursor: "pointer",
              transition: "background 0.2s",
              flexShrink: 0,
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.background = "rgba(239,68,68,0.3)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.background = "rgba(239,68,68,0.12)")
            }>
            <LogOut size={isMobile ? 14 : 15} />
          </button>
        </div>
      </div>

      {/* ── Switch Space Modal ───────────────────────────────── */}
      {showSwitchModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1050,
            background: "rgba(0,0,0,0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}>
          <div
            className="glass-card purple-glow"
            style={{
              width: isMobile ? "calc(100vw - 24px)" : 380,
              maxWidth: 380,
              padding: isMobile ? 20 : 30,
              textAlign: "center",
              maxHeight: "min(520px, calc(100dvh - 32px))",
              overflowY: "auto",
            }}>
            <h3
              style={{
                color: "#fff",
                fontSize: 18,
                marginBottom: 10,
                fontWeight: 600,
              }}>
              Switch Space
            </h3>
            <p style={{ color: "#9ca3af", fontSize: 13, marginBottom: 20 }}>
              Enter the Space Code for the room you want to join.
            </p>
            <input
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
              style={{
                width: "100%",
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10,
                padding: "12px 16px",
                color: "#e8e8f0",
                fontSize: 14,
                outline: "none",
                fontFamily: "Inter, monospace",
                textAlign: "center",
                marginBottom: 20,
              }}
            />
            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={() => setShowSwitchModal(false)}
                style={{
                  flex: 1,
                  background: "transparent",
                  color: "#9ca3af",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 10,
                  padding: "10px 0",
                  cursor: "pointer",
                  fontWeight: 500,
                }}>
                Cancel
              </button>
              <button
                onClick={handleSwitchSubmit}
                disabled={!joinCodeInput.trim()}
                style={{
                  flex: 1,
                  background: joinCodeInput.trim()
                    ? "#7c3aed"
                    : "rgba(124,58,237,0.4)",
                  color: "#fff",
                  border: "none",
                  borderRadius: 10,
                  padding: "10px 0",
                  cursor: joinCodeInput.trim() ? "pointer" : "not-allowed",
                  fontWeight: 600,
                }}>
                Join
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Bottom HUD — draggable: Mic · Video · Chat · Fullscreen ── */}
      <div
        ref={barRef}
        style={{
          position: "fixed",
          ...(isMobile
            ? {
                left: "50%",
                transform: "translateX(-50%)",
                bottom: "max(env(safe-area-inset-bottom), 12px)",
              }
            : posStyle),
          zIndex: 1001,
          pointerEvents: "auto",
          display: "flex",
          alignItems: "center",
          gap: isMobile ? 8 : 6,
          background: "rgba(10, 10, 22, 0.88)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: isMobile ? 20 : 16,
          padding: isMobile ? "8px 10px" : "10px 10px 10px 6px",
          boxShadow:
            "0 8px 40px rgba(0,0,0,0.6), 0 0 0 1px rgba(124,58,237,0.15)",
          userSelect: "none",
          maxWidth: isMobile ? "calc(100vw - 20px)" : "none",
        }}>
        {/* Drag grip */}
        {!isMobile && (
          <div
            onMouseDown={onGripDown}
            onTouchStart={onGripDown}
            title="Drag to move"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 24,
              height: 36,
              cursor: dragging ? "grabbing" : "grab",
              color: "rgba(255,255,255,0.25)",
              flexShrink: 0,
              borderRight: "1px solid rgba(255,255,255,0.08)",
              marginRight: 2,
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
        <div
          style={{
            width: 1,
            height: 32,
            background: "rgba(255,255,255,0.1)",
            margin: "0 2px",
          }}
        />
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
