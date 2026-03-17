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
import { drawPixelCharacter, preloadCharacterSprites } from '../characters.js';
import { getTogetherMapData, TOGETHER_LAYOUT } from '../tiledMapData.js';

const CAMERA_ZOOM_DEFAULT = 1.5;
const CAMERA_ZOOM_MIN = 0.8;
const CAMERA_ZOOM_MAX = 2.5;
const CAMERA_ZOOM_STEP = 0.12;
const CAMERA_FOLLOW_LERP = 0.12;

class RoomScene extends Phaser.Scene {
  constructor() {
    super({ key: 'RoomScene' });
  }

  init(data) {
    this.sceneData = data || {};
  }

  preload() {
    const mapData = getTogetherMapData();
    preloadCharacterSprites(this);
    mapData.tilesets.forEach((tileset) => {
      if (tileset.imageUrl && !this.textures.exists(tileset.key)) {
        this.load.image(tileset.key, tileset.imageUrl);
      }
    });
  }

  create() {
    try {
      const data = this.sceneData || {};
      this.mapData = getTogetherMapData();
      this.tileSize = this.mapData.tileWidth || TILE_SIZE;
      this.mapWidth = this.mapData.width;
      this.mapHeight = this.mapData.height;
      this.stateMachine = new PlayerStateMachine();
      this.layerData = new Map(this.mapData.layers.map((layer) => [layer.name, layer]));
      this.interactiveObjects = this.buildInteractionObjects();
      this.renderTilemap();
      this.blocked = this.buildBlockedMap();

      const spawn = this.findSpawnTile();
      this.myAvatar = this.createPlayer(spawn.x, spawn.y, data.character);

      this.interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
      this.interactionManager = new InteractionManager(this, this.stateMachine, null, this.interactiveObjects);

      this.movementController = new MovementController(this, {
        player: this.myAvatar,
        canWalk: () => this.stateMachine.canWalk(),
        canMoveTo: (gx, gy) => this.canMoveTo(gx, gy),
        speed: 120,
        onDirectionChange: (direction, isWalking) => this.updatePlayerVisual(direction, isWalking),
      });
      this.movementController.setup();

      this.lastMoveEmitAt = 0;
      this.lastMovePayload = null;
      this.avatarDirection = 'down';
      this.avatarWalkFrame = 0;
      this.avatarEmote = null;
      this.currentZone = null;
      this.updatePlayerVisual('down', false);

      const worldWidth = this.mapWidth * this.tileSize;
      const worldHeight = this.mapHeight * this.tileSize;
      this.cameras.main.setBounds(0, 0, worldWidth, worldHeight);
      this.cameras.main.setZoom(CAMERA_ZOOM_DEFAULT);
      this.startCameraFollow();
      this.cameras.main.roundPixels = true;
      this.setupCameraZoom();
      this.setupCameraDrag();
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
        this.input.off('pointerdown', this.handlePointerDown);
        this.handlePointerDown = null;
      }
      if (this.handlePointerMove) {
        this.input.off('pointermove', this.handlePointerMove);
        this.handlePointerMove = null;
      }
      if (this.handlePointerUp) {
        this.input.off('pointerup', this.handlePointerUp);
        this.input.off('gameout', this.handlePointerUp);
        this.handlePointerUp = null;
      }
    });
  }

  setupCameraDrag() {
    this.input.mouse?.disableContextMenu();
    this.isCameraDragging = false;
    this.isCameraPinned = false;
    this.lastDragPosition = null;

    const clampCameraScroll = (camera, scrollX, scrollY) => {
      const maxScrollX = Math.max(camera.bounds.x, camera.bounds.width - camera.displayWidth);
      const maxScrollY = Math.max(camera.bounds.y, camera.bounds.height - camera.displayHeight);
      camera.scrollX = Phaser.Math.Clamp(scrollX, camera.bounds.x, maxScrollX);
      camera.scrollY = Phaser.Math.Clamp(scrollY, camera.bounds.y, maxScrollY);
    };

    this.handlePointerDown = (pointer, _currentlyOver, event) => {
      if (!pointer.rightButtonDown() && event?.button !== 2) return;
      event?.preventDefault?.();
      this.isCameraDragging = true;
      this.isCameraPinned = true;
      this.lastDragPosition = new Phaser.Math.Vector2(pointer.x, pointer.y);
      this.cameras.main.stopFollow();
    };

    this.handlePointerMove = (pointer, _currentlyOver, event) => {
      const rightButtonHeld = pointer.rightButtonDown() || (event?.buttons & 2) === 2;
      if (!this.isCameraDragging || !rightButtonHeld || !this.lastDragPosition) return;
      event?.preventDefault?.();
      const camera = this.cameras.main;
      const deltaX = (pointer.x - this.lastDragPosition.x) / camera.zoom;
      const deltaY = (pointer.y - this.lastDragPosition.y) / camera.zoom;
      clampCameraScroll(camera, camera.scrollX - deltaX, camera.scrollY - deltaY);
      this.lastDragPosition.set(pointer.x, pointer.y);
    };

    this.handlePointerUp = () => {
      this.isCameraDragging = false;
      this.lastDragPosition = null;
    };

    this.input.on('pointerdown', this.handlePointerDown);
    this.input.on('pointermove', this.handlePointerMove);
    this.input.on('pointerup', this.handlePointerUp);
    this.input.on('gameout', this.handlePointerUp);
  }

  startCameraFollow() {
    if (!this.myAvatar) return;
    this.cameras.main.startFollow(this.myAvatar, true, CAMERA_FOLLOW_LERP, CAMERA_FOLLOW_LERP);
    this.isCameraPinned = false;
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

    this.layers = {};
    const layerOrder = ['ground', 'floor', 'walls', 'objects', 'above_ground'];
    layerOrder.forEach((layerName, index) => {
      const layerData = this.layerData.get(layerName);
      if (!layerData) return;
      const layer = map.createBlankLayer(layerName, tilesets, 0, 0, this.mapWidth, this.mapHeight);
      for (let y = 0; y < layerData.height; y++) {
        for (let x = 0; x < layerData.width; x++) {
          const tileIndex = layerData.rows[y]?.[x] ?? 0;
          if (!tileIndex) continue;
          layer.putTileAt(tileIndex, x, y);
        }
      }
      layer.setDepth(index === layerOrder.length - 1 ? this.mapHeight * this.tileSize + 100 : index * 10);
      this.layers[layerName] = layer;
    });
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
    const markLayerBlocked = (layerName, bounds = null) => {
      const layer = this.layerData.get(layerName);
      if (!layer) return;
      for (let gy = 0; gy < layer.height; gy++) {
        for (let gx = 0; gx < layer.width; gx++) {
          if (!layer.rows[gy][gx]) continue;
          if (
            bounds &&
            (gx < bounds.x1 || gx > bounds.x2 || gy < bounds.y1 || gy > bounds.y2)
          ) {
            continue;
          }
          blocked[gy][gx] = true;
        }
      }
    };

    markLayerBlocked('walls');
    markLayerBlocked('objects', TOGETHER_LAYOUT.interiorBounds);
    markLayerBlocked('above_ground', TOGETHER_LAYOUT.interiorBounds);

    TOGETHER_LAYOUT.interactions.forEach((item) => {
      item.interactionZone.forEach((zoneKey) => {
        const [gx, gy] = zoneKey.split(',').map(Number);
        if (blocked[gy]?.[gx] != null) blocked[gy][gx] = false;
      });
      const [snapX, snapY] = item.snapPosition;
      if (blocked[snapY]?.[snapX] != null) blocked[snapY][snapX] = false;
    });

    const spawn = TOGETHER_LAYOUT.spawn;
    if (blocked[spawn.y]?.[spawn.x] != null) blocked[spawn.y][spawn.x] = false;
    return blocked;
  }

  findSpawnTile() {
    const preferred = TOGETHER_LAYOUT.spawn;
    if (this.canMoveTo(preferred.x, preferred.y)) {
      return {
        x: preferred.x * this.tileSize + this.tileSize / 2,
        y: preferred.y * this.tileSize + this.tileSize / 2,
      };
    }
    for (let ty = 0; ty < this.mapHeight; ty++) {
      for (let tx = 0; tx < this.mapWidth; tx++) {
        if (this.canMoveTo(tx, ty)) {
          return { x: tx * this.tileSize + this.tileSize / 2, y: ty * this.tileSize + this.tileSize / 2 };
        }
      }
    }
    return { x: this.tileSize / 2, y: this.tileSize / 2 };
  }

  canMoveTo(gx, gy) {
    if (gx < 0 || gx >= this.mapWidth || gy < 0 || gy >= this.mapHeight) return false;
    if (this.blocked[gy] && this.blocked[gy][gx]) return false;
    return true;
  }

  getZoneAt(gx, gy) {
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
    if (zone === this.currentZone) return;
    if (this.currentZone) {
      socket.emit('zone:leave', {});
    }
    this.currentZone = zone || null;
    if (zone) {
      socket.emit('zone:enter', { zone });
    }
  }

  emitMovementState(time) {
    const socket = this.sceneData?.socket;
    if (!socket || !this.myAvatar) return;
    if (time - this.lastMoveEmitAt < 100) return;
    const payload = {
      x: Math.round(this.myAvatar.x),
      y: Math.round(this.myAvatar.y),
      direction: this.avatarDirection,
      emote: this.avatarEmote,
    };
    if (
      this.lastMovePayload &&
      this.lastMovePayload.x === payload.x &&
      this.lastMovePayload.y === payload.y &&
      this.lastMovePayload.direction === payload.direction &&
      this.lastMovePayload.emote === payload.emote
    ) {
      return;
    }
    this.lastMoveEmitAt = time;
    this.lastMovePayload = payload;
    socket.emit('move', payload);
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
    const emote = this.stateMachine.isInteracting() ? (this.stateMachine.state === 'sleeping' ? 'sleeping' : 'sitting') : null;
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
    const gx = Math.floor(this.myAvatar.x / this.tileSize);
    const gy = Math.floor(this.myAvatar.y / this.tileSize);
    this.updateZoneState(gx, gy);
    const result = this.interactionManager.update(gx, gy);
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
    if (!this.isCameraDragging && this.isCameraPinned && this.movementController.getIsWalking()) {
      this.startCameraFollow();
    }
    setPlayerDepth(this.myAvatar);
    this.emitMovementState(time);
  }

  restorePositions(positions) {
    if (positions && this.myAvatar && positions[this.sceneData?.myUserId]) {
      const p = positions[this.sceneData.myUserId];
      if (p && typeof p.x === 'number' && typeof p.y === 'number') {
        this.myAvatar.x = p.x;
        this.myAvatar.y = p.y;
      }
    }
  }
}

export default RoomScene;
