import React, { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import RoomScene from "./scenes/RoomScene";
import { useAuthStore } from "../store/authStore";
import MobileGameControls from "../components/MobileGameControls";

const GAME_W = 1216; // 38 tiles × 32px
const GAME_H = 768;  // 24 tiles × 32px
const config = {
  // Use Canvas renderer — avoids WebGL sub-pixel UV precision issues that
  // cause 1px black seams between tiles when FIT scaling is non-integer.
  type: Phaser.CANVAS,
  parent: "phaser-container",
  pixelArt: true,
  roundPixels: true,
  backgroundColor: "#5cb8ff",
  render: {
    antialias: false,
    antialiasGL: false,
    roundPixels: true,
    pixelArt: true,
    // Nearest-neighbour canvas scaling — no blending across tile edges
    imageSmoothingEnabled: false,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_W,
    height: GAME_H,
  },
  scene: [],
  physics: { default: "arcade" },
};

function GameComponent({
  roomId,
  layoutJson,
  socket,
  character,
  controlsLocked,
  onFeatureZoneChange,
}) {
  const gameRef = useRef(null);
  const containerRef = useRef(null);
  const wheelCleanupRef = useRef(null);
  const pendingPositionsRef = useRef(null);
  const [sceneReady, setSceneReady] = useState(false);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (!containerRef.current || !roomId || !user?.id) return;
    setSceneReady(false);
    console.log("[Game] boot", {
      roomId,
      userId: user.id,
      hasSocket: Boolean(socket),
      socketConnected: Boolean(socket?.connected),
    });
    const game = new Phaser.Game({
      ...config,
      callbacks: {
        postBoot: (gameInstance) => {
          const sceneData = {
            layout: layoutJson || { furniture: [], theme: "day" },
            socket: socket || null,
            roomId,
            myUserId: user.id,
            myUserName: user.name || user.email || "You",
            positions: {},
            character: character || { gender: "male", palette: "amber" },
            mobileInputState: window.__togetherMobileControls || null,
            onSceneReady: () => setSceneReady(true),
            onFeatureZoneChange:
              typeof onFeatureZoneChange === "function"
                ? onFeatureZoneChange
                : null,
          };
          // Store character in registry so the scene can always read it, even if init(data) fires before postBoot
          gameInstance.registry.set("character", sceneData.character);
          gameInstance.registry.set("controlsLocked", sceneData.controlsLocked);
          gameInstance.scene.add("RoomScene", RoomScene, false);
          let started = false;
          const startScene = (positions = {}) => {
            if (started) return;
            started = true;
            gameInstance.scene.start("RoomScene", {
              ...sceneData,
              positions,
              initialLocalPosition: getFreshLocalPosition(),
            });
          };
          const getFreshLocalPosition = () => {
            try {
              const storedKey = `togetheros-player-position-${roomId}`;
              const stored = localStorage.getItem(storedKey);
              if (!stored) return null;
              const parsed = JSON.parse(stored);
              if (
                !parsed ||
                typeof parsed.x !== "number" ||
                typeof parsed.y !== "number"
              ) {
                return null;
              }
              const age = Date.now() - (parsed.updatedAt || 0);
              const MAX_AGE_MS = 30 * 60 * 1000;
              if (age > MAX_AGE_MS) return null;
              return parsed;
            } catch {
              return null;
            }
          };

          const buildJoinPayload = () => {
            const freshPosition = getFreshLocalPosition();
            return {
              roomId,
              initialPresence: {
                x: freshPosition?.x,
                y: freshPosition?.y,
                direction: freshPosition?.direction || "down",
                gender: character?.gender || "male",
              },
            };
          };

          const applyLocalPositionToScene = (scene) => {
            if (!scene?.myAvatar) return false;
            const localPos = getFreshLocalPosition();
            if (!localPos) return false;
            scene.myAvatar.x = localPos.x;
            scene.myAvatar.y = localPos.y;
            if (typeof localPos.direction === "string") {
              scene.avatarDirection = localPos.direction;
              scene.updatePlayerVisual?.(localPos.direction, false);
            }
            console.log("[Game] applied localStorage position to active scene", {
              roomId,
              x: localPos.x,
              y: localPos.y,
              updatedAt: localPos.updatedAt,
            });
            return true;
          };

          const applyJoinStateToScene = (positions = {}) => {
            try {
              if (!gameInstance.scene) return;
            } catch {
              return;
            }
            const scene = gameInstance.scene.getScene("RoomScene");
            if (
              !scene?.scene?.isActive?.() ||
              !scene?.myAvatar ||
              !scene?.remoteAvatars
            ) {
              pendingPositionsRef.current = positions;
              if (scene?.events && !scene._pendingJoinRestoreHooked) {
                scene._pendingJoinRestoreHooked = true;
                scene.events.once(Phaser.Scenes.Events.CREATE, () => {
                  scene._pendingJoinRestoreHooked = false;
                  const latestPositions = pendingPositionsRef.current ?? {};
                  pendingPositionsRef.current = null;
                  if (scene.sceneData) {
                    scene.sceneData.socket = socket;
                    scene.sceneData.roomId = roomId;
                    scene.sceneData.myUserId = user.id;
                  }
                  const appliedLocal = applyLocalPositionToScene(scene);
                  scene.bindSocketEvents?.();
                  scene.restorePositions?.(latestPositions, {
                    applySelf: !appliedLocal,
                    source: "join",
                  });
                  scene.emitMovementState?.(Date.now(), true);
                });
              }
              return;
            }

            if (scene.sceneData) {
              scene.sceneData.socket = socket;
              scene.sceneData.roomId = roomId;
              scene.sceneData.myUserId = user.id;
            }
            const appliedLocal = applyLocalPositionToScene(scene);
            scene.bindSocketEvents?.();
            scene.restorePositions?.(positions, {
              applySelf: !appliedLocal,
              source: "join",
            });
            scene.emitMovementState?.(Date.now(), true);
          };
          const hasInitialLocalPosition = Boolean(getFreshLocalPosition());
          if (hasInitialLocalPosition) {
            startScene({});
          } else {
            console.log("[Game] waiting for room:join before first scene start (no local cached position)", {
              roomId,
            });
          }
          let fallbackId;
          const joinRoom = () => {
            const joinPayload = buildJoinPayload();
            console.log("[Game] room:join emit", {
              roomId,
              socketId: socket?.id,
              connected: socket?.connected,
              hasInitialPresence:
                typeof joinPayload.initialPresence?.x === "number" &&
                typeof joinPayload.initialPresence?.y === "number",
            });
            socket.emit("room:join", joinPayload, onJoin);
          };
          const onJoin = (res) => {
            if (fallbackId) clearTimeout(fallbackId);
            if (res?.error)
              console.error("[Game] room:join error", {
                roomId,
                socketId: socket?.id,
                error: res.error,
              });
            else {
              console.log("[Game] room:join ack", {
                roomId,
                socketId: socket?.id,
                positionEntries: Object.keys(res?.positions || {}).length,
              });
            }
            if (!started) {
              startScene(res?.positions ?? {});
            } else {
              applyJoinStateToScene(res?.positions ?? {});
            }
          };
          if (socket) {
            socket.on("connect", joinRoom);
            socket.on("disconnect", (reason) => {
              console.warn("[Game] socket disconnected", {
                roomId,
                socketId: socket?.id,
                reason,
              });
            });
            if (socket.connected) {
              joinRoom();
            }
          }
          fallbackId = setTimeout(() => {
            if (!started) startScene({});
          }, 2500);
          const attachWheelZoomFallback = () => {
            const container = containerRef.current;
            if (!container) return;

            const onWheel = (e) => {
              e.preventDefault();
              const roomScene = gameInstance.scene.getScene("RoomScene");
              if (!roomScene || !roomScene.scene?.isActive?.()) return;
              roomScene.adjustCameraZoomFromWheel?.(e.deltaY);
            };

            container.addEventListener("wheel", onWheel, { passive: false });
            wheelCleanupRef.current = () => {
              container.removeEventListener("wheel", onWheel);
              wheelCleanupRef.current = null;
            };
          };

          attachWheelZoomFallback();

          gameInstance.events.once("destroy", () => {
            if (fallbackId) clearTimeout(fallbackId);
            if (socket) {
              socket.off("connect", joinRoom);
            }
            if (wheelCleanupRef.current) {
              wheelCleanupRef.current();
            }
          });
        },
      },
    });
    gameRef.current = game;
    window.__phaserGame = game;
    return () => {
      console.log("[Game] destroy", { roomId, userId: user?.id });
      pendingPositionsRef.current = null;
      if (wheelCleanupRef.current) {
        wheelCleanupRef.current();
      }
      game.destroy(true);
      gameRef.current = null;
      window.__phaserGame = null;
    };
  }, [roomId, user?.id, socket, character, onFeatureZoneChange]);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;

    game.registry.set("controlsLocked", Boolean(controlsLocked));

    let roomScene = null;
    try {
      roomScene = game.scene.getScene("RoomScene");
    } catch {
      roomScene = null;
    }

    if (roomScene?.scene?.isActive?.()) {
      roomScene.events.emit("controls:lock-changed", Boolean(controlsLocked));
    }
  }, [controlsLocked]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
      }}
    >
      <div
        id="phaser-container"
        ref={containerRef}
        className="pixelated game-animated-bg"
        style={{
          width: "100%",
          height: "100%",
          minHeight: 300,
          position: "absolute",
          inset: 0,
        }}
      />
      {!sceneReady && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center bg-[#5cb8ff]"
          style={{
            backgroundImage:
              "radial-gradient(circle, rgba(255, 255, 255, 0.28) 1px, transparent 1px), radial-gradient(circle, rgba(255, 255, 255, 0.16) 1px, transparent 1px)",
            backgroundSize: "16px 16px",
            backgroundPosition: "0 0, 8px 8px",
          }}
        >
          <div className="font-pixel text-[10px] md:text-xs uppercase text-ink bg-cloud border-4 border-ink px-4 py-3 shadow-neo-sm">
            Loading map...
          </div>
        </div>
      )}
      <MobileGameControls
        visible={true}
        disabled={false}
      />
    </div>
  );
}

// Memoize Game component to prevent recreation when parent state changes
// Custom comparison: Only recreate if roomId, socket, character, or layoutJson actually change
const Game = React.memo(GameComponent, (prevProps, nextProps) => {
  // Return true if props are equal (skip re-render), false to re-render
  return (
    prevProps.roomId === nextProps.roomId &&
    prevProps.socket === nextProps.socket &&
    prevProps.character?.gender === nextProps.character?.gender &&
    prevProps.character?.palette === nextProps.character?.palette &&
    prevProps.controlsLocked === nextProps.controlsLocked &&
    prevProps.layoutJson === nextProps.layoutJson
  );
});

export default Game;
