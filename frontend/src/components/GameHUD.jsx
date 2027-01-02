import { useState, useEffect, useRef, useCallback } from "react";
import { useAuthStore } from "../store/authStore";
import {
  Maximize, Minimize, X, Settings, Copy, ArrowRightLeft, Video, MessageCircle,
  GripHorizontal, Share2, Heart, LogOut, Map, Users, LockKeyhole,
} from "lucide-react";
import FeedbackWidget from "./FeedbackWidget";
import SupportPayment from "./SupportPayment";
import "./PrivateRoom.css";

function Tool({ id, label, text, icon: Icon, active, onClick, count }) {
  return (
    <button type="button" id={id} aria-label={label} title={label}
      className={active ? "is-on" : ""} onClick={onClick}>
      <Icon size={20} />
      <span>{text}</span>
      {count > 0 && <b>{count > 99 ? "99+" : count}</b>}
    </button>
  );
}

function useDraggableBar(isListenTogetherOpen = false) {
  const [pos, setPos] = useState({ left: null, top: null });
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, elX: 0, elY: 0 });
  const barRef = useRef(null);

  useEffect(() => {
    if (isListenTogetherOpen && window.innerWidth > 850) {
      const toolbarWidth = barRef.current?.offsetWidth || 180;
      const musicPanelWidth = Math.min(window.innerWidth * 0.96, 620);
      const nextLeft = Math.min(
        window.innerWidth - toolbarWidth - 16,
        window.innerWidth / 2 + musicPanelWidth / 2 - 190,
      );

      setPos((prev) => ({
        ...prev,
        left: Math.max(16, nextLeft),
        top: window.innerHeight - 80,
        bottom: null,
        right: null,
      }));
    } else {
      setPos((prev) => ({
        ...prev,
        left: null,
        top: window.innerHeight - 80,
        bottom: null,
        right: null,
      }));
    }
  }, [isListenTogetherOpen]);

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
      const newTop = Math.max(72, startRef.current.elY + dy);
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
  const posStyle = pos.left == null
    ? { left: "var(--tools-center)", bottom: "calc(var(--tools-bottom) + env(safe-area-inset-bottom, 0px))", transform: "translateX(-50%)" }
    : { left: pos.left, top: pos.top };

  useEffect(() => {
    const reset = () => setPos({ left: null, top: null });
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);

  return { barRef, posStyle, onGripDown, dragging };
}

function SwitchRoom({ close, join }) {
  const dialog = useRef(null);
  const [code, setCode] = useState("");
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={dialog} className="switch-room" aria-labelledby="switch-title"
      onCancel={close} onKeyDown={event => event.stopPropagation()}>
      <h2 id="switch-title">Switch rooms</h2>
      <p>Enter the code for the room you want to join.</p>
      <form onSubmit={event => {
        event.preventDefault();
        if (!code.trim()) return;
        join(code.trim());
        close();
      }}>
        <input autoFocus aria-label="Room code" placeholder="Room code" value={code}
          onChange={event => setCode(event.target.value)} />
        <div>
          <button type="button" onClick={close}>Cancel</button>
          <button className="room-primary" disabled={!code.trim()}>Join room</button>
        </div>
      </form>
    </dialog>
  );
}

export default function GameHUD({
  character, spaceCode, partner, partnerOnline, onCopyInvite, onShareInviteLink,
  onChangeSpace, onLeaveRoom, onOpenSettings, pipOpen, onTogglePip, chatOpen,
  onToggleChat, unreadCount, isListenTogetherOpen, hideBottomToolbar, hideBottomStrip,
  onGuide, switching, setSwitching,
}) {
  const name = useAuthStore(s => s.user?.name) || character?.name || "You";
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));
  const { barRef, posStyle, onGripDown, dragging } = useDraggableBar(isListenTogetherOpen);
  const guest = partner?.name || (partnerOnline ? "Guest" : "Waiting");
  const status = partnerOnline ? guest + " is here" : partner?.name ? guest + " is offline" : "Waiting for a guest";

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  return (
    <>
      {!fullscreen && (
        <header className="room-header">
          <div className="room-title">
            <Heart size={24} fill="currentColor" />
            <strong>Private room</strong>
          </div>
          <div className="room-people" title={status}>
            <span>{name[0].toUpperCase()}</span>
            <span className={partnerOnline ? "present" : ""}>{partner || partnerOnline ? guest[0].toUpperCase() : <Users size={16} />}</span>
            <div><strong>{name.split(" ")[0]}{partnerOnline && " & " + guest.split(" ")[0]}</strong><small>{status}</small></div>
          </div>
          <nav aria-label="Room controls">
            {spaceCode && <>
              <button id="copy-invite-btn" onClick={onCopyInvite} title="Room code" aria-label="Room code">
                <Copy size={16} /><span>{spaceCode}</span>
              </button>
              <button id="share-invite-link-btn" className="room-primary" onClick={onShareInviteLink} aria-label="Invite someone">
                <Share2 size={16} /><span>Invite</span>
              </button>
            </>}
            <button title="Switch rooms" aria-label="Switch rooms" onClick={() => setSwitching(true)}><ArrowRightLeft size={18} /></button>
            <button title="Settings" aria-label="Settings" onClick={onOpenSettings}><Settings size={19} /></button>
            <button title="Leave room" aria-label="Leave room" className="room-leave" onClick={() => onLeaveRoom()}><LogOut size={18} /><span>Leave</span></button>
          </nav>
        </header>
      )}
      {switching && <SwitchRoom close={() => setSwitching(false)} join={onChangeSpace} />}

      {!fullscreen && !hideBottomStrip && (
        <footer className="room-footer">
          <div><LockKeyhole size={16} /> Just for two</div>
          <div className="room-extras">
            <SupportPayment inline chatOpen={chatOpen} />
            <FeedbackWidget inline />
          </div>
        </footer>
      )}
      {!hideBottomToolbar && (
        <nav className="room-tools" aria-label="Together tools" ref={barRef}
          style={fullscreen ? { bottom: 18, left: "50%", transform: "translateX(-50%)" } : posStyle}>
          {!fullscreen && <div className="room-grip" title="Drag to move" onMouseDown={onGripDown}
            onTouchStart={onGripDown} style={{ cursor: dragging ? "grabbing" : "grab" }}>
            <GripHorizontal size={16} />
          </div>}
          <Tool id="hud-guide" icon={Map} text="Explore" label="Explore the room" onClick={onGuide} />
          <Tool id="hud-video" icon={pipOpen ? X : Video} text={pipOpen ? "End call" : "Video"}
            label={pipOpen ? "Stop video call" : "Start video call"} active={pipOpen} onClick={onTogglePip} />
          <Tool id="hud-chat" icon={MessageCircle} text="Chat" label="Chat" count={unreadCount} active={chatOpen} onClick={onToggleChat} />
          {document.fullscreenEnabled && <Tool id="hud-fullscreen" icon={fullscreen ? Minimize : Maximize}
            text={fullscreen ? "Restore" : "Expand"} label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            onClick={() => (fullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})} />}
        </nav>
      )}
    </>
  );
}
