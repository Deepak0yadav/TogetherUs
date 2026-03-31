import { useEffect, useMemo, useRef, useState } from "react";

const BASE_RADIUS = 46;
const KNOB_RADIUS = 20;
const MAX_DRAG = 30;
const DEAD_ZONE = 7;
const DOUBLE_TAP_MS = 260;
const DOUBLE_TAP_DISTANCE = 28;

function ensureMobileControls() {
  const controls = window.__togetherMobileControls || {};
  controls.up = Boolean(controls.up);
  controls.down = Boolean(controls.down);
  controls.left = Boolean(controls.left);
  controls.right = Boolean(controls.right);
  controls.axisX = Number.isFinite(controls.axisX) ? controls.axisX : 0;
  controls.axisY = Number.isFinite(controls.axisY) ? controls.axisY : 0;
  controls.active = Boolean(controls.active);
  window.__togetherMobileControls = controls;
  return controls;
}

function findTouchById(touches, id) {
  return Array.from(touches || []).find((touch) => touch.identifier === id) || null;
}

function getGameRect() {
  const canvas = window.__phaserGame?.canvas;
  if (canvas?.getBoundingClientRect) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return rect;
  }

  const container = document.getElementById("phaser-container");
  if (container?.getBoundingClientRect) {
    const rect = container.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return rect;
  }

  return null;
}

export default function MobileGameControls({ visible, disabled }) {
  const controls = useMemo(() => ensureMobileControls(), []);
  const activeTouchIdRef = useRef(null);
  const originRef = useRef({ clientX: 0, clientY: 0 });
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });
  const [joystick, setJoystick] = useState(null);

  const clearInput = () => {
    controls.up = false;
    controls.down = false;
    controls.left = false;
    controls.right = false;
    controls.axisX = 0;
    controls.axisY = 0;
    controls.active = false;
  };

  const hideJoystick = () => {
    activeTouchIdRef.current = null;
    clearInput();
    setJoystick(null);
  };

  const setVector = (axisX, axisY) => {
    controls.axisX = axisX;
    controls.axisY = axisY;
    controls.left = axisX < -0.24;
    controls.right = axisX > 0.24;
    controls.up = axisY < -0.24;
    controls.down = axisY > 0.24;
    controls.active =
      controls.left ||
      controls.right ||
      controls.up ||
      controls.down ||
      Math.abs(axisX) > 0.01 ||
      Math.abs(axisY) > 0.01;
  };

  const beginJoystick = (touch) => {
    if (disabled || activeTouchIdRef.current !== null) return false;

    const rect = getGameRect();
    if (!rect) return false;

    const insideMap =
      touch.clientX >= rect.left &&
      touch.clientX <= rect.right &&
      touch.clientY >= rect.top &&
      touch.clientY <= rect.bottom;

    if (!insideMap) return false;

    const now = Date.now();
    const tapDistance = Math.hypot(
      touch.clientX - lastTapRef.current.x,
      touch.clientY - lastTapRef.current.y,
    );
    const isDoubleTap =
      now - lastTapRef.current.time <= DOUBLE_TAP_MS &&
      tapDistance <= DOUBLE_TAP_DISTANCE;

    lastTapRef.current = {
      time: now,
      x: touch.clientX,
      y: touch.clientY,
    };

    window.__togetherRoomSceneApi?.cancelTapMove?.();

    if (isDoubleTap) {
      hideJoystick();
      // double-tap => run to point
      window.__togetherRoomSceneApi?.moveToClientPoint?.(touch.clientX, touch.clientY, true);
      return true;
    }

    activeTouchIdRef.current = touch.identifier;
    originRef.current = {
      clientX: touch.clientX,
      clientY: touch.clientY,
    };

    setVector(0, 0);
    setJoystick({
      originX: touch.clientX,
      originY: touch.clientY,
      offsetX: 0,
      offsetY: 0,
    });
    return true;
  };

  const updateJoystick = (touch) => {
    const rect = getGameRect();
    if (!rect) {
      hideJoystick();
      return;
    }

    const dx = touch.clientX - originRef.current.clientX;
    const dy = touch.clientY - originRef.current.clientY;
    const distance = Math.hypot(dx, dy);
    const ratio = distance > MAX_DRAG ? MAX_DRAG / distance : 1;
    const offsetX = dx * ratio;
    const offsetY = dy * ratio;
    const axisX = Math.abs(offsetX) > DEAD_ZONE ? offsetX / MAX_DRAG : 0;
    const axisY = Math.abs(offsetY) > DEAD_ZONE ? offsetY / MAX_DRAG : 0;

    setVector(axisX, axisY);
    setJoystick({
      originX: originRef.current.clientX,
      originY: originRef.current.clientY,
      offsetX,
      offsetY,
    });
  };

  useEffect(() => {
    if (!visible) {
      hideJoystick();
      return undefined;
    }

    const handleTouchStart = (event) => {
      if (disabled) return;
      const touch = event.changedTouches?.[0];
      if (!touch) return;
      const handled = beginJoystick(touch);
      if (handled) {
        event.preventDefault();
      }
    };

    const handleTouchMove = (event) => {
      if (disabled || activeTouchIdRef.current === null) return;
      const touch = findTouchById(event.touches, activeTouchIdRef.current);
      if (!touch) return;
      event.preventDefault();
      updateJoystick(touch);
    };

    const handleTouchEnd = (event) => {
      if (activeTouchIdRef.current === null) return;
      const touch = findTouchById(event.changedTouches, activeTouchIdRef.current);
      if (!touch) return;
      event.preventDefault();
      hideJoystick();
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: false, capture: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: false, capture: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: false, capture: true });
    window.addEventListener("touchcancel", handleTouchEnd, { passive: false, capture: true });

    return () => {
      window.removeEventListener("touchstart", handleTouchStart, true);
      window.removeEventListener("touchmove", handleTouchMove, true);
      window.removeEventListener("touchend", handleTouchEnd, true);
      window.removeEventListener("touchcancel", handleTouchEnd, true);
      hideJoystick();
    };
  }, [disabled, visible]);

  if (!visible) {
    clearInput();
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[1002] md:hidden"
      style={{
        pointerEvents: "none",
        touchAction: "none",
        WebkitUserSelect: "none",
      }}
    >
      {joystick ? (
        <>
          <div
            className="absolute rounded-full"
            style={{
              width: BASE_RADIUS * 2,
              height: BASE_RADIUS * 2,
              left: joystick.originX - BASE_RADIUS,
              top: joystick.originY - BASE_RADIUS,
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.18)",
              boxShadow:
                "inset 0 1px 6px rgba(255,255,255,0.06), 0 6px 18px rgba(0,0,0,0.12)",
            }}
          />
          <div
            className="absolute rounded-full"
            style={{
              width: KNOB_RADIUS * 2,
              height: KNOB_RADIUS * 2,
              left: joystick.originX - KNOB_RADIUS + joystick.offsetX,
              top: joystick.originY - KNOB_RADIUS + joystick.offsetY,
              background:
                "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.96), rgba(255,255,255,0.72) 65%, rgba(220,220,220,0.42))",
              border: "1px solid rgba(255,255,255,0.6)",
              boxShadow:
                "0 4px 14px rgba(0,0,0,0.18), inset 0 1px 4px rgba(255,255,255,0.45)",
            }}
          />
        </>
      ) : null}
    </div>
  );
}
