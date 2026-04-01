/**
 * MovementController — Gather-style: velocity-based, no diagonal boost,
 * stop during interaction, directional animation, clamp to map bounds, collision-safe.
 */

import Phaser from 'phaser';
import { MAP_WIDTH, MAP_HEIGHT, TILE_SIZE } from './config.js';

const DIRECTIONS = ['left', 'right', 'up', 'down'];

/**
 * @param {Phaser.Scene} scene
 * @param {Object} options
 * @param {Phaser.GameObjects.Container} options.player
 * @param {() => boolean} options.canWalk
 * @param {(gx: number, gy: number) => boolean} options.canMoveTo
 * @param {(x: number, y: number) => boolean} [options.canOccupyWorldPosition]
 * @param {number} [options.speed=120]
 * @param {(direction: string, isWalking: boolean) => void} [options.onDirectionChange]
 */
export class MovementController {
  constructor(scene, { player, canWalk, canMoveTo, canOccupyWorldPosition = null, speed = 120, onDirectionChange = null }) {
    this.scene = scene;
    this.player = player;
    this.canWalk = canWalk;
    this.canMoveTo = canMoveTo;
    this.canOccupyWorldPosition = canOccupyWorldPosition;
    this.speed = speed;
    this.onDirectionChange = onDirectionChange;

    this.cursors = null;
    this.lastDirection = 'down';
    this.walkFrameCounter = 0;
    this.virtualInputEnabled = false;
    this.virtualInputState = { left: false, right: false, up: false, down: false };
  }

  /** Call from scene create() after player exists. */
  setup() {
    this.cursors = this.scene.input.keyboard.createCursorKeys();
    if (this.onDirectionChange) {
      this.onDirectionChange('down', false);
    }
  }

  setVirtualInputEnabled(enabled = false) {
    this.virtualInputEnabled = Boolean(enabled);
    if (!this.virtualInputEnabled) {
      this.virtualInputState = { left: false, right: false, up: false, down: false };
    }
  }

  setVirtualInputState(state = {}) {
    this.virtualInputState = {
      left: Boolean(state.left),
      right: Boolean(state.right),
      up: Boolean(state.up),
      down: Boolean(state.down),
    };
  }

  getMapMetrics() {
    return {
      mapWidth: this.scene.mapWidth ?? MAP_WIDTH,
      mapHeight: this.scene.mapHeight ?? MAP_HEIGHT,
      tileSize: this.scene.tileSize ?? TILE_SIZE,
    };
  }

  /**
   * Get current tile of player (feet). Assumes player origin at feet or center.
   * @returns {{ gx: number, gy: number }}
   */
  getPlayerTile() {
    const x = this.player.x;
    const y = this.player.y;
    const { tileSize } = this.getMapMetrics();
    const gx = Math.floor(x / tileSize);
    const gy = Math.floor(y / tileSize);
    return { gx, gy };
  }

  /**
   * Clamp tile to map bounds (inclusive).
   * @param {number} gx
   * @param {number} gy
   */
  clampTile(gx, gy) {
    const { mapWidth, mapHeight } = this.getMapMetrics();
    const cx = Phaser.Math.Clamp(gx, 0, mapWidth - 1);
    const cy = Phaser.Math.Clamp(gy, 0, mapHeight - 1);
    return { gx: cx, gy: cy };
  }

  /**
   * Get velocity from input. Diagonal normalized so speed is same as cardinal (no diagonal boost).
   * @param {number} dt delta in ms
   * @returns {{ vx: number, vy: number, direction: string }}
   */
  getInputVelocity(dt) {
    let vx = 0;
    let vy = 0;
    const leftPressed = Boolean(this.cursors?.left?.isDown || (this.virtualInputEnabled && this.virtualInputState.left));
    const rightPressed = Boolean(this.cursors?.right?.isDown || (this.virtualInputEnabled && this.virtualInputState.right));
    const upPressed = Boolean(this.cursors?.up?.isDown || (this.virtualInputEnabled && this.virtualInputState.up));
    const downPressed = Boolean(this.cursors?.down?.isDown || (this.virtualInputEnabled && this.virtualInputState.down));

    if (leftPressed) vx -= 1;
    if (rightPressed) vx += 1;
    if (upPressed) vy -= 1;
    if (downPressed) vy += 1;

    let direction = this.lastDirection;
    if (vx !== 0 || vy !== 0) {
      if (vy < 0) direction = 'up';
      else if (vy > 0) direction = 'down';
      else if (vx < 0) direction = 'left';
      else if (vx > 0) direction = 'right';
    }

    const scale = dt / 1000 * this.speed;
    if (vx !== 0 && vy !== 0) {
      const norm = Math.sqrt(2);
      vx = (vx / norm) * scale;
      vy = (vy / norm) * scale;
    } else {
      vx *= scale;
      vy *= scale;
    }
    return { vx, vy, direction };
  }

