/**
 * RoomScene - authored TMX room scene. Renders the uploaded Tiled map,
 * keeps the existing interaction/state flow, and emits zone/movement state to the backend.
 */

import Phaser from 'phaser';
import { TILE_SIZE } from '../config.js';
import { setPlayerDepth } from '../DepthManager.js';
import { MovementController } from '../MovementController.js';
import { PlayerStateMachine } from '../PlayerStateMachine.js';
import { InteractionManager } from '../InteractionManager.js';
import {
  drawPixelCharacter,
  getCharacterFrame,
  getCharacterSheetKey,
  preloadCharacterSprites,
} from '../characters.js';
import { getTogetherMapData, TOGETHER_LAYOUT } from '../tiledMapData.js';

const CAMERA_ZOOM_DEFAULT = 1.5;
const CAMERA_ZOOM_MIN = 0.8;
const CAMERA_ZOOM_MAX = 2.5;
const CAMERA_ZOOM_STEP = 0.12;
const CAMERA_FOLLOW_LERP = 0.12;
const PLAYER_MOVE_SPEED = 160;
const REMOTE_WALK_FRAME_PERIOD_MS = 200;
const MOVE_EMIT_INTERVAL_MS = 50;
const PRESENCE_HEARTBEAT_MS = 5000;
const SNAPSHOT_SYNC_INTERVAL_MS = 1000;
const SNAPSHOT_SYNC_COOLDOWN_MS = 1200;
const TOUCH_HOLD_DELAY_MS = 140;
const DOUBLE_TAP_DELAY_MS = 300;
const DOUBLE_TAP_DISTANCE_PX = 34;
const TOUCH_JOYSTICK_RADIUS = 52;
const TOUCH_JOYSTICK_KNOB_RADIUS = 22;

