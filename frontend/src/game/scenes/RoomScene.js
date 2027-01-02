/**
 * RoomScene - authored TMX room scene. Renders the uploaded Tiled map,
 * keeps the existing interaction/state flow, and emits zone/movement state to the backend.
 */

import Phaser from 'phaser';
import { addRoomDecor } from '../roomDecor.js';
import { TILE_SIZE } from '../config.js';
import { MovementController } from '../MovementController.js';
import { PlayerStateMachine } from '../PlayerStateMachine.js';
import { InteractionManager } from '../InteractionManager.js';
import {
  drawPixelCharacter,
  getCharacterFrame,
  getCharacterSheetKey,
  preloadCharacterSprites,
} from '../characters.js';
import {
  getTogetherMapData,
  getTogetherSpawnTile,
  isTogetherLegacyOutdoorSpawnPoint,
  TOGETHER_LAYOUT,
} from '../tiledMapData.js';

const CAMERA_ZOOM_DEFAULT = 1.5;
const CAMERA_ZOOM_MIN = 0.8;
const CAMERA_ZOOM_MAX = 2.5;
const CAMERA_ZOOM_STEP = 0.12;
const CAMERA_FOLLOW_LERP = 0.12;
const CAMERA_DRAG_START_THRESHOLD = 6;
const PLAYER_MOVE_SPEED = 175;
const REMOTE_WALK_FRAME_PERIOD_MS = 200;
const MOVE_EMIT_INTERVAL_MS = 50;
const PRESENCE_HEARTBEAT_MS = 5000;
const SNAPSHOT_SYNC_INTERVAL_MS = 1000;
const SNAPSHOT_SYNC_COOLDOWN_MS = 1200;
const MOBILE_JOYSTICK_RADIUS = 52;
const MOBILE_JOYSTICK_KNOB_RADIUS = 22;
const MOBILE_JOYSTICK_DEAD_ZONE = 14;
const MOBILE_JOYSTICK_FADE_MS = 120;
const DEFAULT_BOUNDS_SHIFT = { left: 0, right: 0, top: 0, bottom: 0 };

const _roomTilesetsInFlightByTextureManager = new WeakMap();

function getRoomTilesetsInFlight(scene) {
  let set = _roomTilesetsInFlightByTextureManager.get(scene.textures);
  if (!set) {
    set = new Set();
    _roomTilesetsInFlightByTextureManager.set(scene.textures, set);
  }
  return set;
}

function isRoomLoaderBusy(scene) {
  return typeof scene.load?.isLoading === 'function'
    ? scene.load.isLoading()
    : true;
}

// ── Proximity Chat ──────────────────────────────────────────────────────────
const PLAYER_CHAT_RADIUS = 96; // world-px (~3 tiles) before [E] CHAT prompt shows
const LANDING_GUIDE_STEPS = [
  { roomId: 'garden', featureZoneId: 'sitting-area', label: 'Garden Video Call', color: 0x22c55e },
  { roomId: 'music', featureZoneId: 'music', label: 'Music Room', color: 0x8b5cf6 },
  { roomId: 'games', featureZoneId: 'games', label: 'Game Room', color: 0x6366f1 },
  { roomId: 'lounge', featureZoneId: 'watch-movie', label: 'Theatre Room', color: 0xa855f7 },
  { roomId: 'office', featureZoneId: 'study', label: 'Study Room', color: 0x14b8a6 },
];

function normalizeBoundsShift(shift = {}) {
  return {
    left: Number.isFinite(shift.left) ? shift.left : 0,
    right: Number.isFinite(shift.right) ? shift.right : 0,
    top: Number.isFinite(shift.top) ? shift.top : 0,
    bottom: Number.isFinite(shift.bottom) ? shift.bottom : 0,
  };
}

class RoomScene extends Phaser.Scene {
  constructor() {
    super({ key: 'RoomScene', active: false });
    this.remoteLerpTimeMs = 90;
    this.lastRemoteMoveAt = 0;
    this.lastLocalStorageSaveAt = 0;
    this.lastPresenceEmitAt = 0;
    this.controlsLocked = false;
    this.isMobileDevice = false;
    this.lastInteractableZoneKey = null;
  }

  /**
   * Save player position to localStorage so it persists across page refreshes
   */
  savePositionToLocalStorage() {
    if (!this.myAvatar || !this.sceneData?.roomId) return;
    const now = Date.now();
    // Throttle saves to once every 500ms to avoid excessive localStorage writes
    if (now - this.lastLocalStorageSaveAt < 500) return;
    this.lastLocalStorageSaveAt = now;

    const positionData = {
      x: this.myAvatar.x,
      y: this.myAvatar.y,
      direction: this.avatarDirection || 'down',
      updatedAt: now,
      roomId: this.sceneData.roomId,
    };

    try {
      localStorage.setItem(
        `togetheros-player-position-${this.sceneData.roomId}`,
        JSON.stringify(positionData)
      );
    } catch (err) {}
  }

  /**
   * Load player position from localStorage if it exists and is recent
   */
  loadPositionFromLocalStorage() {
    const roomId = this.sceneData?.roomId;
    if (!roomId) {
      return null;
    }
    const key = `togetheros-player-position-${roomId}`;
    try {
      const stored = localStorage.getItem(key);
      if (!stored) {
        return null;
      }
      const data = JSON.parse(stored);
      const age = Date.now() - (data.updatedAt || 0);
      // Only use localStorage position if it's less than 30 minutes old
      const MAX_AGE_MS = 30 * 60 * 1000;
      if (age > MAX_AGE_MS) {
        return null;
      }
      if (isTogetherLegacyOutdoorSpawnPoint(data, this.tileSize || TILE_SIZE)) {
        return null;
      }
      return data;
    } catch (err) {
      return null;
    }
  }

