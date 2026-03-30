/**
 * MovementController — Gather-style: velocity-based, no diagonal boost,
 * stop during interaction, directional animation, clamp to map bounds, collision-safe.
 */

import Phaser from 'phaser';
import { MAP_WIDTH, MAP_HEIGHT, TILE_SIZE } from './config.js';

const JOYSTICK_DEADZONE = 0.08;
const TARGET_STOP_DISTANCE = 10;
const TARGET_RUN_MULTIPLIER = 1.2;

/**
 * @param {Phaser.Scene} scene
 * @param {Object} options
 * @param {Phaser.GameObjects.Container} options.player
 * @param {() => boolean} options.canWalk
 * @param {(gx: number, gy: number) => boolean} options.canMoveTo
 * @param {number} [options.speed=120]
 * @param {(direction: string, isWalking: boolean) => void} [options.onDirectionChange]
 */
export class MovementController {
  constructor(scene, { player, canWalk, canMoveTo, speed = 120, onDirectionChange = null }) {
    this.scene = scene;
    this.player = player;
    this.canWalk = canWalk;
    this.canMoveTo = canMoveTo;
    this.speed = speed;
    this.onDirectionChange = onDirectionChange;

    this.cursors = null;
    this.lastDirection = 'down';
    this.lastIsWalking = false;
    this.walkFrameCounter = 0;
    this.virtualJoystick = {
      active: false,
      x: 0,
      y: 0,
      magnitude: 0,
    };
    this.moveTarget = null;
  }

  /** Call from scene create() after player exists. */
  setup() {
    this.cursors = this.scene.input.keyboard.createCursorKeys();
    if (this.onDirectionChange) {
      this.onDirectionChange('down', false);
    }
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

  getDirectionFromAxes(x, y) {
    if (Math.abs(x) > Math.abs(y)) {
      return x < 0 ? 'left' : 'right';
    }
    if (Math.abs(y) > 0) {
      return y < 0 ? 'up' : 'down';
    }
    return this.lastDirection;
  }

  setJoystickInput(dx, dy, maxRadius = 1) {
    const radius = Math.max(1, maxRadius);
    const magnitudePx = Math.hypot(dx, dy);
    const clampedMagnitude = Math.min(magnitudePx, radius);
    const normalizedX = magnitudePx > 0 ? dx / radius : 0;
    const normalizedY = magnitudePx > 0 ? dy / radius : 0;

    this.virtualJoystick = {
      active: true,
      x: Phaser.Math.Clamp(normalizedX, -1, 1),
      y: Phaser.Math.Clamp(normalizedY, -1, 1),
      magnitude: Phaser.Math.Clamp(clampedMagnitude / radius, 0, 1),
    };
    this.clearMoveTarget();
  }

  clearJoystickInput() {
    this.virtualJoystick = {
      active: false,
      x: 0,
      y: 0,
      magnitude: 0,
    };
  }

  setMoveTarget(worldX, worldY) {
    if (typeof worldX !== 'number' || typeof worldY !== 'number') return;
    this.moveTarget = { x: worldX, y: worldY };
  }

  clearMoveTarget() {
    this.moveTarget = null;
  }

  getKeyboardAxes() {
    let x = 0;
    let y = 0;
    if (this.cursors?.left?.isDown) x -= 1;
    if (this.cursors?.right?.isDown) x += 1;
    if (this.cursors?.up?.isDown) y -= 1;
    if (this.cursors?.down?.isDown) y += 1;
    return { x, y };
  }

  getJoystickAxes() {
    if (!this.virtualJoystick.active || this.virtualJoystick.magnitude < JOYSTICK_DEADZONE) {
      return null;
    }

    return {
      x: this.virtualJoystick.x,
      y: this.virtualJoystick.y,
      speedMultiplier: 0.45 + this.virtualJoystick.magnitude * 0.55,
    };
  }

  getTargetAxes() {
    if (!this.moveTarget || !this.player) return null;

    const dx = this.moveTarget.x - this.player.x;
    const dy = this.moveTarget.y - this.player.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= TARGET_STOP_DISTANCE) {
      this.clearMoveTarget();
      return null;
    }

    return {
      x: dx / distance,
      y: dy / distance,
      speedMultiplier: TARGET_RUN_MULTIPLIER,
    };
  }

  /**
   * Get velocity from input. Diagonal normalized so speed is same as cardinal (no diagonal boost).
   * @param {number} dt delta in ms
   * @returns {{ vx: number, vy: number, direction: string }}
   */
  getInputVelocity(dt) {
    const keyboard = this.getKeyboardAxes();
    const joystick = this.getJoystickAxes();
    const target = this.getTargetAxes();
    const source =
      joystick ||
      (keyboard.x !== 0 || keyboard.y !== 0 ? keyboard : null) ||
      target ||
      { x: 0, y: 0, speedMultiplier: 1 };

    let x = source.x || 0;
    let y = source.y || 0;
    const direction = this.getDirectionFromAxes(x, y);

    const magnitude = Math.hypot(x, y);
    if (magnitude > 1) {
      x /= magnitude;
      y /= magnitude;
    }

    const scale = (dt / 1000) * this.speed * (source.speedMultiplier || 1);
    return {
      vx: x * scale,
      vy: y * scale,
      direction,
    };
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

    const targetOk =
      tilePassable(newX - hw, newY) &&
      tilePassable(newX + hw, newY);

    let outX = x;
    let outY = y;
    if (targetOk) {
      outX = Phaser.Math.Clamp(newX, 0, mapWidth * tileSize - 1);
      outY = Phaser.Math.Clamp(newY, 0, mapHeight * tileSize - 1);
    } else {
      const slideXOk =
        tilePassable(newX - hw, y) &&
        tilePassable(newX + hw, y);
      const slideYOk =
        tilePassable(x - hw, newY) &&
        tilePassable(x + hw, newY);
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
      this.clearMoveTarget();
      if (this.lastIsWalking && this.onDirectionChange) {
        this.onDirectionChange(this.lastDirection, false);
      }
      this.lastIsWalking = false;
      return;
    }

    const { vx, vy, direction } = this.getInputVelocity(dt);
    const isWalking = vx !== 0 || vy !== 0;

    if (direction !== this.lastDirection || isWalking !== this.lastIsWalking) {
      this.lastDirection = direction;
      this.lastIsWalking = isWalking;
      if (this.onDirectionChange) this.onDirectionChange(direction, isWalking);
    }

    if (isWalking) {
      this.walkFrameCounter += dt;
      const prevX = this.player.x;
      const prevY = this.player.y;
      this.applyMovement(vx, vy);
      if (
        this.moveTarget &&
        Math.abs(this.player.x - prevX) < 0.01 &&
        Math.abs(this.player.y - prevY) < 0.01
      ) {
        this.clearMoveTarget();
        this.lastIsWalking = false;
        if (this.onDirectionChange) this.onDirectionChange(this.lastDirection, false);
      }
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
    if (!this.cursors) return false;
    const keyboard = this.getKeyboardAxes();
    return (
      this.virtualJoystick.active && this.virtualJoystick.magnitude >= JOYSTICK_DEADZONE
    ) || Boolean(this.moveTarget) || keyboard.x !== 0 || keyboard.y !== 0;
  }
}
