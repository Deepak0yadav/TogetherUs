/**
 * InteractionManager — Gather-style: interaction zone + prompt UI + key trigger only.
 * No collision-triggered animation: show "Press X to interact" in zone; only on X lock movement,
 * tween to snapPosition, change state, play animation; second X exits to idle.
 */

import Phaser from 'phaser';
import { buildObjectRegistry } from './ObjectRegistry.js';

function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  return (
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)')?.matches === true
  );
}

/** Safe tile adjacent to door (for tweening player out before close). */
function getSafeTileForDoor(doorObj) {
  if (!doorObj?.doorData) return null;
  const { seg, axis } = doorObj.doorData;
  if (axis === 'v') {
    const x = seg.x - 1 >= 0 ? seg.x - 1 : seg.x + 1;
    return { gx: x, gy: seg.door.y1 };
  }
  return { gx: seg.door.x1, gy: seg.y - 1 >= 0 ? seg.y - 1 : seg.y + 1 };
}

export class InteractionManager {
  constructor(scene, stateMachine, roomCollisionManager = null, registry = null, featureZones = []) {
    this.scene = scene;
    this.stateMachine = stateMachine;
    this.roomCollisionManager = roomCollisionManager;
    this.registry = registry || buildObjectRegistry();
    this.featureZones = featureZones;
    this.hintText = null;
    this.hintBg = null;
    this.hintHitArea = null;
    this.mobileInteractRequested = false;
    this.touchDevice = isTouchDevice();
  }

  /** Resolve hint text (doors have dynamic hint). */
  getHintText(obj) {
    if (obj.interactionType === 'door' && obj.doorData && this.roomCollisionManager) {
      const open = this.roomCollisionManager.isDoorOpen(obj.doorData.seg, obj.doorData.axis);
      return open ? 'Press X to Close' : 'Press X to Open';
    }
    return obj.hintText;
  }

  getDisplayHintText(text) {
    if (!text) return text;
    return this.touchDevice ? text.replace(/^Press X\b/i, 'Press Here') : text;
  }

  /**
   * Find the object at given grid position (if any).
   */
  getObjectAt(gx, gy) {
    const key = `${gx},${gy}`;
    for (const obj of this.registry) {
      if (obj.interactionZone.has(key)) return obj;
    }
    return null;
  }

  getFeatureZoneAt(gx, gy) {
    for (const zone of this.featureZones) {
      const { x1, y1, x2, y2 } = zone.tileBounds;
      if (gx >= x1 && gx <= x2 && gy >= y1 && gy <= y2) {
        return zone;
      }
    }
    return null;
  }

  /**
   * Show floating "Press X to …" hint above player.
   */
  showHint(text) {
    this.hideHint();
    if (!text) return;

    if (this.touchDevice) {
      return;
    }

    const ts = this.scene.tileSize;
    const hintY = -ts * 2.2;
    const hintLabel = this.getDisplayHintText(text);

    this.hintText = this.scene.add.text(0, hintY, hintLabel, {
      fontSize: 11,
      fontFamily: '"Inter", system-ui',
      color: '#ffffff',
    }).setOrigin(0.5, 0.5);

    const w = this.hintText.width + 16;
    const h = 20;
    this.hintBg = this.scene.add.graphics();
    this.hintBg.fillStyle(0x1a1d28, 0.92);
    this.hintBg.fillRoundedRect(-w / 2, hintY - h / 2, w, h, 6);
    this.hintBg.lineStyle(1, 0x60a5fa, 0.7);
    this.hintBg.strokeRoundedRect(-w / 2, hintY - h / 2, w, h, 6);

    this.scene.myAvatar.add([this.hintBg, this.hintText]);
  }

  hideHint() {
    if (this.hintText) {
      this.hintText.destroy();
      this.hintText = null;
    }
    if (this.hintBg) {
      this.hintBg.destroy();
      this.hintBg = null;
    }
    if (this.hintHitArea) {
      this.hintHitArea.destroy();
      this.hintHitArea = null;
    }
  }

  /**
   * Check if interact key (X) is pressed this frame.
   */
  isInteractKeyDown() {
    const key = this.scene.interactKey;
    const keyboardPressed = key && Phaser.Input.Keyboard.JustDown(key);
    if (keyboardPressed) return true;
    if (this.mobileInteractRequested) {
      this.mobileInteractRequested = false;
      return true;
    }
    return false;
  }

  requestInteraction() {
    this.mobileInteractRequested = true;
  }

  hasDirectionalInput() {
    const cursors = this.scene?.movementController?.cursors;
    if (!cursors) return false;
    return Boolean(
      cursors.left?.isDown ||
      cursors.right?.isDown ||
      cursors.up?.isDown ||
      cursors.down?.isDown
    );
  }

  /**
   * Update: detect zone, show hint or trigger interaction.
   * @returns {{ inZone: boolean, object: object|null, shouldLock: boolean, position?: number[], tweenOutThenCloseDoor?: boolean, safeTile?: { gx: number, gy: number }, doorData?: object }}
   */
  update(gx, gy) {
    const obj = this.getObjectAt(gx, gy);
    const featureZone = this.getFeatureZoneAt(gx, gy);
    const inZone = !!obj;
    const isInteracting = this.stateMachine.isInteracting();

    if (isInteracting) {
      this.showHint('Press X to get up');
      if (this.isInteractKeyDown()) {
        this.stateMachine.enterIdle();
        this.hideHint();
        return { inZone: false, object: null, shouldLock: false };
      }
      if (this.hasDirectionalInput()) {
        this.stateMachine.enterIdle();
        this.hideHint();
        return { inZone: false, object: null, shouldLock: false };
      }
      return { inZone: false, object: null, shouldLock: true };
    }

    if (inZone && obj) {
      this.showHint(this.getHintText(obj));

      if (this.isInteractKeyDown()) {
        if (obj.interactionType === 'door' && obj.doorData && this.roomCollisionManager) {
          const isOpen = this.roomCollisionManager.isDoorOpen(obj.doorData.seg, obj.doorData.axis);
          if (isOpen && obj.doorTiles?.has(`${gx},${gy}`)) {
            this.showHint('Step away to close door');
            const safe = getSafeTileForDoor(obj);
            return { inZone, object: obj, shouldLock: false, tweenOutThenCloseDoor: true, safeTile: safe, doorData: obj.doorData };
          }
          this.roomCollisionManager.toggleDoor(obj.doorData.seg, obj.doorData.axis);
          this.scene.rebuildWallCollision?.();
          return { inZone, object: obj, shouldLock: false };
        }
        const pos = obj.interactionSnapX != null
          ? [obj.interactionSnapX, obj.interactionSnapY]
          : (obj.positions.get(`${gx},${gy}`) || obj.snapPosition);
        if (pos) {
          if (obj.interactionType === 'sit') {
            this.stateMachine.enterSitting(obj.id);
          }
          return { inZone: true, object: obj, shouldLock: true, position: pos };
        }
      }
    } else if (featureZone) {
      this.showHint(featureZone.hintText);
      if (this.isInteractKeyDown()) {
        return { inZone: true, object: null, shouldLock: false, featureZone };
      }
    } else {
      this.hideHint();
    }

    return { inZone, object: obj, shouldLock: false, featureZone: null };
  }
}