  getRemoteOverlapOffset(avatarId) {
    const str = String(avatarId || 'remote');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) | 0;
    }
    const offsets = [
      { x: 10, y: 0 },
      { x: -10, y: 0 },
      { x: 0, y: -10 },
      { x: 0, y: 10 },
      { x: 8, y: -8 },
      { x: -8, y: 8 },
    ];
    const idx = Math.abs(hash) % offsets.length;
    return offsets[idx];
  }

  getAvatarDepthTieBreaker(idLike) {
    const str = String(idLike || 'avatar');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash * 33) ^ str.charCodeAt(i)) | 0;
    }
    // Small deterministic tie-break to keep same-Y avatars stable.
    return Math.abs(hash) % 10;
  }

  applyAvatarDepth(avatar) {
    if (!avatar || typeof avatar.y !== 'number') return;
    // Keep avatar depth in the SAME world-unit scale as object sprite depths.
    // Object sprites use tile/world Y directly (not x10), so avatar must do the same
    // for correct behind/in-front occlusion around beds/tables.
    const yDepth = avatar.y;
    const tie = this.getAvatarDepthTieBreaker(avatar._depthKey || avatar._userId || avatar._avatarId);
    avatar.setDepth(yDepth + tie / 1000);
  }

  updateLocalVisualOverlapNudge() {
    if (!this.myAvatar?.characterGraphic || !this.remoteAvatars?.size) return;

    let shouldNudge = false;
    this.remoteAvatars.forEach((avatar) => {
      if (shouldNudge || !avatar) return;
      const overlapX = Math.abs(avatar.x - this.myAvatar.x) < 1;
      const overlapY = Math.abs(avatar.y - this.myAvatar.y) < 1;
      if (overlapX && overlapY) shouldNudge = true;
    });

    // Visual-only offset: avoids unreadable merged sprites when exact overlap occurs.
    this.myAvatar.characterGraphic.setPosition(shouldNudge ? -2 : 0, shouldNudge ? -1 : 0);
  }

  init(data) {
    this.sceneData = data || {};
  }

  preload() {
    const mapData = getTogetherMapData();
    const tilesetsInFlight = getRoomTilesetsInFlight(this);
    preloadCharacterSprites(this);
    mapData.tilesets.forEach((tileset) => {
      if (tileset.imageUrl && !this.textures.exists(tileset.key)) {
        if (tilesetsInFlight.has(tileset.key)) {
          if (isRoomLoaderBusy(this)) return;
          tilesetsInFlight.delete(tileset.key);
        }
        tilesetsInFlight.add(tileset.key);
        const cleanup = () => tilesetsInFlight.delete(tileset.key);
        this.load.once(`filecomplete-spritesheet-${tileset.key}`, cleanup);
        this.load.once('complete', cleanup);
        // Spritesheets let us create individual tile sprites (needed for
        // per-tile depth sorting on the objects layer).
        this.load.spritesheet(tileset.key, tileset.imageUrl, {
          frameWidth: tileset.tileWidth,
          frameHeight: tileset.tileHeight,
        });
      }
    });
  }

  create() {
    try {
      const data = this.sceneData || {};
      const device = this.sys?.game?.device;
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
      const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      const mobileOs = Boolean(device?.os?.android || device?.os?.iOS);
      const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
      this.isMobileDevice = Boolean(mobileUa || mobileOs || coarsePointer);
      // Fallback: if scene auto-started with empty init data, read character from Phaser registry
      if (!data.character) {
        data.character = this.game?.registry?.get('character') || { gender: 'male', palette: 'amber' };
      }
      this.controlsLocked = Boolean(
        data.controlsLocked ?? this.game?.registry?.get('controlsLocked')
      );
      this.events.on('controls:lock-changed', this.handleControlsLockChanged, this);
      this.remoteAvatars = new Map();
      this.mapData = getTogetherMapData();
      this.tilesetByGidCache = new Map();
      this.tileSize = this.mapData.tileWidth || TILE_SIZE;
      this.mapWidth = this.mapData.width;
      this.mapHeight = this.mapData.height;
      this.stateMachine = new PlayerStateMachine();
      this.layerData = new Map(this.mapData.layers.map((layer) => [layer.name, layer]));
      this.validTilesets = (this.mapData.tilesets || []).filter((tileset) => tileset.imageUrl);
      this.interactiveObjects = this.buildInteractionObjects();
      this.featureZones = (this.mapData.featureZones || []).map((zone) => {
        if (zone?.id !== 'watch-movie') return zone;
        return {
          ...zone,
          activationBoundsShiftPx: normalizeBoundsShift({
            left: -this.tileSize / 2,
            right: this.tileSize / 2,
            top: -this.tileSize / 4,
            bottom: this.tileSize + this.tileSize / 4,
          }),
        };
      });
      this.renderTilemap();
      addRoomDecor(this);
      this.createFeatureHighlights();
      this.blocked = this.buildBlockedMap();

      const spawn = this.findSpawnTile();
      const preloadedPosition =
        data.initialLocalPosition &&
          typeof data.initialLocalPosition.x === 'number' &&
          typeof data.initialLocalPosition.y === 'number'
          ? data.initialLocalPosition
          : null;
      const savedPosition = preloadedPosition || this.loadPositionFromLocalStorage();
      this.didRestoreFromLocalStorage = !!savedPosition;
      this.localRestoreUpdatedAt = savedPosition?.updatedAt || 0;
      const initialPos = this.resolveInitialPosition(savedPosition, spawn);
      this.myAvatar = this.createPlayer(initialPos.x, initialPos.y, data.character);
      this.myAvatar._depthKey = String(data.myUserId || 'local');
      this.avatarDirection = savedPosition?.direction || 'down';
      this.avatarWalkFrame = 0;
      this.avatarEmote = null;
      this.currentZone = null;
      this._pendingZone = null;       // zone being "auditioned" before confirm
      this._pendingZoneFrames = 0;    // how many consecutive frames in that zone
      this.bindSocketEvents();
      this.restorePositions(data.positions || {}, { applySelf: true, source: 'join' });

      this.interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X, false);
      this.input.keyboard.removeCapture(Phaser.Input.Keyboard.KeyCodes.X);
      this.input.keyboard.removeCapture(Phaser.Input.Keyboard.KeyCodes.SPACE);
      this.interactionManager = new InteractionManager(
        this,
        this.stateMachine,
        null,
        this.interactiveObjects,
        this.featureZones
      );

      this.movementController = new MovementController(this, {
        player: this.myAvatar,
        canWalk: () => this.stateMachine.canWalk() && !this.controlsLocked,
        canMoveTo: (gx, gy) => this.canMoveTo(gx, gy),
        canOccupyWorldPosition: (x, y) => this.canOccupyWorldPosition(x, y),
        speed: PLAYER_MOVE_SPEED,
        onDirectionChange: (direction, isWalking) => this.updatePlayerVisual(direction, isWalking),
      });
      this.movementController.setup();
      this.movementController.setVirtualInputEnabled(this.isMobileDevice);

      this.lastMoveEmitAt = 0;
      this.lastMovePayload = null;
      this.currentZone = null;
      this._pendingZone = null;       // zone being "auditioned" before confirm
      this._pendingZoneFrames = 0;    // how many consecutive frames in that zone
      this.updatePlayerVisual(this.avatarDirection, false);
      this.emitMovementState(0, true);

      const worldWidth = this.mapWidth * this.tileSize;
      const worldHeight = this.mapHeight * this.tileSize;
      this.cameras.main.setBounds(0, 0, worldWidth, worldHeight);

      // Increased zoom for mobile to make the map larger (2.25 instead of 2.3 for clean float)
      const defaultZoom = this.isMobileDevice ? 2.25 : CAMERA_ZOOM_DEFAULT;
      this.cameras.main.setZoom(defaultZoom);

      this.startCameraFollow();
      this.cameras.main.roundPixels = true;
      this.setupCameraZoom();
      this.setupCameraDrag();
      this.setupMobileVirtualJoystick();
      if (data.landingGuide) {
        this.createLandingGuide();
      }
      this._buildProxHint();
      this._proxAvatar = null;
      if (typeof data.onSceneReady === 'function') {
        data.onSceneReady();
      }
    } catch (err) {
      this.tileSize = TILE_SIZE;
      this.mapWidth = 38;
      this.mapHeight = 24;
      this.myAvatar = null;
      this.movementController = null;
      this.interactionManager = null;
      this.stateMachine = new PlayerStateMachine();
      this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x1a1d28).setOrigin(0);
      this.add.text(this.scale.width / 2, this.scale.height / 2, 'Scene load error', { fontSize: 16, color: '#f87171' }).setOrigin(0.5);
    }
  }

  bindSocketEvents() {
    if (this.socketEventsBound) return;
    const socket = this.sceneData?.socket;
    const roomId = this.sceneData?.roomId;
    if (!socket) return;
    this.socketEventsBound = true;

    this.onAvatarMove = (payload = {}) => {
      this.lastRemoteMoveAt = Date.now();
      this.upsertRemoteAvatar(payload, 'event');
    };

    this.onAvatarLeft = ({ socketId, userId } = {}) => {
      const avatarId = socketId || userId;
      if (!avatarId && !userId) return;
      this.removeRemoteAvatar(avatarId, userId);
    };

    this.onRoomPositions = (positions) => {
      if (!positions || typeof positions !== 'object') return;
      this.restorePositions(positions, { applySelf: false, source: 'broadcast', snapshotOnlyMissing: false });
    };

    socket.on('avatar:move', this.onAvatarMove);
    socket.on('avatar:left', this.onAvatarLeft);
    socket.on('room:positions', this.onRoomPositions);

    let autoRejoinInFlight = false;
    let nextAutoRejoinAt = 0;

    this.snapshotIntervalId = setInterval(() => {
      const now = Date.now();
      const hasFreshMoveStream = now - this.lastRemoteMoveAt < SNAPSHOT_SYNC_COOLDOWN_MS;
      if (hasFreshMoveStream) {
        return;
      }

      socket.emit('room:positions', {}, (res) => {
        if (res?.error) {
          const errorMessage = String(res.error || '');

          // Do not hammer room:join when Redis quota/rate is exhausted.
          if (/max requests limit exceeded/i.test(errorMessage)) {
            return;
          }

          const shouldAttemptRejoin =
            roomId &&
            !autoRejoinInFlight &&
            Date.now() >= nextAutoRejoinAt;

          if (shouldAttemptRejoin) {
            autoRejoinInFlight = true;
            nextAutoRejoinAt = Date.now() + 10000;
            const rejoinTimeoutId = setTimeout(() => {
              autoRejoinInFlight = false;
            }, 5000);
            socket.emit('room:join', {
              roomId,
              initialPresence: {
                x: this.myAvatar?.x,
                y: this.myAvatar?.y,
                direction: this.avatarDirection || 'down',
                gender: this.myAvatar?.gender || 'male',
                selectedCharacterId: this.myAvatar?.characterId || null,
              },
            }, (joinRes) => {
              if (joinRes?.ok && joinRes?.positions) {
                this.restorePositions(joinRes.positions, { applySelf: false, source: 'rejoin' });
                this.emitMovementState(Date.now(), true);
              } else if (joinRes?.error) {}
              clearTimeout(rejoinTimeoutId);
              autoRejoinInFlight = false;
            });
          }
          return;
        }

        if (res?.positions) {
          this.restorePositions(res.positions, { applySelf: false, source: 'snapshot', snapshotOnlyMissing: true });
        }
      });
    }, SNAPSHOT_SYNC_INTERVAL_MS);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      socket.off('avatar:move', this.onAvatarMove);
      socket.off('avatar:left', this.onAvatarLeft);
      socket.off('room:positions', this.onRoomPositions);
      if (this.snapshotIntervalId) {
        clearInterval(this.snapshotIntervalId);
        this.snapshotIntervalId = null;
      }
      this.onAvatarMove = null;
      this.onAvatarLeft = null;
      this.onRoomPositions = null;
      this.socketEventsBound = false;
      this.remoteAvatars.forEach((avatar) => {
        avatar._nameTxt?.destroy();
        avatar.destroy();
      });
      this.remoteAvatars.clear();
    });
  }

  setupCameraZoom() {
    this.handleCameraWheel = (_pointer, _gameObjects, _deltaX, deltaY) => {
      this.adjustCameraZoomFromWheel(deltaY);
    };

    this.input.on('wheel', this.handleCameraWheel);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.handleCameraWheel) {
        this.input.off('wheel', this.handleCameraWheel);
        this.handleCameraWheel = null;
      }
      if (this.handlePointerDown) {
        this.handlePointerDown = null;
      }
      if (this.handlePointerMove) {
        this.handlePointerMove = null;
      }
      if (this.handlePointerUp) {
        this.handlePointerUp = null;
      }
    });
  }

  adjustCameraZoomFromWheel(deltaY) {
    const camera = this.cameras.main;
    if (!camera || !Number.isFinite(deltaY)) return;
    const nextZoom = Phaser.Math.Clamp(
      camera.zoom + (deltaY > 0 ? -CAMERA_ZOOM_STEP : CAMERA_ZOOM_STEP),
      CAMERA_ZOOM_MIN,
      CAMERA_ZOOM_MAX
    );
    if (nextZoom !== camera.zoom) {
      camera.setZoom(nextZoom);
    }
  }

  setupCameraDrag() {
    this.input.mouse?.disableContextMenu();
    this.isCameraDragging = false;
    this.isCameraPinned = false;
    this.lastDragPosition = null;
    this.dragStartPosition = null;
    this.dragPointerId = null;
  }

  setupMobileVirtualJoystick() {
    // Re-check at setup time in case isMobileDevice was set before DOM is ready.
    // Also check touch support as a reliable fallback.
    const hasTouchSupport = typeof window !== 'undefined' &&
      (('ontouchstart' in window) || (navigator.maxTouchPoints > 0));
    const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
    if (!this.isMobileDevice) {
      this.isMobileDevice = Boolean(hasTouchSupport || coarsePointer);
    }
    if (!this.isMobileDevice) {
      if (this.movementController) {
        this.movementController.setVirtualInputEnabled(false);
      }
      return;
    }

    const base = this.add.circle(0, 0, MOBILE_JOYSTICK_RADIUS, 0x0f172a, 0.22);
    base.setStrokeStyle(2, 0xffffff, 0.45);
    const knob = this.add.circle(0, 0, MOBILE_JOYSTICK_KNOB_RADIUS, 0xffffff, 0.55);
    knob.setStrokeStyle(2, 0x111827, 0.55);

    const container = this.add.container(0, 0, [base, knob]);
    container.setScrollFactor(0);
    container.setDepth(1600);
    container.setAlpha(0);
    container.setVisible(false);

    this.virtualJoystick = {
      base,
      knob,
      container,
      fadeTween: null,
      pointerId: null,
      state: { left: false, right: false, up: false, down: false },
    };

    this.handlePointerDown = (pointer) => {
      // Only activate joystick for touch/pen input — never for mouse.
      // pointer.pointerType is 'mouse' on desktop, 'touch' or 'pen' on mobile.
      if (pointer.pointerType === 'mouse') return;
      if (!this.virtualJoystick || this.virtualJoystick.pointerId !== null) return;
      if (this.virtualJoystick.fadeTween) {
        this.virtualJoystick.fadeTween.stop();
        this.virtualJoystick.fadeTween = null;
      }
      this.virtualJoystick.container.setPosition(pointer.x, pointer.y);
      this.virtualJoystick.container.setVisible(true);
      this.virtualJoystick.container.setAlpha(0);
      this.virtualJoystick.fadeTween = this.tweens.add({
        targets: this.virtualJoystick.container,
        alpha: 1,
        duration: MOBILE_JOYSTICK_FADE_MS,
      });
      this.virtualJoystick.pointerId = pointer.id;
      this.updateMobileVirtualJoystick(pointer);
    };

    this.handlePointerMove = (pointer) => {
      if (!this.virtualJoystick || this.virtualJoystick.pointerId !== pointer.id) return;
      this.updateMobileVirtualJoystick(pointer);
    };

    this.handlePointerUp = (pointer) => {
      if (!this.virtualJoystick || this.virtualJoystick.pointerId !== pointer.id) return;
      this.resetMobileVirtualJoystick();
    };

    this.input.on('pointerdown', this.handlePointerDown);
    this.input.on('pointermove', this.handlePointerMove);
    this.input.on('pointerup', this.handlePointerUp);
    this.input.on('pointerupoutside', this.handlePointerUp);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.destroyMobileVirtualJoystick();
    });
  }

  updateMobileVirtualJoystick(pointer) {
    if (!this.virtualJoystick?.container || !this.movementController) return;
    const centerX = this.virtualJoystick.container.x;
    const centerY = this.virtualJoystick.container.y;
    const dx = pointer.x - centerX;
    const dy = pointer.y - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const clampedDistance = Math.min(distance, MOBILE_JOYSTICK_RADIUS);
    const angle = distance > 0 ? Math.atan2(dy, dx) : 0;
    const joyX = Math.cos(angle) * clampedDistance;
    const joyY = Math.sin(angle) * clampedDistance;

    this.virtualJoystick.knob.setPosition(joyX, joyY);

    const state = {
      left: joyX < -MOBILE_JOYSTICK_DEAD_ZONE,
      right: joyX > MOBILE_JOYSTICK_DEAD_ZONE,
      up: joyY < -MOBILE_JOYSTICK_DEAD_ZONE,
      down: joyY > MOBILE_JOYSTICK_DEAD_ZONE,
    };
    this.virtualJoystick.state = state;
    this.movementController.setVirtualInputState(state);
  }

  resetMobileVirtualJoystick() {
    if (!this.virtualJoystick || !this.movementController) return;
    this.virtualJoystick.pointerId = null;
    this.virtualJoystick.knob.setPosition(0, 0);
    const state = { left: false, right: false, up: false, down: false };
    this.virtualJoystick.state = state;
    this.movementController.setVirtualInputState(state);
    if (this.virtualJoystick.fadeTween) {
      this.virtualJoystick.fadeTween.stop();
      this.virtualJoystick.fadeTween = null;
    }
    this.virtualJoystick.fadeTween = this.tweens.add({
      targets: this.virtualJoystick.container,
      alpha: 0,
      duration: MOBILE_JOYSTICK_FADE_MS,
      onComplete: () => {
        if (!this.virtualJoystick?.container) return;
        this.virtualJoystick.container.setVisible(false);
      },
    });
  }

  destroyMobileVirtualJoystick() {
    if (this.input && this.handlePointerDown) {
      this.input.off('pointerdown', this.handlePointerDown);
      this.handlePointerDown = null;
    }
    if (this.input && this.handlePointerMove) {
      this.input.off('pointermove', this.handlePointerMove);
      this.handlePointerMove = null;
    }
    if (this.input && this.handlePointerUp) {
      this.input.off('pointerup', this.handlePointerUp);
      this.input.off('pointerupoutside', this.handlePointerUp);
      this.handlePointerUp = null;
    }
    this.handleGameResize = null;
    if (this.virtualJoystick?.fadeTween) {
      this.virtualJoystick.fadeTween.stop();
      this.virtualJoystick.fadeTween = null;
    }
    if (this.virtualJoystick?.container) {
      this.virtualJoystick.container.destroy(true);
    }
    this.virtualJoystick = null;
    if (this.movementController) {
      this.movementController.setVirtualInputState({ left: false, right: false, up: false, down: false });
      this.movementController.setVirtualInputEnabled(false);
    }
  }

  handleControlsLockChanged(isLocked = false) {
    this.controlsLocked = Boolean(isLocked);
    this.input.keyboard.resetKeys();
    if (this.movementController && this.avatarDirection) {
      this.updatePlayerVisual(this.avatarDirection, false);
    }
  }

  startCameraFollow() {
    if (!this.myAvatar) return;
    this.cameras.main.startFollow(this.myAvatar, true, CAMERA_FOLLOW_LERP, CAMERA_FOLLOW_LERP);
    this.isCameraPinned = false;
  }

  clampCameraScroll(scrollX, scrollY) {
    const camera = this.cameras.main;
    const maxScrollX = Math.max(camera.bounds.x, camera.bounds.width - camera.displayWidth);
    const maxScrollY = Math.max(camera.bounds.y, camera.bounds.height - camera.displayHeight);
    camera.scrollX = Phaser.Math.Clamp(scrollX, camera.bounds.x, maxScrollX);
    camera.scrollY = Phaser.Math.Clamp(scrollY, camera.bounds.y, maxScrollY);
  }

  updateCameraDrag() {
    const pointer = this.input.activePointer;
    if (!pointer) return;

    if (pointer.rightButtonDown()) {
      if (!this.isCameraDragging) {
        this.isCameraDragging = true;
        this.isCameraPinned = true;
        this.lastDragPosition = new Phaser.Math.Vector2(pointer.x, pointer.y);
        this.cameras.main.stopFollow();
        return;
      }

      if (!this.lastDragPosition) {
        this.lastDragPosition = new Phaser.Math.Vector2(pointer.x, pointer.y);
        return;
      }

      const camera = this.cameras.main;
      const deltaX = (pointer.x - this.lastDragPosition.x) / camera.zoom;
      const deltaY = (pointer.y - this.lastDragPosition.y) / camera.zoom;

      if (deltaX !== 0 || deltaY !== 0) {
        this.clampCameraScroll(camera.scrollX - deltaX, camera.scrollY - deltaY);
        this.lastDragPosition.set(pointer.x, pointer.y);
      }
      return;
    }

    if (this.isCameraDragging) {
      this.isCameraDragging = false;
      this.lastDragPosition = null;
    }
  }

  renderTilemap() {
    const map = this.make.tilemap({
      width: this.mapWidth,
      height: this.mapHeight,
      tileWidth: this.tileSize,
      tileHeight: this.tileSize,
    });
    this.tilemap = map;

    const tilesets = this.validTilesets
      .map((tileset) => {
        const texture = this.textures.get(tileset.key);
        if (!texture) return null;
        return map.addTilesetImage(
          tileset.name,
          tileset.key,
          tileset.tileWidth,
          tileset.tileHeight,
          0,
          0,
          tileset.firstgid
        );
      })
      .filter(Boolean);

    this.layers = {};
    const layerOrder = ['ground', 'floor', 'walls', 'objects', 'Trunk', 'tree', 'LABEL'];
    layerOrder.forEach((layerName, index) => {
      const layerData = this.layerData.get(layerName);
      if (!layerData) return;
      const layer = map.createBlankLayer(layerName, tilesets, 0, 0, this.mapWidth, this.mapHeight);
      // The objects layer is rendered with per-tile sprites for Y-sorting.
      // Skip writing all object tiles into the hidden tilemap layer to reduce startup work.
      if (layerName !== 'objects') {
        for (let y = 0; y < layerData.height; y++) {
          for (let x = 0; x < layerData.width; x++) {
            const tileIndex = layerData.rows[y]?.[x] ?? 0;
            if (!tileIndex) continue;
            if (!this.resolveTilesetByGid(tileIndex)) continue;
            layer.putTileAt(tileIndex, x, y);
          }
        }
      }
      layer.setDepth(index === layerOrder.length - 1 ? this.mapHeight * this.tileSize + 100 : index * 10);
      this.layers[layerName] = layer;
    });

    // Hide the objects tilemap layer — visual rendering is handled by
    // depth-sorted individual sprites created below. The hidden layer stays
    // in memory so buildBlockedMap can still call getTileAt() on it.
    if (this.layers['objects']) this.layers['objects'].setAlpha(0);
    this.bakeStaticTileLayerGroup(['ground', 'floor', 'walls', 'Trunk', 'tree']);
    this.bakeStaticTileLayerGroup(['LABEL']);
    this._renderObjectSprites();
  }

  bakeStaticTileLayerGroup(layerNames = []) {
    const layers = layerNames
      .map((layerName) => ({
        name: layerName,
        displayLayer: this.layers[layerName],
        data: this.layerData.get(layerName),
      }))
      .filter((entry) => entry.displayLayer && entry.data);
    if (!layers.length) return;

    const worldWidth = this.mapWidth * this.tileSize;
    const worldHeight = this.mapHeight * this.tileSize;
    const bakedLayer = this.add.renderTexture(0, 0, worldWidth, worldHeight);
    bakedLayer.setOrigin(0, 0);
    bakedLayer.setDepth(Math.max(...layers.map((entry) => entry.displayLayer.depth ?? 0)));

    layers
      .slice()
      .sort((a, b) => (a.displayLayer.depth ?? 0) - (b.displayLayer.depth ?? 0))
      .forEach(({ data }) => {
        for (let y = 0; y < data.height; y++) {
          for (let x = 0; x < data.width; x++) {
            const tileIndex = data.rows[y]?.[x] ?? 0;
            if (!tileIndex) continue;
            const ts = this.resolveTilesetByGid(tileIndex);
            if (!ts) continue;
            bakedLayer.drawFrame(ts.key, tileIndex - ts.firstgid, x * this.tileSize, y * this.tileSize);
          }
        }
      });

    if (typeof bakedLayer.texture?.setFilter === 'function') {
      bakedLayer.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    layers.forEach(({ displayLayer }) => displayLayer.setVisible(false));
    if (!this.bakedStaticLayers) this.bakedStaticLayers = [];
    this.bakedStaticLayers.push(bakedLayer);
  }

  createFeatureHighlights() {
    const hintConfigs = {
      games: {
        roomZone: 'games',
        insetX: 10 - this.tileSize / 4,
        insetTop: 8 - this.tileSize - this.tileSize / 4,
        insetBottom: 8 - this.tileSize / 8,
        activationMode: 'feature',
        activationInsetPx: { left: 0, right: 0, top: this.tileSize / 4, bottom: 0 },
        widthAdjust: -(this.tileSize + this.tileSize / 8),
        activationInset: { left: 0, right: 0, top: 0, bottom: 0 },
      },
      music: {
        roomZone: 'music',
        insetX: 10 - this.tileSize - this.tileSize / 8,
        insetTop: 8 - this.tileSize - this.tileSize / 8,
        insetBottom: 8 - this.tileSize / 8,
        activationMode: 'feature',
        widthAdjust: this.tileSize / 2 + this.tileSize / 8,
        activationInset: { left: 0, right: 0, top: 0, bottom: 0 },
      },
      'sitting-area': {
        roomZone: 'garden',
        insetX: 0,
        insetTop: -this.tileSize,
        insetBottom: -this.tileSize,
        activationMode: 'feature',
        activationInset: { left: 0, right: 0, top: 0, bottom: 0 },
      },
      'watch-movie': {
        roomZone: 'lounge',
        insetX: 18 - this.tileSize / 4,
        insetTop: 10,
        insetBottom: 8 - this.tileSize / 2,
        activationMode: 'feature',
        activationInsetPx: {
          left: this.tileSize / 4,
          right: this.tileSize / 4,
          top: 0,
          bottom: this.tileSize / 2,
        },
        activationInset: { left: 0, right: 0, top: 0, bottom: 0 },
        boundsShiftPx: {
          left: -this.tileSize / 2,
          right: this.tileSize / 2,
          top: -this.tileSize / 4,
          bottom: this.tileSize + this.tileSize / 4,
        },
        activationBoundsShiftPx: {
          left: -this.tileSize / 2,
          right: this.tileSize / 2,
          top: -this.tileSize / 4,
          bottom: this.tileSize + this.tileSize / 4,
        },
      },
      study: {
        roomZone: 'office',
        insetX: 14,
        insetTop: 10 - this.tileSize / 4 - this.tileSize / 8,
        insetBottom: 8,
        activationMode: 'feature',
        activationInset: { left: 0, right: 0, top: 0, bottom: 0 },
      },
    };
    const worldWidth = this.mapWidth * this.tileSize;
    const worldHeight = this.mapHeight * this.tileSize;
    const overlayDepth = this.mapHeight * this.tileSize + 90;
    this.featureHighlights = (this.featureZones || [])
      .filter((zone) => hintConfigs[zone?.id] && zone?.tileBounds)
      .map((zone) => {
        const config = hintConfigs[zone.id];
        const highlightSource = {
          x: zone.tileBounds.x1 * this.tileSize,
          y: zone.tileBounds.y1 * this.tileSize,
          width: (zone.tileBounds.x2 - zone.tileBounds.x1 + 1) * this.tileSize,
          height: (zone.tileBounds.y2 - zone.tileBounds.y1 + 1) * this.tileSize,
        };
        const boundsShiftPx = normalizeBoundsShift(config.boundsShiftPx || DEFAULT_BOUNDS_SHIFT);
        const baseX = highlightSource.x + config.insetX;
        const baseY = highlightSource.y + config.insetTop;
        const baseWidth = Math.max(12, highlightSource.width - config.insetX * 2 - (config.widthAdjust || 0));
        const baseHeight = Math.max(12, highlightSource.height - config.insetTop - config.insetBottom);
        const x = baseX + boundsShiftPx.left;
        const y = baseY + boundsShiftPx.top;
        const width = Math.max(12, baseWidth + boundsShiftPx.right - boundsShiftPx.left);
        const height = Math.max(12, baseHeight + boundsShiftPx.bottom - boundsShiftPx.top);

        const dimTop = this.add.rectangle(worldWidth / 2, y / 2, worldWidth, y, 0x000000, 0.34);
        const dimBottom = this.add.rectangle(
          worldWidth / 2,
          y + height + (worldHeight - y - height) / 2,
          worldWidth,
          Math.max(0, worldHeight - y - height),
          0x000000,
          0.34
        );
        const dimLeft = this.add.rectangle(x / 2, y + height / 2, x, height, 0x000000, 0.34);
        const dimRight = this.add.rectangle(
          x + width + (worldWidth - x - width) / 2,
          y + height / 2,
          Math.max(0, worldWidth - x - width),
          height,
          0x000000,
          0.34
        );
        const glow = this.add.rectangle(x + width / 2, y + height / 2, width, height, 0xfff4df, 0.18);
        const border = this.add.graphics();
        if (!config.borderless) {
          border.lineStyle(3, 0xf7eddc, 0.95);
          border.strokeRoundedRect(x, y, width, height, 10);
        }

        [dimTop, dimBottom, dimLeft, dimRight, glow, border].forEach((item) => {
          item.setDepth(overlayDepth);
          item.setVisible(false);
        });

        return {
          roomZoneId: config.roomZone,
          activationMode: config.activationMode || 'room',
          activationInset: config.activationInset || { left: 0, right: 0, top: 0, bottom: 0 },
          activationInsetPx: config.activationInsetPx || { left: 0, right: 0, top: 0, bottom: 0 },
          activationBoundsShiftPx: normalizeBoundsShift(
            config.activationBoundsShiftPx || config.boundsShiftPx || DEFAULT_BOUNDS_SHIFT
          ),
          tileBounds: zone.tileBounds,
          visuals: [dimTop, dimBottom, dimLeft, dimRight, glow, border],
        };
      });
  }

  getLayoutRoomAt(gx, gy) {
    return TOGETHER_LAYOUT.zones.find(
      (zone) =>
        gx >= zone.x &&
        gx < zone.x + zone.width &&
        gy >= zone.y &&
        gy < zone.y + zone.height
    ) || null;
  }

  updateFeatureHintBordersVisibility(gx, gy, worldX, worldY) {
    if (this.sceneData?.disableFeatureHighlights) return;
    if (!this.featureHighlights?.length) return;
    const activeRoom = this.getLayoutRoomAt(gx, gy);
    this.featureHighlights.forEach((highlight) => {
      const inset = highlight.activationInset || { left: 0, right: 0, top: 0, bottom: 0 };
      const insetPx = highlight.activationInsetPx || { left: 0, right: 0, top: 0, bottom: 0 };
      const boundsShiftPx = highlight.activationBoundsShiftPx || DEFAULT_BOUNDS_SHIFT;
      const tileBounds = highlight.tileBounds;
      const isInsideFeature = Boolean(
        tileBounds &&
        worldX >= (tileBounds.x1 + inset.left) * this.tileSize - insetPx.left + boundsShiftPx.left &&
        worldX <= (tileBounds.x2 + 1 - inset.right) * this.tileSize + insetPx.right + boundsShiftPx.right &&
        worldY >= (tileBounds.y1 + inset.top) * this.tileSize - insetPx.top + boundsShiftPx.top &&
        worldY <= (tileBounds.y2 + 1 - inset.bottom) * this.tileSize + insetPx.bottom + boundsShiftPx.bottom
      );
      const room = activeRoom?.id === highlight.roomZoneId ? activeRoom : null;
      const isInsideRoom = Boolean(
        room &&
        gx >= room.x + inset.left &&
        gx < room.x + room.width - inset.right &&
        gy >= room.y + inset.top &&
        gy < room.y + room.height - inset.bottom
      );
      const shouldShow =
        highlight.activationMode === 'feature'
          ? isInsideFeature
          : isInsideRoom;
      highlight.visuals.forEach((item) => item.setVisible(shouldShow));
    });
  }

  createLandingGuide() {
    this.landingGuide = {
      stepIndex: 0,
      completed: false,
      lastRoomId: null,
      isAutoMoving: false,
    };

    if (this.sceneData?.showLandingGuideVisuals === false) {
      this.notifyLandingGuideStep();
      return;
    }

    const guideDepth = this.mapHeight * this.tileSize + 180;
    this.landingGuideGlow = this.add.rectangle(0, 0, 10, 10, 0xffffff, 0.22);
    this.landingGuideGlow.setStrokeStyle(5, 0xffffff, 0.95);
    this.landingGuideGlow.setDepth(guideDepth);
    this.landingGuideGlow.setVisible(false);

    this.landingGuideArrow = this.add.graphics();
    this.landingGuideArrow.setDepth(guideDepth + 1);

    this.landingGuideText = this.add.text(0, 0, '', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '20px',
      fontStyle: '700',
      color: '#000000',
      backgroundColor: '#ffffff',
      padding: { x: 12, y: 8 },
    });
    this.landingGuideText.setDepth(guideDepth + 2);
    this.landingGuideText.setOrigin(0.5, 1);

    this.tweens.add({
      targets: this.landingGuideGlow,
      alpha: { from: 0.18, to: 0.48 },
      scaleX: { from: 1, to: 1.035 },
      scaleY: { from: 1, to: 1.035 },
      duration: 780,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.notifyLandingGuideStep();
  }

  getLandingGuideStep() {
    if (!this.landingGuide || this.landingGuide.completed) return null;
    return LANDING_GUIDE_STEPS[this.landingGuide.stepIndex] || null;
  }

  notifyLandingGuideStep() {
    const callback = this.sceneData?.onLandingGuideStepChange;
    if (typeof callback !== 'function') return;
    callback({
      stepIndex: this.landingGuide?.stepIndex ?? 0,
      step: this.getLandingGuideStep(),
      completed: Boolean(this.landingGuide?.completed),
    });
  }

  notifyLandingGuideStepReached(step) {
    const callback = this.sceneData?.onLandingGuideStepReached;
    if (typeof callback !== 'function' || !step) return;
    callback({
      stepIndex: this.landingGuide?.stepIndex ?? 0,
      step,
    });
  }

  getLandingGuideTarget(step) {
    if (!step) return null;
    const room = TOGETHER_LAYOUT.zones.find((zone) => zone.id === step.roomId);
    const featureZone = (this.featureZones || []).find((zone) => zone.id === step.featureZoneId);
    const bounds = featureZone?.tileBounds
      ? {
          x: featureZone.tileBounds.x1,
          y: featureZone.tileBounds.y1,
          width: featureZone.tileBounds.x2 - featureZone.tileBounds.x1 + 1,
          height: featureZone.tileBounds.y2 - featureZone.tileBounds.y1 + 1,
        }
      : room;

    return bounds ? { room, featureZone, bounds } : null;
  }

  isInsideLandingGuideTarget(step, gx, gy) {
    const target = this.getLandingGuideTarget(step);
    const bounds = target?.bounds;
    if (!bounds) return false;
    return (
      gx >= bounds.x &&
      gx < bounds.x + bounds.width &&
      gy >= bounds.y &&
      gy < bounds.y + bounds.height
    );
  }

  getLandingGuidePathToStep(step) {
    const target = this.getLandingGuideTarget(step);
    const bounds = target?.bounds;
    if (!bounds || !this.myAvatar) return [];

    const start = this.toTilePoint(this.myAvatar.x, this.myAvatar.y);
    const queue = [start];
    const visited = new Set([`${start.gx},${start.gy}`]);
    const parent = new Map();
    const distance = new Map([[`${start.gx},${start.gy}`, 0]]);
    const directions = [
      { gx: 1, gy: 0 },
      { gx: -1, gy: 0 },
      { gx: 0, gy: 1 },
      { gx: 0, gy: -1 },
    ];

    while (queue.length) {
      const current = queue.shift();
      const currentKey = `${current.gx},${current.gy}`;
      for (const direction of directions) {
        const next = { gx: current.gx + direction.gx, gy: current.gy + direction.gy };
        const nextKey = `${next.gx},${next.gy}`;
        if (visited.has(nextKey) || !this.canMoveTo(next.gx, next.gy)) continue;
        visited.add(nextKey);
        parent.set(nextKey, currentKey);
        distance.set(nextKey, (distance.get(currentKey) || 0) + 1);
        queue.push(next);
      }
    }

    const centerGx = bounds.x + bounds.width / 2;
    const centerGy = bounds.y + bounds.height / 2;
    let bestKey = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let gy = bounds.y; gy < bounds.y + bounds.height; gy++) {
      for (let gx = bounds.x; gx < bounds.x + bounds.width; gx++) {
        const key = `${gx},${gy}`;
        if (!visited.has(key) || !this.canMoveTo(gx, gy)) continue;
        const centerScore = Math.abs(gx - centerGx) + Math.abs(gy - centerGy);
        const travelScore = distance.get(key) || 0;
        const score = centerScore * 10 + travelScore * 0.05;
        if (score < bestScore) {
          bestScore = score;
          bestKey = key;
        }
      }
    }

    if (!bestKey) {
      for (let radius = 1; radius <= 5; radius++) {
        for (let gy = bounds.y - radius; gy < bounds.y + bounds.height + radius; gy++) {
          for (let gx = bounds.x - radius; gx < bounds.x + bounds.width + radius; gx++) {
            const onRingEdge =
              gx === bounds.x - radius ||
              gx === bounds.x + bounds.width + radius - 1 ||
              gy === bounds.y - radius ||
              gy === bounds.y + bounds.height + radius - 1;
            if (!onRingEdge) continue;
            const key = `${gx},${gy}`;
            if (!visited.has(key) || !this.canMoveTo(gx, gy)) continue;
            const centerScore = Math.abs(gx - centerGx) + Math.abs(gy - centerGy);
            const travelScore = distance.get(key) || 0;
            const score = centerScore * 10 + travelScore * 0.05;
            if (score < bestScore) {
              bestScore = score;
              bestKey = key;
            }
          }
        }
        if (bestKey) break;
      }
    }

    if (!bestKey) return [];

    const path = [];
    let cursor = bestKey;
    while (cursor) {
      const [gx, gy] = cursor.split(',').map(Number);
      path.push({ gx, gy });
      if (cursor === `${start.gx},${start.gy}`) break;
      cursor = parent.get(cursor);
    }

    return path.reverse();
  }

  compressLandingGuidePath(path) {
    if (!Array.isArray(path) || path.length <= 2) return path || [];
    const compressed = [path[0]];

    for (let index = 1; index < path.length - 1; index++) {
      const previous = compressed[compressed.length - 1];
      const current = path[index];
      const next = path[index + 1];
      const dx1 = current.gx - previous.gx;
      const dy1 = current.gy - previous.gy;
      const dx2 = next.gx - current.gx;
      const dy2 = next.gy - current.gy;
      if (dx1 === dx2 && dy1 === dy2) continue;
      compressed.push(current);
    }

    compressed.push(path[path.length - 1]);
    return compressed;
  }

  moveLandingGuideToCurrentStep() {
    const step = this.getLandingGuideStep();
    if (!step || !this.myAvatar || this.landingGuide?.isAutoMoving) return;

    const rawPath = this.getLandingGuidePathToStep(step);
    const path = this.compressLandingGuidePath(rawPath).slice(1);
    if (!path.length) return;

    this.landingGuide.isAutoMoving = true;
    this.tweens.killTweensOf(this.myAvatar);

    const walkSegment = (index = 0) => {
      const point = path[index];
      if (!point) {
        this.landingGuide.isAutoMoving = false;
        const gx = Math.floor(this.myAvatar.x / this.tileSize);
        const gy = Math.floor(this.myAvatar.y / this.tileSize);
        this.updateLandingGuide(gx, gy);
        return;
      }

      const target = this.toWorldPoint(point.gx, point.gy);
      const dx = target.x - this.myAvatar.x;
      const dy = target.y - this.myAvatar.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const direction =
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0 ? 'right' : 'left'
          : dy > 0 ? 'down' : 'up';

      this.updatePlayerVisual(direction, true);
      this.tweens.add({
        targets: this.myAvatar,
        x: target.x,
        y: target.y,
        duration: Phaser.Math.Clamp(distance * 1.9, 90, 560),
        ease: 'Linear',
        onUpdate: () => {
          this.applyAvatarDepth(this.myAvatar);
        },
        onComplete: () => {
          this.updatePlayerVisual(direction, false);
          walkSegment(index + 1);
        },
      });
    };

    walkSegment();
  }

  updateLandingGuide(gx, gy) {
    const step = this.getLandingGuideStep();
    if (!step || !this.myAvatar) return;

    const playerRoom = this.getLayoutRoomAt(gx, gy);
    const reachedTarget = this.isInsideLandingGuideTarget(step, gx, gy);
    if (reachedTarget && this.landingGuide.lastRoomId !== step.roomId) {
      this.landingGuide.lastRoomId = step.roomId;
      this.notifyLandingGuideStepReached(step);
      this.landingGuide.stepIndex += 1;
      if (this.landingGuide.stepIndex >= LANDING_GUIDE_STEPS.length) {
        this.landingGuide.completed = true;
        this.showLandingGuideComplete(playerRoom || this.getLandingGuideTarget(step)?.room);
        this.notifyLandingGuideStep();
        return;
      }
      this.notifyLandingGuideStep();
      this.time.delayedCall(260, () => {
        this.landingGuide.lastRoomId = null;
      });
    }

    const activeStep = this.getLandingGuideStep();
    const activeTarget = this.getLandingGuideTarget(activeStep);
    const activeRoom = activeTarget?.bounds;
    if (!activeStep || !activeRoom) return;

    const x = activeRoom.x * this.tileSize;
    const y = activeRoom.y * this.tileSize;
    const width = activeRoom.width * this.tileSize;
    const height = activeRoom.height * this.tileSize;
    const targetX = x + width / 2;
    const targetY = y + height / 2;
    const color = activeStep.color || activeRoom.color || 0xffffff;

    if (this.landingGuideGlow) {
      this.landingGuideGlow.setPosition(targetX, targetY);
      this.landingGuideGlow.setSize(width, height);
      this.landingGuideGlow.setFillStyle(color, 0.24);
      this.landingGuideGlow.setStrokeStyle(5, color, 0.98);
      this.landingGuideGlow.setVisible(true);
    }

    if (this.landingGuideText) {
      this.landingGuideText.setText(`Go to ${activeStep.label}`);
      this.landingGuideText.setPosition(targetX, y - 10);
      this.landingGuideText.setVisible(true);
    }

    this.drawLandingGuideArrow(targetX, targetY, color);
  }

  drawLandingGuideArrow(targetX, targetY, color) {
    if (!this.landingGuideArrow || !this.myAvatar) return;
    const graphics = this.landingGuideArrow;
    graphics.clear();

    const dx = targetX - this.myAvatar.x;
    const dy = targetY - this.myAvatar.y;
    const distance = Math.max(1, Math.hypot(dx, dy));
    if (distance < this.tileSize * 1.4) return;

    const ux = dx / distance;
    const uy = dy / distance;
    const startX = this.myAvatar.x + ux * 34;
    const startY = this.myAvatar.y + uy * 34 - 22;
    const endX = this.myAvatar.x + ux * 128;
    const endY = this.myAvatar.y + uy * 128 - 22;
    const angle = Math.atan2(uy, ux);
    const headLength = 18;
    const wing = Math.PI / 7;

    graphics.lineStyle(6, 0x000000, 0.65);
    graphics.lineBetween(startX + 3, startY + 3, endX + 3, endY + 3);
    graphics.lineStyle(4, color, 1);
    graphics.lineBetween(startX, startY, endX, endY);

    graphics.fillStyle(color, 1);
    graphics.lineStyle(3, 0x000000, 0.8);
    const leftX = endX - Math.cos(angle - wing) * headLength;
    const leftY = endY - Math.sin(angle - wing) * headLength;
    const rightX = endX - Math.cos(angle + wing) * headLength;
    const rightY = endY - Math.sin(angle + wing) * headLength;
    graphics.fillTriangle(endX, endY, leftX, leftY, rightX, rightY);
    graphics.strokeTriangle(endX, endY, leftX, leftY, rightX, rightY);
  }

  showLandingGuideComplete(room) {
    if (this.landingGuideArrow) this.landingGuideArrow.clear();
    if (this.landingGuideGlow && room) {
      const x = room.x * this.tileSize;
      const y = room.y * this.tileSize;
      const width = room.width * this.tileSize;
      const height = room.height * this.tileSize;
      this.landingGuideGlow.setPosition(x + width / 2, y + height / 2);
      this.landingGuideGlow.setSize(width, height);
      this.landingGuideGlow.setFillStyle(0xffd12b, 0.22);
      this.landingGuideGlow.setStrokeStyle(5, 0xffd12b, 0.98);
      this.landingGuideGlow.setVisible(true);
    }
    if (this.landingGuideText && room) {
      this.landingGuideText.setText('Tour complete');
      this.landingGuideText.setPosition(
        room.x * this.tileSize + (room.width * this.tileSize) / 2,
        room.y * this.tileSize - 10
      );
      this.landingGuideText.setVisible(true);
    }
  }

  // Render every objects-layer tile as its own sprite so we can assign each
  // tile a depth value individually — this is Gather.town's Y-sort technique.
  //
  // The key rule: ALL tiles of a multi-tile object share the depth of the
  // object's BASE tile (the bottommost tile in the column stack).
  //
  //  • Player south of the base (player.y > base depth) → player in FRONT ✓
  //  • Player north of the base (player.y < base depth) → player BEHIND ✓
  //
  // Combined with bottom-row-only collision, the character walks physically
  // behind tall objects (shelf canopy, planter leaves…) and is blocked only
  // at the base tile — exactly like Gather.town.
  _renderObjectSprites() {
    const layerData = this.layerData.get('objects');
    if (!layerData) return;

    const isFloorOrLabel = (id) =>
      (id >= 1 && id <= 1024) ||
      (id >= 9401 && id <= 11448) ||
      (id >= 18510);

    // Pass 1 — collect all solid object tiles and record their tile IDs.
    const solidSet = new Set();
    const solidTileIds = new Map(); // `x,y` -> tileIndex
    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const tileIndex = layerData.rows[y]?.[x] ?? 0;
        if (!tileIndex) continue;
        if (!this.resolveTilesetByGid(tileIndex)) continue;
        if (!isFloorOrLabel(tileIndex)) {
          const key = `${x},${y}`;
          solidSet.add(key);
          solidTileIds.set(key, tileIndex);
        }
      }
    }

    // Returns the tileset name for a tile ID (used to detect object boundaries).
    const getTsName = (id) => {
      if (!id || id <= 0) return null;
      const ts = this.resolveTilesetByGid(id);
      return ts?.name ?? null;
    };

    // Compute depth for tile at (x, y).
    //
    // The player's depth = player.y = feet position (tileSize/2 into the row).
    // Object depth = baseY * tileSize (TOP edge of base tile row).
    //
    // This ensures:
    //   player at same row as base  → player.y (baseY*ts + ts/2) > baseY*ts → IN FRONT ✓
    //   player one row north of base → player.y ((baseY-1)*ts + ts/2) < baseY*ts → BEHIND ✓
    //
    // All tiles of the same object's vertical stack share the base depth (Gather.town Y-sort).
    // The crawl STOPS when the tile below belongs to a DIFFERENT tileset — this prevents
    // adjacent separate objects in the same column from merging into one wrong depth group.
    const getDepth = (x, y) => {
      if (!solidSet.has(`${x},${y}`)) return 1;
      const id0 = solidTileIds.get(`${x},${y}`) ?? 0;
      const ts0 = getTsName(id0);

      // Crawl DOWN to find baseY of this object's stack.
      // Going downward, tile IDs must strictly INCREASE.
      // Stop at tileset boundary OR non-increasing IDs (separate adjacent objects).
      let baseY = y;
      let prevId = id0;
      while (solidSet.has(`${x},${baseY + 1}`)) {
        const nextId = solidTileIds.get(`${x},${baseY + 1}`) ?? 0;
        const nextTs = getTsName(nextId);
        if (ts0 !== nextTs || nextId <= prevId) break;
        prevId = nextId;
        baseY++;
      }

      return baseY * this.tileSize;
    };

    // Pass 2 — one sprite per tile with the correct depth.
    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const tileIndex = layerData.rows[y]?.[x] ?? 0;
        if (!tileIndex) continue;
        const ts = this.resolveTilesetByGid(tileIndex);
        if (!ts) continue;

        const sprite = this.add.sprite(
          x * this.tileSize,
          y * this.tileSize,
          ts.key,
          tileIndex - ts.firstgid
        );
        sprite.setOrigin(0, 0);
        sprite.setDepth(getDepth(x, y));
      }
    }
  }

  buildInteractionObjects() {
    return TOGETHER_LAYOUT.interactions.map((item) => ({
      ...item,
      interactionZone: new Set(item.interactionZone),
      positions: new Map(item.interactionZone.map((zoneKey) => [zoneKey, item.snapPosition])),
      requiresKeyPress: true,
    }));
  }

  rebuildWallCollision() {
    this.blocked = this.buildBlockedMap();
  }

  resolveTilesetByGid(gid) {
    if (!gid || gid <= 0) return null;
    if (this.tilesetByGidCache.has(gid)) {
      const cached = this.tilesetByGidCache.get(gid);
      return cached || null;
    }

    const found = this.validTilesets.find(
      (tileset) => tileset.firstgid <= gid && gid <= tileset.lastgid,
    );
    this.tilesetByGidCache.set(gid, found || false);
    return found || null;
  }

  buildBlockedMap() {
    const blocked = Array(this.mapHeight).fill(null).map(() => Array(this.mapWidth).fill(false));
    const explicitWalkableTiles = [
      [25, 24], // music room: stray blocker above the cassette shelf
      [21, 28], // music room: stray blocker on the left side of the rug
      [25, 28], // music room: stool top should not block, only its base tile should
      [42, 38], // study room: same standalone decor pattern as the music-room rug-side blocker
    ];

    // ── Tileset firstgid reference (from together-final.tmx) ─────────────────
    // ground.tsx=1–1024      random.tsx=1025–2048    furniture.tsx=2049–2560
    // open_tileset_2x=2561–9400  floors=9401–11448   house_inside=11449–11672
    // open_tileset.old=11673–12242  movie=12243–12260  sofa=12261–12270
    // wall1=12271   windows=12272–17391   garden=17392–18415
    // movie_decor=18416–18428   study+gaming furniture=18429–18504
    // labels (Alphabet, GamesLabel, VideoLabel…)=18510+
    // ─────────────────────────────────────────────────────────────────────────

    // Read tile index from Phaser layer using getTileAt() — the Phaser-native API.
    const collectBlocked = (layerName, shouldBlock) => {
      const layer = this.layers[layerName];
      if (!layer) return;
      for (let y = 0; y < this.mapHeight; y++) {
        for (let x = 0; x < this.mapWidth; x++) {
          const tile = layer.getTileAt(x, y);
          if (!tile || tile.index <= 0) continue;
          if (shouldBlock && !shouldBlock(tile.index)) continue;
          blocked[y][x] = true;
        }
      }
    };

    // walls layer — trust ALL non-empty tiles as solid.
    // The map designer places only wall/fence/boundary tiles on this layer.
    collectBlocked('walls');

    // objects layer — Gather.town bottom-row-only collision for most objects.
    // Only the BASE tile of each vertical object stack blocks movement so the
    // character can walk "behind" tall furniture (Y-sort style).
    // Exception: movie-room objects (sofa, screen, almirahs) are fully blocked
    // on every row so the character cannot walk into them from any direction.
    //
    // NOT solid: ground.tsx (1-1024), floors.tsx (9401-11448), labels (18510+)
    const isFloorOrLabel = (id) =>
      (id >= 1 && id <= 1024) ||
      (id >= 9401 && id <= 11448) ||
      (id >= 18510);

    // Movie-room tilesets that must be fully solid on every row.
    // movie=12243-12260  sofa=12261-12270
    // movie_room_decor1=18416-18422  movie_room_decor2=18423-18428
    const isMovieRoomTile = (id) =>
      (id >= 12243 && id <= 12270) ||
      (id >= 18416 && id <= 18428);

    // Pass 1 — collect all solid tiles and their IDs.
    const solidSet = new Set();
    const solidTileIds = new Map();
    const objectsLayerData = this.layerData.get('objects');
    if (objectsLayerData) {
      for (let y = 0; y < this.mapHeight; y++) {
        for (let x = 0; x < this.mapWidth; x++) {
          const tileIndex = objectsLayerData.rows[y]?.[x] ?? 0;
          if (tileIndex > 0 && !isFloorOrLabel(tileIndex) && this.resolveTilesetByGid(tileIndex)) {
            const key = `${x},${y}`;
            solidSet.add(key);
            solidTileIds.set(key, tileIndex);
          }
        }
      }
    }

    const getTsName = (id) => {
      if (!id || id <= 0) return null;
      const ts = this.resolveTilesetByGid(id);
      return ts?.name ?? null;
    };

    // Tables should never be walkable on their top surface.
    const isTableTile = (id) => {
      const tsName = getTsName(id);
      return typeof tsName === 'string' && /table/i.test(tsName);
    };

    // Legacy `open_tileset.old` furniture includes flat-top props (tables/desks)
    // where bottom-row-only blocking lets avatars stand "on" top.
    // Treat these as fully solid to avoid walk-over glitches.
    const isLegacyOpenTilesetObject = (id) => getTsName(id) === 'open_tileset.old';

    // Pass 2 — block tiles.
    // Movie-room tiles: block every row (fully solid, no walk-through).
    // Tables + legacy open_tileset.old furniture: fully solid as well.
    // All other objects: block only the BASE row (Y-sort style — allows walking behind).
    for (const key of solidSet) {
      const [x, y] = key.split(',').map(Number);
      const thisId = solidTileIds.get(key) ?? 0;
      if (
        isMovieRoomTile(thisId) ||
        isTableTile(thisId) ||
        isLegacyOpenTilesetObject(thisId)
      ) {
        blocked[y][x] = true;
        continue;
      }
      const belowKey = `${x},${y + 1}`;
      if (!solidSet.has(belowKey)) {
        blocked[y][x] = true;
      } else {
        const belowId = solidTileIds.get(belowKey) ?? 0;
        const thisTs = getTsName(thisId);
        const belowTs = getTsName(belowId);
        if (thisTs !== belowTs || belowId <= thisId) blocked[y][x] = true;
      }
    }

    // Trunk layer — all tree-trunk tiles are solid.
    collectBlocked('Trunk');

    // tree layer — scan for solid objects placed here by the map designer
    // (e.g. BookShelf at study room, window tiles at top boundary).
    // Exclude canopy tilesets: ground.tsx (1-1024), random.tsx (1025-2048),
    // open_tileset_2x (2561-9400) — those are visual-only canopy/outdoor tiles.
    collectBlocked('tree', (id) => !(id >= 1 && id <= 2048) && !(id >= 2561 && id <= 9400));

    // Unblock explicit interaction zones from the layout definition.
    TOGETHER_LAYOUT.interactions.forEach((item) => {
      item.interactionZone.forEach((zoneKey) => {
        const [gx, gy] = zoneKey.split(',').map(Number);
        if (blocked[gy]?.[gx] != null) blocked[gy][gx] = false;
      });
      const [snapX, snapY] = item.snapPosition;
      if (blocked[snapY]?.[snapX] != null) blocked[snapY][snapX] = false;
    });

    explicitWalkableTiles.forEach(([gx, gy]) => {
      if (blocked[gy]?.[gx] != null) blocked[gy][gx] = false;
    });

    return blocked;
  }

  findSpawnTile() {
    const characterGender = this.sceneData?.character?.gender || 'male';
    const preferred = getTogetherSpawnTile(characterGender, (x, y) => this.canMoveTo(x, y));
    if (this.canMoveTo(preferred.x, preferred.y)) {
      return this.toWorldPoint(preferred.x, preferred.y);
    }
    for (let ty = 0; ty < this.mapHeight; ty++) {
      for (let tx = 0; tx < this.mapWidth; tx++) {
        if (this.canMoveTo(tx, ty)) {
          return this.toWorldPoint(tx, ty);
        }
      }
    }
    return { x: this.tileSize / 2, y: this.tileSize / 2 };
  }

  findSpawnTileFromZone(tileBounds) {
    if (!tileBounds) return null;

    const centerX = Math.floor((tileBounds.x1 + tileBounds.x2) / 2);
    const primaryCandidates = [
      { x: centerX, y: tileBounds.y2 + 1 },
      { x: centerX - 1, y: tileBounds.y2 + 1 },
      { x: centerX + 1, y: tileBounds.y2 + 1 },
      { x: centerX, y: tileBounds.y2 + 2 },
      { x: tileBounds.x1, y: tileBounds.y2 + 1 },
      { x: tileBounds.x2, y: tileBounds.y2 + 1 },
    ];

    for (const candidate of primaryCandidates) {
      if (this.canMoveTo(candidate.x, candidate.y)) {
        return candidate;
      }
    }

    for (let radius = 0; radius <= 3; radius++) {
      for (let gy = tileBounds.y1 - radius; gy <= tileBounds.y2 + radius + 1; gy++) {
        for (let gx = tileBounds.x1 - radius; gx <= tileBounds.x2 + radius; gx++) {
          if (this.canMoveTo(gx, gy)) {
            return { x: gx, y: gy };
          }
        }
      }
    }

    return null;
  }

  toWorldPoint(gx, gy) {
    return {
      x: gx * this.tileSize + this.tileSize / 2,
      y: gy * this.tileSize + this.tileSize / 2,
    };
  }

  toTilePoint(worldX, worldY) {
    return {
      gx: Math.floor(worldX / this.tileSize),
      gy: Math.floor(worldY / this.tileSize),
    };
  }

  findNearestWalkableTile(originGx, originGy, maxRadius = 8) {
    if (this.canMoveTo(originGx, originGy)) {
      return { gx: originGx, gy: originGy };
    }

    for (let radius = 1; radius <= maxRadius; radius++) {
      for (let gy = originGy - radius; gy <= originGy + radius; gy++) {
        for (let gx = originGx - radius; gx <= originGx + radius; gx++) {
          const onRingEdge =
            Math.abs(gx - originGx) === radius || Math.abs(gy - originGy) === radius;
          if (!onRingEdge) continue;
          if (this.canMoveTo(gx, gy)) {
            return { gx, gy };
          }
        }
      }
    }

    return null;
  }

  resolveInitialPosition(savedPosition, fallbackPosition) {
    if (
      savedPosition &&
      Number.isFinite(savedPosition.x) &&
      Number.isFinite(savedPosition.y)
    ) {
      const savedTile = this.toTilePoint(savedPosition.x, savedPosition.y);
      if (this.canMoveTo(savedTile.gx, savedTile.gy)) {
        return {
          x: savedPosition.x,
          y: savedPosition.y,
        };
      }

      const nearestSavedWalkable = this.findNearestWalkableTile(
        savedTile.gx,
        savedTile.gy,
        8,
      );
      if (nearestSavedWalkable) {
        return this.toWorldPoint(nearestSavedWalkable.gx, nearestSavedWalkable.gy);
      }
    }

    if (
      fallbackPosition &&
      Number.isFinite(fallbackPosition.x) &&
      Number.isFinite(fallbackPosition.y)
    ) {
      const fallbackTile = this.toTilePoint(fallbackPosition.x, fallbackPosition.y);
      if (this.canMoveTo(fallbackTile.gx, fallbackTile.gy)) {
        return fallbackPosition;
      }

      const nearestFallbackWalkable = this.findNearestWalkableTile(
        fallbackTile.gx,
        fallbackTile.gy,
        16,
      );
      if (nearestFallbackWalkable) {
        return this.toWorldPoint(nearestFallbackWalkable.gx, nearestFallbackWalkable.gy);
      }
    }

    return { x: this.tileSize / 2, y: this.tileSize / 2 };
  }

  canMoveTo(gx, gy) {
    if (gx < 0 || gx >= this.mapWidth || gy < 0 || gy >= this.mapHeight) return false;
    return !(this.blocked[gy]?.[gx]);
  }

  getAvatarCollisionRadius() {
    return Math.max(10, Math.floor(this.tileSize * 0.42));
  }

  canOccupyWorldPosition(worldX, worldY) {
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return false;
    if (!this.remoteAvatars || this.remoteAvatars.size === 0) return true;

    const bodyCollisionRadius = this.getAvatarCollisionRadius();
    const bodyCollisionRadiusSq = bodyCollisionRadius * bodyCollisionRadius;

    for (const avatar of this.remoteAvatars.values()) {
      if (!avatar) continue;

      const avatarX = Number.isFinite(avatar.targetX) ? avatar.targetX : avatar.x;
      const avatarY = Number.isFinite(avatar.targetY) ? avatar.targetY : avatar.y;
      if (!Number.isFinite(avatarX) || !Number.isFinite(avatarY)) continue;

      const dx = worldX - avatarX;
      const dy = worldY - avatarY;
      if (dx * dx + dy * dy < bodyCollisionRadiusSq) {
        return false;
      }
    }

    return true;
  }

  getZoneAt(gx, gy) {
    for (const featureZone of this.featureZones || []) {
      if (!featureZone?.backendZone || !featureZone.tileBounds) continue;
      const { x1, y1, x2, y2 } = featureZone.tileBounds;
      if (gx >= x1 && gx <= x2 && gy >= y1 && gy <= y2) {
        return featureZone.backendZone;
      }
    }

    for (const z of TOGETHER_LAYOUT.zones) {
      if (gx >= z.x && gx < z.x + z.width && gy >= z.y && gy < z.y + z.height) {
        return z.id;
      }
    }
    return null;
  }

  updateZoneState(gx, gy) {
    const socket = this.sceneData?.socket;
    if (!socket) return;
    const zone = this.getZoneAt(gx, gy);

    // ── Zone LEAVE is immediate ───────────────────────────────────────────────
    if (zone === null && this.currentZone !== null) {
      this._pendingZone = null;
      this._pendingZoneFrames = 0;
      socket.emit('zone:leave', {});
      this.currentZone = null;
      return;
    }

    // ── No change ─────────────────────────────────────────────────────────────
    if (zone === this.currentZone) {
      // Still inside the same confirmed zone — reset any pending counter
      this._pendingZone = null;
      this._pendingZoneFrames = 0;
      return;
    }

    // ── Zone ENTER debounce (~0.3 s at 60 fps) ────────────────────────────────
    // Require 20 consecutive frames in the new zone before confirming entry.
    // This prevents a single boundary tile touch from firing zone:enter.
    const ENTER_FRAMES = 30;
    if (zone !== null) {
      if (zone === this._pendingZone) {
        this._pendingZoneFrames += 1;
        if (this._pendingZoneFrames < ENTER_FRAMES) return; // not confirmed yet
      } else {
        // Different new zone — restart counter
        this._pendingZone = zone;
        this._pendingZoneFrames = 1;
        return;
      }
    }

    // ── Confirmed: commit the transition ─────────────────────────────────────
    this._pendingZone = null;
    this._pendingZoneFrames = 0;
    if (this.currentZone) socket.emit('zone:leave', {});
    this.currentZone = zone || null;
    if (zone) socket.emit('zone:enter', { zone });
  }

  triggerFeatureZone(featureZone) {
    if (!featureZone) return;
    const onFeatureZoneChange = this.sceneData?.onFeatureZoneChange;
    if (typeof onFeatureZoneChange === 'function') {
      onFeatureZoneChange(featureZone);
      return;
    }
    const socket = this.sceneData?.socket;
    if (socket?._featureZoneCallback) {
      socket._featureZoneCallback(featureZone);
      return;
    }
    socket?._zoneCallback?.(featureZone.id);
  }

  requestInteract() {
    this.interactionManager?.requestInteract?.();
  }

  reportInteractableZone(payload = null, force = false) {
    const onInteractableZoneChange = this.sceneData?.onInteractableZoneChange;
    if (typeof onInteractableZoneChange !== 'function') return;

    const key = payload
      ? `${payload.type || 'zone'}:${payload.id || payload.zone || payload.backendZone || payload.hintText || 'unknown'}`
      : null;

    if (!force && key === this.lastInteractableZoneKey) return;
    this.lastInteractableZoneKey = key;
    onInteractableZoneChange(payload);
  }

  emitMovementState(_time, force = false) {
    const socket = this.sceneData?.socket;
    if (!socket || !this.myAvatar) return;
    const now = Date.now();
    if (!force && now - this.lastMoveEmitAt < MOVE_EMIT_INTERVAL_MS) return;
    const payload = {
      x: Number(this.myAvatar.x.toFixed(2)),
      y: Number(this.myAvatar.y.toFixed(2)),
      direction: this.avatarDirection,
      emote: this.avatarEmote,
      gender: this.myAvatar.gender || 'male',
      selectedCharacterId: this.myAvatar.characterId || null,
    };
    const samePayload =
      !force &&
      this.lastMovePayload &&
      this.lastMovePayload.x === payload.x &&
      this.lastMovePayload.y === payload.y &&
      this.lastMovePayload.direction === payload.direction &&
      this.lastMovePayload.emote === payload.emote;

    if (samePayload && now - this.lastPresenceEmitAt < PRESENCE_HEARTBEAT_MS) {
      return;
    }

    this.lastMoveEmitAt = now;
    this.lastPresenceEmitAt = now;
    this.lastMovePayload = payload;
    socket.emit('move', payload);
    // Save position to localStorage whenever movement state changes
    this.savePositionToLocalStorage();
  }

  createPlayer(worldX, worldY, character = {}, name = '') {
    const container = this.add.container(worldX, worldY);
    const palette = character.palette || 'default';
    // Prefer the unified character ID; fall back to legacy gender string
    const characterId = character.selectedCharacterId || character.gender || 'male';
    const g = drawPixelCharacter(this, 0, 0, palette, 'down', characterId, 0, null, false);
    container.add(g);
    container.characterGraphic = g;
    container.palette = palette;
    container.characterId = characterId;
    // Keep gender for backward-compat payloads received from old clients
    container.gender = character.gender || 'male';

    // Scene-level nametag — NOT a container child so it always renders above tiles.
    // Position is synced every frame in _syncRoomNametags().
    if (name) {
      const nameTxt = this.add.text(0, 0, name, {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#ffffff',
        backgroundColor: '#00000099',
        padding: { x: 5, y: 2 },
        resolution: 2,
      }).setOrigin(0.5, 1).setDepth(10001).setVisible(false);
      container._nameTxt = nameTxt;
    }

    return container;
  }

  updatePlayerVisual(direction, isWalking) {
    this.avatarDirection = direction;
    const frame = this.movementController ? this.movementController.getWalkFrame() : 0;
    this.avatarWalkFrame = frame;
    const emote = this.stateMachine.isInteracting() ? 'sitting' : null;
    this.avatarEmote = emote;
    if (!this.myAvatar?.characterGraphic) return;
    const g = this.myAvatar.characterGraphic;
    g.destroy();
    const palette = this.myAvatar.palette || 'default';
    const characterId = this.myAvatar.characterId || this.myAvatar.gender || 'male';
    const newG = drawPixelCharacter(this, 0, 0, palette, direction, characterId, isWalking ? frame : 0, emote, isWalking);
    this.myAvatar.add(newG);
    this.myAvatar.characterGraphic = newG;
  }

  update(time, delta) {
    if (!this.myAvatar || !this.movementController || !this.interactionManager) return;
    this.updateCameraDrag();
    if (!this.controlsLocked) this._updatePlayerProximity();
    const gx = Math.floor(this.myAvatar.x / this.tileSize);
    const gy = Math.floor(this.myAvatar.y / this.tileSize);
    this.updateFeatureHintBordersVisibility(gx, gy, this.myAvatar.x, this.myAvatar.y);
    this.updateLandingGuide(gx, gy);
    this.updateZoneState(gx, gy);
    const result = this.interactionManager.update(gx, gy, this.myAvatar.x, this.myAvatar.y);

    if (result?.mobileAction) {
      this.reportInteractableZone(result.mobileAction);
    } else if (result?.featureZone) {
      this.reportInteractableZone({
        type: 'feature',
        id: result.featureZone.id || null,
        zone: result.featureZone.zone || null,
        backendZone: result.featureZone.backendZone || null,
        hintText: result.featureZone.hintText || null,
      });
    } else if (result?.inZone && result?.object) {
      this.reportInteractableZone({
        type: 'object',
        id: result.object.id || null,
        hintText: this.interactionManager.getHintText(result.object) || null,
      });
    } else {
      this.reportInteractableZone(null);
    }

    if (result.triggerFeatureZone && result.featureZone) {
      this.triggerFeatureZone(result.featureZone);
    }
    if (result.shouldLock && result.position) {
      this.stateMachine.enterInteracting(result.object?.id);
      this.tweens.add({
        targets: this.myAvatar,
        x: result.position[0] * this.tileSize + this.tileSize / 2,
        y: result.position[1] * this.tileSize + this.tileSize / 2,
        duration: 200,
        onComplete: () => this.updatePlayerVisual(this.avatarDirection, false),
      });
    }
    this.movementController.update(delta);
    this.updateRemoteAvatarSmoothing(delta);
    this._syncRoomNametags();
    if (!this.isCameraDragging && this.isCameraPinned && this.movementController.getIsWalking()) {
      this.startCameraFollow();
    }
    this.applyAvatarDepth(this.myAvatar);
    this.updateLocalVisualOverlapNudge();
    this.emitMovementState(time);
  }

  // Sync scene-level nametag text objects to their avatar's world position every frame.
  // Nametags are NOT container children so they always render above tile layers.
  _syncRoomNametags() {
    const NAMETAG_OFFSET_Y = -52; // px above avatar feet (character is ~48px tall at 1.5× zoom)
    this.remoteAvatars.forEach((avatar) => {
      if (!avatar._nameTxt) return;
      avatar._nameTxt
        .setPosition(Math.round(avatar.x), Math.round(avatar.y + NAMETAG_OFFSET_Y))
        .setVisible(true);
    });
  }

  // ── Proximity Chat ─────────────────────────────────────────────────────────

  /** Builds the [E] CHAT card and attaches it flat to the local player container. */
  _buildProxHint() {
    if (!this.myAvatar) return;
    const ts = this.tileSize;
    const hintY = -(ts * 2.55); // sit above the InteractionManager hint (~-ts*1.85)
    const keyW = 14; const keyH = 11; const gap = 5; const totalH = 18;

    const actionObj = this.add.text(0, 0, 'CHAT', {
      fontSize: '7px', fontFamily: '"Press Start 2P", monospace',
      color: '#000000', resolution: 2,
    }).setOrigin(0, 0.5);
    actionObj.setScale(1 / (this.cameras?.main?.zoom || 1));

    const keyObj = this.add.text(0, 0, 'E', {
      fontSize: '6px', fontFamily: '"Press Start 2P", monospace',
      color: '#000000', resolution: 2,
    }).setOrigin(0.5, 0.5);
    keyObj.setScale(1 / (this.cameras?.main?.zoom || 1));

    const totalW = keyW + gap + actionObj.width + 8;
    const halfW = totalW / 2;

    const bg = this.add.graphics();
    bg.fillStyle(0x000000, 1);
    bg.fillRect(-halfW + 2, -totalH / 2 + 2, totalW, totalH); // shadow
    bg.fillStyle(0xffffff, 0.97);
    bg.fillRect(-halfW, -totalH / 2, totalW, totalH);
    bg.lineStyle(2, 0x000000, 1);
    bg.strokeRect(-halfW, -totalH / 2, totalW, totalH);
    bg.fillStyle(0xffd12b, 1);
    bg.fillRect(-halfW, -keyH / 2, keyW, keyH);
    bg.strokeRect(-halfW, -keyH / 2, keyW, keyH);

    // Position each object relative to myAvatar (flat — no nested container)
    bg.setPosition(0, hintY);
    keyObj.setPosition(-halfW + keyW / 2, hintY);
    actionObj.setPosition(-halfW + keyW + gap, hintY);

    // Start invisible
    bg.setAlpha(0);
    keyObj.setAlpha(0);
    actionObj.setAlpha(0);

    this.myAvatar.add([bg, keyObj, actionObj]);
    this._proxHintBg = bg;
    this._proxHintKey = keyObj;
    this._proxHintLabel = actionObj;
  }

  /** Called every frame — finds the nearest remote avatar and manages the prompt. */
  _updatePlayerProximity() {
    const hints = [this._proxHintBg, this._proxHintKey, this._proxHintLabel];
    const hasHints = hints.every(Boolean);

    if (!this.myAvatar || !this.eKey || !this.remoteAvatars?.size) {
      if (this._proxAvatar) {
        this._proxAvatar = null;
        if (hasHints) {
          hints.forEach((h) => this.tweens.killTweensOf(h));
          hints.forEach((h) => h.setAlpha(0));
        }
      }
      return;
    }

    let nearest = null;
    let nearestDist2 = PLAYER_CHAT_RADIUS * PLAYER_CHAT_RADIUS;
    for (const [, avatar] of this.remoteAvatars) {
      const dx = this.myAvatar.x - avatar.x;
      const dy = this.myAvatar.y - avatar.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearestDist2) { nearestDist2 = d2; nearest = avatar; }
    }

    // Use _avatarId (always set as Map key) for a reliable comparison
    const prevId = this._proxAvatar?._avatarId ?? null;
    const nextId = nearest?._avatarId ?? null;
    if (prevId !== nextId) {
      this._proxAvatar = nearest;
      if (hasHints) {
        hints.forEach((h) => this.tweens.killTweensOf(h));
        this.tweens.add({ targets: hints, alpha: nearest ? 1 : 0, duration: 150 });
      }
    }

    if (nearest && Phaser.Input.Keyboard.JustDown(this.eKey)) {
      const cb = this.sceneData?.onProximityChat;
      if (typeof cb === 'function') {
        cb({ userId: nearest._userId, socketId: nearest._avatarId, gender: nearest.gender || 'male' });
      }
    }
  }

  shutdown() {
    this.reportInteractableZone(null, true);
    this.events.off('controls:lock-changed', this.handleControlsLockChanged, this);
    if (this.bakedStaticLayers?.length) {
      this.bakedStaticLayers.forEach((layer) => layer?.destroy());
      this.bakedStaticLayers = [];
    }
    if (this.featureHighlights?.length) {
      this.featureHighlights.forEach((highlight) => {
        highlight?.visuals?.forEach((item) => item?.destroy());
      });
      this.featureHighlights = [];
    }
    this.landingGuideArrow?.destroy();
    this.landingGuideGlow?.destroy();
    this.landingGuideText?.destroy();
    this.landingGuideArrow = null;
    this.landingGuideGlow = null;
    this.landingGuideText = null;
    this.landingGuide = null;
    this.destroyMobileVirtualJoystick();
    this._proxHintBg = null;
    this._proxHintKey = null;
    this._proxHintLabel = null;
    this._proxAvatar = null;
  }

  updateRemoteAvatarVisual(avatar, direction, emote, isWalking) {
    if (!avatar) return;

    const walkFrame = isWalking
      ? Math.floor((avatar._walkFrameCounter || 0) / REMOTE_WALK_FRAME_PERIOD_MS) % 2
      : 0;
    // Prefer the unified character ID; fall back to legacy gender string
    const characterId = avatar.characterId || avatar.gender || 'male';
    const expectedTexture = getCharacterSheetKey(characterId);

    if (!avatar.characterGraphic || avatar.characterGraphic.texture?.key !== expectedTexture) {
      const oldGraphic = avatar.characterGraphic;
      if (oldGraphic) oldGraphic.destroy();
      const newGraphic = drawPixelCharacter(
        this,
        0,
        0,
        avatar.palette || 'default',
        direction,
        characterId,
        walkFrame,
        emote,
        isWalking
      );
      avatar.add(newGraphic);
      avatar.characterGraphic = newGraphic;
    } else {
      avatar.characterGraphic.setFrame(getCharacterFrame(direction, emote, isWalking, walkFrame));
    }

    avatar._lastDirection = direction;
    avatar._lastEmote = emote;
    avatar._lastIsWalking = isWalking;
    avatar._lastWalkFrame = walkFrame;
  }

  updateRemoteAvatarSmoothing(delta) {
    if (!this.remoteAvatars || this.remoteAvatars.size === 0) return;

    const deltaMs = delta || 16.67;
    const alpha = 1 - Math.exp(-deltaMs / this.remoteLerpTimeMs);
    const myAvatar = this.myAvatar;
    const bodyCollisionRadius = this.getAvatarCollisionRadius();
    const bodyCollisionRadiusSq = bodyCollisionRadius * bodyCollisionRadius;
    this.remoteAvatars.forEach((avatar) => {
      if (typeof avatar.targetX !== 'number' || typeof avatar.targetY !== 'number') return;

      const prevX = avatar.x;
      const prevY = avatar.y;
      avatar.x += (avatar.targetX - avatar.x) * alpha;
      avatar.y += (avatar.targetY - avatar.y) * alpha;

      if (myAvatar) {
        const dx = avatar.x - myAvatar.x;
        const dy = avatar.y - myAvatar.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < bodyCollisionRadiusSq) {
          avatar.x = prevX;
          avatar.y = prevY;
        }
      }

      const movedDistance = Phaser.Math.Distance.Between(prevX, prevY, avatar.x, avatar.y);
      const remainingDistance = Phaser.Math.Distance.Between(avatar.x, avatar.y, avatar.targetX, avatar.targetY);
      const direction = avatar._targetDirection || avatar._lastDirection || 'down';
      const emote = avatar._targetEmote ?? avatar._lastEmote ?? null;
      const isWalking = emote !== 'sitting' && (movedDistance > 0.02 || remainingDistance > 0.4);

      if (isWalking) {
        avatar._walkFrameCounter = (avatar._walkFrameCounter || 0) + deltaMs;
      } else {
        avatar._walkFrameCounter = 0;
      }

      this.updateRemoteAvatarVisual(avatar, direction, emote, isWalking);
      this.applyAvatarDepth(avatar);
    });
  }

  upsertRemoteAvatar(payload = {}, source = 'event') {
    if (!this.remoteAvatars || !this.add) return;
    const mySocketId = this.sceneData?.socket?.id;
    const userId = payload.userId;
    const avatarId = payload.socketId || userId;
    if (!avatarId || !userId) return;
    if (mySocketId && payload.socketId === mySocketId) return;
    if (typeof payload.x !== 'number' || typeof payload.y !== 'number') return;

    const normalizedUserId = String(userId);

    // Prevent duplicate/ghost avatars for the same user when key changes
    // (e.g. snapshot keyed by userId, live move keyed by socketId after reconnect).
    this.remoteAvatars.forEach((existingAvatar, existingId) => {
      if (existingId === avatarId) return;
      if (String(existingAvatar?._userId || '') !== normalizedUserId) return;
      this.removeRemoteAvatar(existingId, normalizedUserId);
    });

    let avatar = this.remoteAvatars.get(avatarId);
    if (!avatar) {
      avatar = this.createPlayer(payload.x, payload.y, {
        selectedCharacterId: payload.selectedCharacterId || null,
        gender: payload.gender || 'male',
        palette: 'default',
      }, payload.name || '');
      this.remoteAvatars.set(avatarId, avatar);
      avatar._avatarId = String(avatarId);
      if (payload.name) {
        console.log('[RoomScene] nametag created for userId:', payload.userId, 'name:', payload.name);
      }
    } else {
      if (payload.selectedCharacterId && avatar.characterId !== payload.selectedCharacterId) {
        // Character changed live (e.g. partner updated in Settings)
        avatar.characterId = payload.selectedCharacterId;
      }

      // Update nametag when name changes
      if (payload.name) {
        if (!avatar._nameTxt) {
          // Retroactively add nametag if avatar was created before name was known
          const nameTxt = this.add.text(0, 0, payload.name, {
            fontFamily: 'monospace',
            fontSize: '11px',
            color: '#ffffff',
            backgroundColor: '#00000099',
            padding: { x: 5, y: 2 },
            resolution: 2,
          }).setOrigin(0.5, 1).setDepth(10001).setVisible(false);
          avatar._nameTxt = nameTxt;
          console.log('[RoomScene] nametag added for userId:', payload.userId, 'name:', payload.name);
        } else if (avatar._nameTxt.text !== payload.name) {
          console.log('[RoomScene] nametag updated for userId:', payload.userId, 'old:', avatar._nameTxt.text, '→ new:', payload.name);
          avatar._nameTxt.setText(payload.name);
        }
      }
    }
    avatar._userId = normalizedUserId;
    avatar._depthKey = normalizedUserId || String(avatarId);

    // Snapshot updates are only a fallback: avoid fighting fresh movement events.
    if (source === 'snapshot' && avatar.lastNetworkAt && Date.now() - avatar.lastNetworkAt < 1500) {
      return;
    }

    let targetX = payload.x;
    let targetY = payload.y;
    if (this.myAvatar) {
      const dx = targetX - this.myAvatar.x;
      const dy = targetY - this.myAvatar.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDistance = this.getAvatarCollisionRadius();
      if (dist > 0.0001 && dist < minDistance) {
        const scale = minDistance / dist;
        targetX = this.myAvatar.x + dx * scale;
        targetY = this.myAvatar.y + dy * scale;
      } else if (dist <= 0.0001) {
        const offset = this.getRemoteOverlapOffset(avatarId);
        targetX += offset.x;
        targetY += offset.y;
      }
    }

    if (typeof avatar.targetX !== 'number') avatar.targetX = targetX;
    if (typeof avatar.targetY !== 'number') avatar.targetY = targetY;
    avatar.targetX = targetX;
    avatar.targetY = targetY;
    if (!avatar.hasNetworkInit) {
      avatar.x = targetX;
      avatar.y = targetY;
      avatar.hasNetworkInit = true;
    }
    avatar.lastNetworkAt = Date.now();
    if (payload.gender) avatar.gender = payload.gender;
    this.applyAvatarDepth(avatar);

    const direction = payload.direction || 'down';
    const emote = payload.emote || null;
    avatar._targetDirection = direction;
    avatar._targetEmote = emote;

    const remainingDistance = Phaser.Math.Distance.Between(avatar.x, avatar.y, avatar.targetX, avatar.targetY);
    const isWalking = emote !== 'sitting' && remainingDistance > 0.4;
    if (!isWalking) {
      avatar._walkFrameCounter = 0;
    }
    this.updateRemoteAvatarVisual(avatar, direction, emote, isWalking);
  }

  removeRemoteAvatar(avatarId, userId = null) {
    const removedIds = [];
    const normalizedUserId =
      userId === null || userId === undefined ? null : String(userId);

    const removeById = (id) => {
      const avatar = this.remoteAvatars.get(id);
      if (!avatar) return;
      avatar._nameTxt?.destroy();
      avatar.destroy();
      this.remoteAvatars.delete(id);
      removedIds.push(id);
    };

    if (avatarId !== null && avatarId !== undefined) {
      removeById(avatarId);
    }

    if (normalizedUserId) {
      this.remoteAvatars.forEach((avatar, id) => {
        if (String(avatar?._userId || '') === normalizedUserId) {
          removeById(id);
        }
      });
    }

    if (removedIds.length === 0) return;
  }

  restorePositions(positions, options = {}) {
    if (!this.remoteAvatars || !this.add) return;
    const applySelf = options.applySelf === true;
    const source = options.source || 'snapshot';
    const snapshotOnlyMissing = options.snapshotOnlyMissing === true;
    if (!positions || typeof positions !== 'object') return;
    const myUserId = this.sceneData?.myUserId;
    const mySocketId = this.sceneData?.socket?.id;
    const entries = Object.entries(positions);

    entries.forEach(([positionKey, raw]) => {
      let p = raw;
      if (typeof raw === 'string') {
        try {
          p = JSON.parse(raw);
        } catch {
          p = null;
        }
      }

      if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return;

      const avatarId = p.socketId || positionKey;
      const isSameSocket = mySocketId && p.socketId === mySocketId;
      const isSelfWithoutSocket = !p.socketId && p.userId === myUserId;

      if (isSameSocket || isSelfWithoutSocket) {
        if (applySelf && this.myAvatar) {
          // On initial join, always check localStorage first - it's more recent than server position
          if (source === 'join') {
            const freshStoredPos = this.loadPositionFromLocalStorage();
            if (freshStoredPos) {
              return;
            }
          }

          // On subsequent updates, prioritize localStorage if it's more recent
          if (source !== 'join' && this.didRestoreFromLocalStorage && this.localRestoreUpdatedAt >= (p.updatedAt || 0)) {
            return;
          }
          this.myAvatar.x = p.x;
          this.myAvatar.y = p.y;
          this.applyAvatarDepth(this.myAvatar);
        }
      } else {
        if (snapshotOnlyMissing && this.remoteAvatars.has(avatarId)) {
          return;
        }
        this.upsertRemoteAvatar({
          socketId: avatarId,
          userId: p.userId,
          x: p.x,
          y: p.y,
          direction: p.direction || 'down',
          emote: p.emote || null,
          gender: p.gender || 'male',
          selectedCharacterId: p.selectedCharacterId || null,
          name: p.name || '',
        }, source);
      }
    });
  }
}

export default RoomScene;