  /**
   * Try to move player by (vx, vy). Collision-safe: allow only if target tile passable; slide along walls.
   * @param {number} vx
   * @param {number} vy
   */
  applyMovement(vx, vy) {
    const { mapWidth, mapHeight, tileSize } = this.getMapMetrics();
    const x = this.player.x;
    const y = this.player.y;
    const cur = this.getPlayerTile();
    const newX = x + vx;
    const newY = y + vy;

    // Foot-box collision: sprite origin is (0.5, 1) so player.y IS the feet position.
    // Check only at the feet — no downward offset needed.
    // hw = half-width of the foot contact area (~7 px for 32 px tiles).
    const hw = Math.floor(tileSize * 0.22);

    const tilePassable = (px, py) => {
      const gx = Math.floor(px / tileSize);
      const gy = Math.floor(py / tileSize);
      return this.canMoveTo(gx, gy) && gx >= 0 && gx < mapWidth && gy >= 0 && gy < mapHeight;
    };

    const worldPassable = (px, py) => {
      if (!this.canOccupyWorldPosition) return true;
      return this.canOccupyWorldPosition(px, py);
    };

    const targetOk =
      tilePassable(newX - hw, newY) &&
      tilePassable(newX + hw, newY) &&
      worldPassable(newX, newY);

    let outX = x;
    let outY = y;
    if (targetOk) {
      outX = Phaser.Math.Clamp(newX, 0, mapWidth * tileSize - 1);
      outY = Phaser.Math.Clamp(newY, 0, mapHeight * tileSize - 1);
    } else {
      const slideXOk =
        tilePassable(newX - hw, y) &&
        tilePassable(newX + hw, y) &&
        worldPassable(newX, y);
      const slideYOk =
        tilePassable(x - hw, newY) &&
        tilePassable(x + hw, newY) &&
        worldPassable(x, newY);
      if (slideXOk) outX = Phaser.Math.Clamp(newX, 0, mapWidth * tileSize - 1);
      if (slideYOk) outY = Phaser.Math.Clamp(newY, 0, mapHeight * tileSize - 1);
    }
    this.player.x = outX;
    this.player.y = outY;
  }

  /**
   * Call from scene update(). Stops movement when !canWalk(); otherwise moves and updates direction.
   * @param {number} [dt] delta ms (from scene, or use 1000/60 if not passed)
   */
  update(dt = 1000 / 60) {
    if (!this.player || !this.canWalk) return;

    if (!this.canWalk()) {
      if (this.onDirectionChange) this.onDirectionChange(this.lastDirection, false);
      return;
    }

    const { vx, vy, direction } = this.getInputVelocity(dt);
    const isWalking = vx !== 0 || vy !== 0;

    if (direction !== this.lastDirection || isWalking) {
      this.lastDirection = direction;
      if (this.onDirectionChange) this.onDirectionChange(direction, isWalking);
    }

    if (isWalking) {
      this.walkFrameCounter += dt;
      this.applyMovement(vx, vy);
    } else {
      this.walkFrameCounter = 0;
    }
  }

  /** Current direction for animation. */
  getDirection() {
    return this.lastDirection;
  }

  /** Walk cycle frame index (0 or 1) for 2-frame walk. */
  getWalkFrame() {
    const period = 200;
    return Math.floor(this.walkFrameCounter / period) % 2;
  }

  getIsWalking() {
    if (!this.canWalk || !this.canWalk()) return false;
    const keyboardWalking = Boolean(
      this.cursors?.left?.isDown ||
      this.cursors?.right?.isDown ||
      this.cursors?.up?.isDown ||
      this.cursors?.down?.isDown
    );
    const virtualWalking = this.virtualInputEnabled && (
      this.virtualInputState.left ||
      this.virtualInputState.right ||
      this.virtualInputState.up ||
      this.virtualInputState.down
    );
    return Boolean(keyboardWalking || virtualWalking);
  }
}