class RoomScene extends Phaser.Scene {
  constructor() {
    super({ key: 'RoomScene', active: false });
    this.remoteLerpTimeMs = 90;
    this.lastRemoteMoveAt = 0;
    this.lastLocalStorageSaveAt = 0;
    this.lastPresenceEmitAt = 0;
    this.lastTapAt = 0;
    this.lastTapPoint = null;
    this.touchPointerId = null;
    this.touchHoldTimer = null;
    this.touchDownPoint = null;
    this.touchJoystickActive = false;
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
      console.log('[RoomScene] position saved to localStorage', { ...positionData, savedAt: new Date(now).toISOString() });
    } catch (err) {
      console.warn('[RoomScene] failed to save position to localStorage', err);
    }
  }

  /**
   * Load player position from localStorage if it exists and is recent
   */
  loadPositionFromLocalStorage() {
    const roomId = this.sceneData?.roomId;
    if (!roomId) {
      console.log('[RoomScene] loadPositionFromLocalStorage - no roomId available yet');
      return null;
    }
    const key = `togetheros-player-position-${roomId}`;
    try {
      const stored = localStorage.getItem(key);
      if (!stored) {
        console.log('[RoomScene] loadPositionFromLocalStorage - no stored position found', { key });
        return null;
      }
      const data = JSON.parse(stored);
      const age = Date.now() - (data.updatedAt || 0);
      // Only use localStorage position if it's less than 30 minutes old
      const MAX_AGE_MS = 30 * 60 * 1000;
      if (age > MAX_AGE_MS) {
        console.log('[RoomScene] localStorage position too old, discarding', { key, ageMs: age, maxAgeMs: MAX_AGE_MS });
        return null;
      }
      console.log('[RoomScene] loaded position from localStorage', { key, ...data, ageMs: age });
      return data;
    } catch (err) {
      console.warn('[RoomScene] failed to load position from localStorage', { key, err });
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

  init(data) {
    this.sceneData = data || {};
  }

  preload() {
    const mapData = getTogetherMapData();
    preloadCharacterSprites(this);
    mapData.tilesets.forEach((tileset) => {
      if (tileset.imageUrl && !this.textures.exists(tileset.key)) {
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
      // Fallback: if scene auto-started with empty init data, read character from Phaser registry
      if (!data.character) {
        data.character = this.game?.registry?.get('character') || { gender: 'male', palette: 'amber' };
      }
      console.log('[RoomScene] create', {
        roomId: data.roomId,
        myUserId: data.myUserId,
        socketId: data.socket?.id,
        hasInitialPositions: Boolean(data.positions),
        character: data.character,
      });
      this.remoteAvatars = new Map();
      this.mapData = getTogetherMapData();
      this.tileSize = this.mapData.tileWidth || TILE_SIZE;
      this.mapWidth = this.mapData.width;
      this.mapHeight = this.mapData.height;
      this.stateMachine = new PlayerStateMachine();
      this.layerData = new Map(this.mapData.layers.map((layer) => [layer.name, layer]));
      this.interactiveObjects = this.buildInteractionObjects();
      this.featureZones = this.mapData.featureZones || [];
      this.renderTilemap();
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
      const initialPos = savedPosition || spawn;
      this.myAvatar = this.createPlayer(initialPos.x, initialPos.y, data.character);
      this.avatarDirection = savedPosition?.direction || 'down';
      this.avatarWalkFrame = 0;
      this.avatarEmote = null;
      this.currentZone = null;
      this._pendingZone = null;       // zone being "auditioned" before confirm
      this._pendingZoneFrames = 0;    // how many consecutive frames in that zone
      this.bindSocketEvents();
      this.restorePositions(data.positions || {}, { applySelf: true, source: 'join' });

      this.interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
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
        canWalk: () => this.stateMachine.canWalk(),
        canMoveTo: (gx, gy) => this.canMoveTo(gx, gy),
        speed: PLAYER_MOVE_SPEED,
        onDirectionChange: (direction, isWalking) => this.updatePlayerVisual(direction, isWalking),
      });
      this.movementController.setup();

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
      this.cameras.main.setZoom(CAMERA_ZOOM_DEFAULT);
      this.startCameraFollow();
      this.cameras.main.roundPixels = true;
      this.setupCameraZoom();
      this.setupCameraDrag();
      this.setupTouchControls();
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.lastInteractionPromptKey = null;
        this.reportInteractionPrompt(null);
      });
    } catch (err) {
      console.error('[RoomScene] create error:', err);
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
    console.log('[RoomScene] bindSocketEvents', { roomId, socketId: socket.id, myUserId: this.sceneData?.myUserId });

    this.onAvatarMove = (payload = {}) => {
      this.lastRemoteMoveAt = Date.now();
      this.upsertRemoteAvatar(payload, 'event');
    };

    this.onAvatarLeft = ({ socketId, userId } = {}) => {
      const avatarId = socketId || userId;
      if (!avatarId && !userId) return;
      console.log('[RoomScene] avatar:left received', { roomId, socketId: socket.id, avatarId, userId });
      this.removeRemoteAvatar(avatarId, userId);
    };

    this.onRoomPositions = (positions) => {
      if (!positions || typeof positions !== 'object') return;
      this.restorePositions(positions, { applySelf: false, source: 'broadcast', snapshotOnlyMissing: false });
    };

    socket.on('avatar:move', this.onAvatarMove);
    socket.on('avatar:left', this.onAvatarLeft);
    socket.on('room:positions', this.onRoomPositions);

    this.snapshotIntervalId = setInterval(() => {
      const now = Date.now();
      const hasFreshMoveStream = now - this.lastRemoteMoveAt < SNAPSHOT_SYNC_COOLDOWN_MS;
      if (hasFreshMoveStream) {
        return;
      }

      socket.emit('room:positions', {}, (res) => {
        if (res?.error) {
          console.warn('[RoomScene] room:positions error', {
            roomId,
            socketId: socket.id,
            error: res.error,
          });
          if (roomId) {
            socket.emit('room:join', {
              roomId,
              initialPresence: {
                x: this.myAvatar?.x,
                y: this.myAvatar?.y,
                direction: this.avatarDirection || 'down',
                gender: this.myAvatar?.gender || 'male',
              },
            }, (joinRes) => {
              if (joinRes?.ok && joinRes?.positions) {
                console.log('[RoomScene] auto-rejoin success', {
                  roomId,
                  socketId: socket.id,
                  positionEntries: Object.keys(joinRes.positions || {}).length,
                });
                this.restorePositions(joinRes.positions, { applySelf: false, source: 'rejoin' });
                this.emitMovementState(Date.now(), true);
              } else if (joinRes?.error) {
                console.warn('[RoomScene] auto-rejoin failed', { roomId, socketId: socket.id, error: joinRes.error });
              }
            });
          }
          return;
        }

        if (res?.positions) {
          console.log('[RoomScene] room:positions snapshot', {
            roomId,
            socketId: socket.id,
            positionEntries: Object.keys(res.positions || {}).length,
          });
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
      this.remoteAvatars.forEach((avatar) => avatar.destroy());
      this.remoteAvatars.clear();
    });
  }

  setupCameraZoom() {
    this.handleCameraWheel = (_pointer, _gameObjects, _deltaX, deltaY) => {
      const camera = this.cameras.main;
      const nextZoom = Phaser.Math.Clamp(
        camera.zoom + (deltaY > 0 ? -CAMERA_ZOOM_STEP : CAMERA_ZOOM_STEP),
        CAMERA_ZOOM_MIN,
        CAMERA_ZOOM_MAX
      );
      if (nextZoom !== camera.zoom) {
        camera.setZoom(nextZoom);
      }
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

  setupCameraDrag() {
    this.input.mouse?.disableContextMenu();
    this.isCameraDragging = false;
    this.isCameraPinned = false;
    this.lastDragPosition = null;
  }

  isTouchPointer(pointer) {
    return Boolean(pointer?.wasTouch || pointer?.pointerType === 'touch' || pointer?.event?.pointerType === 'touch');
  }

  clearTouchHoldTimer() {
    if (!this.touchHoldTimer) return;
    this.touchHoldTimer.remove(false);
    this.touchHoldTimer = null;
  }

  ensureTouchJoystickUi() {
    if (this.touchJoystickContainer) return;

    const ring = this.add.circle(0, 0, TOUCH_JOYSTICK_RADIUS, 0xffffff, 0.12);
    ring.setStrokeStyle(2, 0xffffff, 0.22);

    const knob = this.add.circle(0, 0, TOUCH_JOYSTICK_KNOB_RADIUS, 0xffffff, 0.22);
    knob.setStrokeStyle(2, 0xffffff, 0.38);

    this.touchJoystickKnob = knob;
    this.touchJoystickContainer = this.add.container(0, 0, [ring, knob]);
    this.touchJoystickContainer.setScrollFactor(0);
    this.touchJoystickContainer.setDepth(this.mapHeight * this.tileSize + 400);
    this.touchJoystickContainer.setVisible(false);
  }

  showTouchJoystick(screenX, screenY) {
    this.ensureTouchJoystickUi();
    this.touchJoystickActive = true;
    this.touchJoystickBaseX = screenX;
    this.touchJoystickBaseY = screenY;
    this.touchJoystickContainer.setPosition(screenX, screenY);
    this.touchJoystickContainer.setVisible(true);
    if (this.touchJoystickKnob) {
      this.touchJoystickKnob.setPosition(0, 0);
    }
    this.movementController?.clearMoveTarget();
    this.movementController?.setJoystickInput(0, 0, TOUCH_JOYSTICK_RADIUS);
  }

  updateTouchJoystick(screenX, screenY) {
    if (!this.touchJoystickActive || !this.touchJoystickKnob) return;

    const delta = new Phaser.Math.Vector2(
      screenX - this.touchJoystickBaseX,
      screenY - this.touchJoystickBaseY
    );
    if (delta.length() > TOUCH_JOYSTICK_RADIUS) {
      delta.setLength(TOUCH_JOYSTICK_RADIUS);
    }

    this.touchJoystickKnob.setPosition(delta.x, delta.y);
    this.movementController?.setJoystickInput(delta.x, delta.y, TOUCH_JOYSTICK_RADIUS);
  }

  hideTouchJoystick() {
    this.clearTouchHoldTimer();
    this.touchJoystickActive = false;
    if (this.touchJoystickContainer) {
      this.touchJoystickContainer.setVisible(false);
    }
    if (this.touchJoystickKnob) {
      this.touchJoystickKnob.setPosition(0, 0);
    }
    this.movementController?.clearJoystickInput();
  }

  findNearestWalkableTile(gx, gy) {
    const clamped = this.clampTileToWorld(gx, gy);
    if (this.canMoveTo(clamped.gx, clamped.gy)) return clamped;

    for (let radius = 1; radius <= 3; radius += 1) {
      for (let y = clamped.gy - radius; y <= clamped.gy + radius; y += 1) {
        for (let x = clamped.gx - radius; x <= clamped.gx + radius; x += 1) {
          const candidate = this.clampTileToWorld(x, y);
          if (this.canMoveTo(candidate.gx, candidate.gy)) {
            return candidate;
          }
        }
      }
    }

    return null;
  }

  clampTileToWorld(gx, gy) {
    return {
      gx: Phaser.Math.Clamp(gx, 0, this.mapWidth - 1),
      gy: Phaser.Math.Clamp(gy, 0, this.mapHeight - 1),
    };
  }

  setTapMoveTarget(worldX, worldY) {
    const tileX = Math.floor(worldX / this.tileSize);
    const tileY = Math.floor(worldY / this.tileSize);
    const targetTile = this.findNearestWalkableTile(tileX, tileY);
    if (!targetTile) return;
    const point = this.toWorldPoint(targetTile.gx, targetTile.gy);
    this.movementController?.setMoveTarget(point.x, point.y);
  }

  maybeHandleDoubleTap(pointer) {
    const now = Date.now();
    const tapPoint = { x: pointer.x, y: pointer.y };
    const isSecondTap =
      this.lastTapPoint &&
      now - this.lastTapAt <= DOUBLE_TAP_DELAY_MS &&
      Phaser.Math.Distance.Between(this.lastTapPoint.x, this.lastTapPoint.y, tapPoint.x, tapPoint.y) <= DOUBLE_TAP_DISTANCE_PX;

    if (isSecondTap) {
      this.lastTapAt = 0;
      this.lastTapPoint = null;
      this.setTapMoveTarget(pointer.worldX, pointer.worldY);
      return;
    }

    this.lastTapAt = now;
    this.lastTapPoint = tapPoint;
  }

  setupTouchControls() {
    this.input.addPointer(2);
    this.ensureTouchJoystickUi();

    this.handleTouchPointerDown = (pointer) => {
      if (!this.isTouchPointer(pointer) || this.touchPointerId !== null) return;
      this.touchPointerId = pointer.id;
      this.touchDownPoint = { x: pointer.x, y: pointer.y };
      this.clearTouchHoldTimer();
      this.touchHoldTimer = this.time.delayedCall(TOUCH_HOLD_DELAY_MS, () => {
        if (this.touchPointerId !== pointer.id || !pointer.isDown) return;
        this.showTouchJoystick(this.touchDownPoint?.x ?? pointer.x, this.touchDownPoint?.y ?? pointer.y);
        this.updateTouchJoystick(pointer.x, pointer.y);
      });
    };

    this.handleTouchPointerMove = (pointer) => {
      if (!this.isTouchPointer(pointer) || pointer.id !== this.touchPointerId) return;
      if (this.touchJoystickActive) {
        this.updateTouchJoystick(pointer.x, pointer.y);
      }
    };

    this.handleTouchPointerUp = (pointer) => {
      if (!this.isTouchPointer(pointer) || pointer.id !== this.touchPointerId) return;
      const hadJoystick = this.touchJoystickActive;
      this.hideTouchJoystick();
      if (!hadJoystick) {
        this.maybeHandleDoubleTap(pointer);
      }
      this.touchPointerId = null;
      this.touchDownPoint = null;
    };

    this.input.on('pointerdown', this.handleTouchPointerDown);
    this.input.on('pointermove', this.handleTouchPointerMove);
    this.input.on('pointerup', this.handleTouchPointerUp);
    this.input.on('pointerupoutside', this.handleTouchPointerUp);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clearTouchHoldTimer();
      this.hideTouchJoystick();
      if (this.handleTouchPointerDown) {
        this.input.off('pointerdown', this.handleTouchPointerDown);
        this.handleTouchPointerDown = null;
      }
      if (this.handleTouchPointerMove) {
        this.input.off('pointermove', this.handleTouchPointerMove);
        this.handleTouchPointerMove = null;
      }
      if (this.handleTouchPointerUp) {
        this.input.off('pointerup', this.handleTouchPointerUp);
        this.input.off('pointerupoutside', this.handleTouchPointerUp);
        this.handleTouchPointerUp = null;
      }
      if (this.touchJoystickContainer) {
        this.touchJoystickContainer.destroy(true);
        this.touchJoystickContainer = null;
        this.touchJoystickKnob = null;
      }
      this.touchPointerId = null;
      this.touchDownPoint = null;
      this.lastTapPoint = null;
      this.lastTapAt = 0;
    });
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

    const tilesets = this.mapData.tilesets
      .filter((tileset) => tileset.imageUrl)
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

    // Build valid index ranges from registered tilesets to skip unregistered ones safely
    const validRanges = this.mapData.tilesets
      .filter((ts) => ts.imageUrl)
      .map((ts) => ({ first: ts.firstgid, last: ts.lastgid }));

    this.layers = {};
    const layerOrder = ['ground', 'floor', 'walls', 'objects', 'Trunk', 'tree', 'LABEL'];
    layerOrder.forEach((layerName, index) => {
      const layerData = this.layerData.get(layerName);
      if (!layerData) return;
      const layer = map.createBlankLayer(layerName, tilesets, 0, 0, this.mapWidth, this.mapHeight);
      for (let y = 0; y < layerData.height; y++) {
        for (let x = 0; x < layerData.width; x++) {
          const tileIndex = layerData.rows[y]?.[x] ?? 0;
          if (!tileIndex) continue;
          if (!validRanges.some((r) => tileIndex >= r.first && tileIndex <= r.last)) continue;
          layer.putTileAt(tileIndex, x, y);
        }
      }
      layer.setDepth(index === layerOrder.length - 1 ? this.mapHeight * this.tileSize + 100 : index * 10);
      this.layers[layerName] = layer;
    });

    // Hide the objects tilemap layer — visual rendering is handled by
    // depth-sorted individual sprites created below. The hidden layer stays
    // in memory so buildBlockedMap can still call getTileAt() on it.
    if (this.layers['objects']) this.layers['objects'].setAlpha(0);
    this._renderObjectSprites(validRanges);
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
  _renderObjectSprites(validRanges) {
    const layerData = this.layerData.get('objects');
    if (!layerData) return;

    const isFloorOrLabel = (id) =>
      (id >= 1    && id <= 1024) ||
      (id >= 9401 && id <= 11448) ||
      (id >= 18505);

    // Pass 1 — collect all solid object tiles and record their tile IDs.
    const solidSet = new Set();
    const solidTileIds = new Map(); // `x,y` -> tileIndex
    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const tileIndex = layerData.rows[y]?.[x] ?? 0;
        if (!tileIndex) continue;
        if (!validRanges.some((r) => tileIndex >= r.first && tileIndex <= r.last)) continue;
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
      const ts = this.mapData.tilesets.find((t) => t.imageUrl && t.firstgid <= id && t.lastgid >= id);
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
        if (!validRanges.some((r) => tileIndex >= r.first && tileIndex <= r.last)) continue;

        const ts = this.mapData.tilesets.find(
          (t) => t.imageUrl && t.firstgid <= tileIndex && t.lastgid >= tileIndex
        );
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

  buildBlockedMap() {
    const blocked = Array(this.mapHeight).fill(null).map(() => Array(this.mapWidth).fill(false));

    // ── Tileset firstgid reference (from together-final.tmx) ─────────────────
    // ground.tsx=1–1024      random.tsx=1025–2048    furniture.tsx=2049–2560
    // open_tileset_2x=2561–9400  floors=9401–11448   house_inside=11449–11672
    // open_tileset.old=11673–12242  movie=12243–12260  sofa=12261–12270
    // wall1=12271   windows=12272–17391   garden=17392–18415
    // movie_decor=18416–18428   study+gaming furniture=18429–18504
    // labels (Alphabet, GamesLabel, VideoLabel…)=18505+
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
    // NOT solid: ground.tsx (1-1024), floors.tsx (9401-11448), labels (18505+)
    const isFloorOrLabel = (id) =>
      (id >= 1    && id <= 1024)  ||
      (id >= 9401 && id <= 11448) ||
      (id >= 18505);

    // Movie-room tilesets that must be fully solid on every row.
    // movie=12243-12260  sofa=12261-12270
    // movie_room_decor1=18416-18422  movie_room_decor2=18423-18428
    const isMovieRoomTile = (id) =>
      (id >= 12243 && id <= 12270) ||
      (id >= 18416 && id <= 18428);

    // Pass 1 — collect all solid tiles and their IDs.
    const objLayer = this.layers['objects'];
    const solidSet = new Set();
    const solidTileIds = new Map();
    if (objLayer) {
      for (let y = 0; y < this.mapHeight; y++) {
        for (let x = 0; x < this.mapWidth; x++) {
          const tile = objLayer.getTileAt(x, y);
          if (tile && tile.index > 0 && !isFloorOrLabel(tile.index)) {
            const key = `${x},${y}`;
            solidSet.add(key);
            solidTileIds.set(key, tile.index);
          }
        }
      }
    }

    const getTsName = (id) => {
      if (!id || id <= 0) return null;
      const ts = this.mapData.tilesets.find((t) => t.imageUrl && t.firstgid <= id && t.lastgid >= id);
      return ts?.name ?? null;
    };

    // Pass 2 — block tiles.
    // Movie-room tiles: block every row (fully solid, no walk-through).
    // All other objects: block only the BASE row (Y-sort style — allows walking behind).
    for (const key of solidSet) {
      const [x, y] = key.split(',').map(Number);
      const thisId = solidTileIds.get(key) ?? 0;
      if (isMovieRoomTile(thisId)) {
        blocked[y][x] = true;
        continue;
      }
      const belowKey = `${x},${y + 1}`;
      if (!solidSet.has(belowKey)) {
        blocked[y][x] = true;
      } else {
        const belowId = solidTileIds.get(belowKey) ?? 0;
        const thisTs  = getTsName(thisId);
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

    return blocked;
  }

  findSpawnTile() {
    const characterGender = this.sceneData?.character?.gender || 'male';
    const spawnZone = (this.mapData.spawnZones || []).find((zone) => zone.gender === characterGender);
    const preferred = this.findSpawnTileFromZone(spawnZone?.tileBounds) || TOGETHER_LAYOUT.spawn;
    console.log('[RoomScene] findSpawnTile', { characterGender, spawnZoneFound: spawnZone?.id || null, preferred });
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

  canMoveTo(gx, gy) {
    if (gx < 0 || gx >= this.mapWidth || gy < 0 || gy >= this.mapHeight) return false;
    return !(this.blocked[gy]?.[gx]);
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

  reportInteractionPrompt(prompt = null) {
    const onInteractionPromptChange = this.sceneData?.onInteractionPromptChange;
    if (typeof onInteractionPromptChange !== 'function') return;

    const nextKey = prompt
      ? `${prompt.kind || 'hint'}:${prompt.id || prompt.label || 'visible'}`
      : null;

    if (this.lastInteractionPromptKey === nextKey) return;
    this.lastInteractionPromptKey = nextKey;
    onInteractionPromptChange(prompt);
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

  createPlayer(worldX, worldY, character = {}) {
    const container = this.add.container(worldX, worldY);
    const palette = character.palette || 'default';
    const gender = character.gender || 'male';
    const g = drawPixelCharacter(this, 0, 0, palette, 'down', gender, 0, null, false);
    container.add(g);
    container.characterGraphic = g;
    container.palette = palette;
    container.gender = gender;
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
    const gender = this.myAvatar.gender || 'male';
    const newG = drawPixelCharacter(this, 0, 0, palette, direction, gender, isWalking ? frame : 0, emote, isWalking);
    this.myAvatar.add(newG);
    this.myAvatar.characterGraphic = newG;
  }

  update(time, delta) {
    if (!this.myAvatar || !this.movementController || !this.interactionManager) return;
    this.updateCameraDrag();
    const gx = Math.floor(this.myAvatar.x / this.tileSize);
    const gy = Math.floor(this.myAvatar.y / this.tileSize);
    this.updateZoneState(gx, gy);
    const result = this.interactionManager.update(gx, gy);
    const nearbyFeatureZone = this.interactionManager.getFeatureZoneAt(gx, gy);
    let interactionPrompt = null;

    if (this.stateMachine.isInteracting()) {
      interactionPrompt = {
        kind: 'state',
        id: 'get-up',
        label: this.interactionManager.getDisplayHintText('Press X to get up'),
      };
    } else if (result.object && result.inZone) {
      interactionPrompt = {
        kind: 'object',
        id: result.object.id || result.object.interactionType || 'object',
        label: this.interactionManager.getDisplayHintText(
          this.interactionManager.getHintText(result.object)
        ),
      };
    } else if (nearbyFeatureZone) {
      interactionPrompt = {
        kind: 'feature',
        id: nearbyFeatureZone.id || nearbyFeatureZone.feature || 'feature',
        label: this.interactionManager.getDisplayHintText(nearbyFeatureZone.hintText),
        feature: nearbyFeatureZone.feature || null,
      };
    }

    this.reportInteractionPrompt(interactionPrompt);

    if (result.featureZone) {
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
    if (!this.isCameraDragging && this.isCameraPinned && this.movementController.getIsWalking()) {
      this.startCameraFollow();
    }
    setPlayerDepth(this.myAvatar);
    this.emitMovementState(time);
  }

  updateRemoteAvatarVisual(avatar, direction, emote, isWalking) {
    if (!avatar) return;

    const walkFrame = isWalking
      ? Math.floor((avatar._walkFrameCounter || 0) / REMOTE_WALK_FRAME_PERIOD_MS) % 2
      : 0;
    const expectedTexture = getCharacterSheetKey(avatar.gender || 'male');

    if (!avatar.characterGraphic || avatar.characterGraphic.texture?.key !== expectedTexture) {
      const oldGraphic = avatar.characterGraphic;
      if (oldGraphic) oldGraphic.destroy();
      const newGraphic = drawPixelCharacter(
        this,
        0,
        0,
        avatar.palette || 'default',
        direction,
        avatar.gender || 'male',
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
    this.remoteAvatars.forEach((avatar) => {
      if (typeof avatar.targetX !== 'number' || typeof avatar.targetY !== 'number') return;

      const prevX = avatar.x;
      const prevY = avatar.y;
      avatar.x += (avatar.targetX - avatar.x) * alpha;
      avatar.y += (avatar.targetY - avatar.y) * alpha;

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
      setPlayerDepth(avatar);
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
        gender: payload.gender || 'male',
        palette: 'default',
      });
      this.remoteAvatars.set(avatarId, avatar);
      console.log('[RoomScene] remote avatar created', {
        roomId: this.sceneData?.roomId,
        mySocketId,
        avatarId,
        userId,
      });
    }
    avatar._userId = normalizedUserId;

    // Snapshot updates are only a fallback: avoid fighting fresh movement events.
    if (source === 'snapshot' && avatar.lastNetworkAt && Date.now() - avatar.lastNetworkAt < 1500) {
      return;
    }

    let targetX = payload.x;
    let targetY = payload.y;
    if (this.myAvatar) {
      const overlap = Math.abs(targetX - this.myAvatar.x) < 1 && Math.abs(targetY - this.myAvatar.y) < 1;
      if (overlap) {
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
    setPlayerDepth(avatar);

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
    console.log('[RoomScene] remote avatar removed', {
      roomId: this.sceneData?.roomId,
      avatarId,
      userId: normalizedUserId,
      removedIds,
      remoteCount: this.remoteAvatars.size,
    });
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
    console.log('[RoomScene] restorePositions', {
      roomId: this.sceneData?.roomId,
      myUserId,
      mySocketId,
      entries: entries.length,
      source,
      didRestoreFromLocalStorage: this.didRestoreFromLocalStorage,
    });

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
        // Log when we encounter self position
        console.log('[RoomScene] restorePositions - self position found', {
          isSameSocket,
          isSelfWithoutSocket,
          applySelf,
          positionKey,
          x: p.x,
          y: p.y,
          updatedAt: p.updatedAt,
        });

        if (applySelf && this.myAvatar) {
          // On initial join, always check localStorage first - it's more recent than server position
          if (source === 'join') {
            const freshStoredPos = this.loadPositionFromLocalStorage();
            if (freshStoredPos) {
              console.log('[RoomScene] skipping server position on initial join - using fresh localStorage position', {
                serverPos: { x: p.x, y: p.y, updatedAt: p.updatedAt },
                localPos: { x: freshStoredPos.x, y: freshStoredPos.y, updatedAt: freshStoredPos.updatedAt },
              });
              return;
            }
          }
          
          // On subsequent updates, prioritize localStorage if it's more recent
          if (source !== 'join' && this.didRestoreFromLocalStorage && this.localRestoreUpdatedAt >= (p.updatedAt || 0)) {
            console.log('[RoomScene] skipping server position, using localStorage position instead', {
              source,
              serverUpdatedAt: p.updatedAt,
              localUpdatedAt: this.localRestoreUpdatedAt,
            });
            return;
          }
          this.myAvatar.x = p.x;
          this.myAvatar.y = p.y;
          setPlayerDepth(this.myAvatar);
          console.log('[RoomScene] applied server position', { source, x: p.x, y: p.y, updatedAt: p.updatedAt });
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
        }, source);
      }
    });
  }
}

export default RoomScene;
