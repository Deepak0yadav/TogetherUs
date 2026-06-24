import React, { useEffect, useRef, useState } from "react";
import Phaser from "phaser";
import RoomScene from "./scenes/RoomScene";
import { useAuthStore } from "../store/authStore";
import {
  getTogetherSpawnPoint,
  isTogetherLegacyOutdoorSpawnPoint,
} from "./tiledMapData";
import { TILE_SIZE } from "./config";

const GAME_W = 1216; // 38 tiles × 32px
const GAME_H = 768; // 24 tiles × 32px
const baseConfig = {
  // Use Canvas renderer — avoids WebGL sub-pixel UV precision issues that
  // cause 1px black seams between tiles when FIT scaling is non-integer.
  type: Phaser.CANVAS,
  banner: false,
  autoRound: true,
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
  scene: [],
  physics: { default: "arcade" },
};

function isMobileViewport() {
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

  return Boolean(mobileUa || coarsePointer || touchCapable || viewportWidth < 768);
}

function getScaleModeForViewport() {
  if (typeof window === "undefined") return Phaser.Scale.FIT;
  const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches;
  const viewportWidth = Math.min(
    window.innerWidth || Number.MAX_SAFE_INTEGER,
    window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
  );
  const compactWidth = viewportWidth <= 1024;
  const portrait = window.innerHeight > window.innerWidth;
  return Phaser.Scale.FIT;
}

function getPixelPerfectZoom(gameWidth, gameHeight) {
  if (typeof window === "undefined") return 1;
  const width = Math.min(
    window.innerWidth || Number.MAX_SAFE_INTEGER,
    window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
  );
  const height = Math.min(
    window.innerHeight || Number.MAX_SAFE_INTEGER,
    window.visualViewport?.height || Number.MAX_SAFE_INTEGER,
  );
  const scale = Math.min(width / gameWidth, height / gameHeight);
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.max(1, Math.floor(scale));
}

function createGameConfig() {
  const isMobile = isMobileViewport();
  // Using 1408 (32 * 44) makes the FIT height ratio taller than the previous 1216, but clean
  const dynamicHeight = isMobile ? 1408 : GAME_H;
  const zoom = getPixelPerfectZoom(GAME_W, dynamicHeight);

  return {
    ...baseConfig,
    scale: {
      mode: getScaleModeForViewport(),
      autoCenter: Phaser.Scale.CENTER_BOTH,
      autoRound: true,
      width: GAME_W,
      height: dynamicHeight,
      zoom,
    },
  };
}

function GameComponent({
  roomId,
  layoutJson,
  socket,
  character,
  lobbyInviteSpawn,
  controlsLocked,
  onFeatureZoneChange,
  onInteractableZoneChange,
  onProximityChat,
}) {
  const gameRef = useRef(null);
  const containerRef = useRef(null);
  const wheelCleanupRef = useRef(null);
  const pendingPositionsRef = useRef(null);
  const onProximityChatRef = useRef(null);
  const [sceneReady, setSceneReady] = useState(false);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    onProximityChatRef.current =
      typeof onProximityChat === "function" ? onProximityChat : null;
  }, [onProximityChat]);

  useEffect(() => {
    if (!containerRef.current || !roomId || !user?.id) return;
    setSceneReady(false);
    const game = new Phaser.Game({
      ...createGameConfig(),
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
            onSceneReady: () => setSceneReady(true),
            onFeatureZoneChange:
              typeof onFeatureZoneChange === "function"
                ? onFeatureZoneChange
                : null,
            onInteractableZoneChange:
              typeof onInteractableZoneChange === "function"
                ? onInteractableZoneChange
                : null,
            onProximityChat: (...args) => onProximityChatRef.current?.(...args),
          };
          // Store character in registry so the scene can always read it, even if init(data) fires before postBoot
          gameInstance.registry.set("character", sceneData.character);
          gameInstance.registry.set("controlsLocked", sceneData.controlsLocked);
          gameInstance.scene.add("RoomScene", RoomScene, false);
          let started = false;
          let inviteSpawnPosition =
            lobbyInviteSpawn?.position &&
            typeof lobbyInviteSpawn.position.x === "number" &&
            typeof lobbyInviteSpawn.position.y === "number"
              ? {
                  x: lobbyInviteSpawn.position.x,
                  y: lobbyInviteSpawn.position.y,
                  direction: lobbyInviteSpawn.position.direction || "down",
                }
              : null;
          const startScene = (positions = {}) => {
            if (started) return;
            started = true;
            gameInstance.scene.start("RoomScene", {
              ...sceneData,
              positions,
              initialLocalPosition: inviteSpawnPosition || getFreshLocalPosition(),
            });
          };
          const getFreshLocalPosition = () => {
            if (inviteSpawnPosition) return null;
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
              if (isTogetherLegacyOutdoorSpawnPoint(parsed, TILE_SIZE)) {
                return null;
              }
              return parsed;
            } catch {
              return null;
            }
          };

          const buildJoinPayload = () => {
            const freshPosition = getFreshLocalPosition();
            // When the user has no stored position (first visit to this room), supply
            // the gendered bed-side spawn tile so the backend can seed our
            // Redis entry immediately. Without this, buildSeedPresence returns null
            // and the room:positions broadcast to the peer omits our avatar entirely
            // until our Phaser scene finishes loading and emits its first move — a
            // 1–5 s gap on slow networks.
            const gender = character?.gender || "male";
            const fallbackSpawn = getTogetherSpawnPoint(gender, TILE_SIZE);
            const spawnPosition = inviteSpawnPosition || freshPosition || fallbackSpawn;
            return {
              roomId,
              initialPresence: {
                x: spawnPosition.x,
                y: spawnPosition.y,
                direction: spawnPosition.direction || "down",
                gender,
                selectedCharacterId: character?.selectedCharacterId || null,
              },
            };
          };

          const applyLocalPositionToScene = (scene) => {
            if (!scene?.myAvatar) return false;
            const localPos = inviteSpawnPosition || getFreshLocalPosition();
            if (!localPos) return false;
            scene.myAvatar.x = localPos.x;
            scene.myAvatar.y = localPos.y;
            if (typeof localPos.direction === "string") {
              scene.avatarDirection = localPos.direction;
              scene.updatePlayerVisual?.(localPos.direction, false);
            }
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
          }
          let fallbackId;
          const joinRoom = () => {
            const joinPayload = buildJoinPayload();
            socket.emit("room:join", joinPayload, onJoin);
          };
          const onJoin = (res) => {
            if (fallbackId) clearTimeout(fallbackId);
            res?.error;
            if (!started) {
              startScene(res?.positions ?? {});
            } else {
              applyJoinStateToScene(res?.positions ?? {});
            }
            inviteSpawnPosition = null;
          };
          if (socket) {
            socket.on("connect", joinRoom);
            socket.on("disconnect", (reason) => {});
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
              let roomScene = null;
              try {
                roomScene = gameInstance.scene.getScene("RoomScene");
              } catch {
                return;
              }

              // During rapid mount/unmount or scene restarts, Phaser can briefly
              // return a scene shell where plugin-backed isActive checks throw.
              // Guard with sys-level checks only.
              if (!roomScene?.sys?.isActive?.()) return;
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
      pendingPositionsRef.current = null;
      if (wheelCleanupRef.current) {
        wheelCleanupRef.current();
      }
      game.destroy(true);
      gameRef.current = null;
      window.__phaserGame = null;
    };
  }, [
    roomId,
    user?.id,
    socket,
    character,
    lobbyInviteSpawn,
    onFeatureZoneChange,
    onInteractableZoneChange,
  ]);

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
    <>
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
          touchAction: "none",
          overflow: "hidden",
        }}
        onMouseDown={() => {
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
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
          }}>
          <div
            className="uppercase text-ink bg-cloud border-4 border-ink px-4 py-3 shadow-neo-sm"
            style={{
              fontFamily: "monospace",
              fontSize: "10px",
              lineHeight: "10px",
              letterSpacing: "0.08em",
            }}>
            Loading map...
          </div>
        </div>
      )}
    </>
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
    prevProps.character?.selectedCharacterId === nextProps.character?.selectedCharacterId &&
    prevProps.character?.palette === nextProps.character?.palette &&
    prevProps.lobbyInviteSpawn === nextProps.lobbyInviteSpawn &&
    prevProps.controlsLocked === nextProps.controlsLocked &&
    prevProps.layoutJson === nextProps.layoutJson
  );
});

export default Game;
