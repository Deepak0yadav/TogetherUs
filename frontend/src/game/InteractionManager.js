/**
 * InteractionManager — Gather-style: interaction zone + prompt UI + key trigger only.
 * No collision-triggered animation: show "Press X to interact" in zone; only on X lock movement,
 * tween to snapPosition, change state, play animation; second X exits to idle.
 */

import Phaser from 'phaser';
import { buildObjectRegistry } from './ObjectRegistry.js';

const DEFAULT_BOUNDS_SHIFT = { left: 0, right: 0, top: 0, bottom: 0 };

function isEditableElementActive() {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (!el || el === document.body) return false;
  const tagName = el.tagName?.toLowerCase();
  return (
    tagName === 'input' ||
    tagName === 'textarea' ||
    tagName === 'select' ||
    Boolean(el.isContentEditable)
  );
}

function normalizeBoundsShift(shift = {}) {
  return {
    left: Number.isFinite(shift.left) ? shift.left : 0,
    right: Number.isFinite(shift.right) ? shift.right : 0,
    top: Number.isFinite(shift.top) ? shift.top : 0,
    bottom: Number.isFinite(shift.bottom) ? shift.bottom : 0,
  };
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
    this.hintActionText = null;
    this.hintKeyText = null;
    this.hintBg = null;
    this.pendingInteractRequest = false;
  }

  requestInteract() {
    this.pendingInteractRequest = true;
  }

  /** Resolve hint text (doors have dynamic hint). */
  getHintText(obj) {
    if (obj.interactionType === 'door' && obj.doorData && this.roomCollisionManager) {
      const open = this.roomCollisionManager.isDoorOpen(obj.doorData.seg, obj.doorData.axis);
      return open ? 'Press X to Close' : 'Press X to Open';
    }
    return obj.hintText;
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

  getFeatureZoneAt(gx, gy, worldX = null, worldY = null) {
    const tileSize = this.scene?.tileSize || 32;
    for (const zone of this.featureZones) {
      if (!zone?.tileBounds) continue;
      const { x1, y1, x2, y2 } = zone.tileBounds;
      const boundsShiftPx = normalizeBoundsShift(zone.activationBoundsShiftPx || DEFAULT_BOUNDS_SHIFT);
      const hasWorldPosition = Number.isFinite(worldX) && Number.isFinite(worldY);
      const isInsideShiftedBounds = hasWorldPosition &&
        worldX >= x1 * tileSize + boundsShiftPx.left &&
        worldX <= (x2 + 1) * tileSize + boundsShiftPx.right &&
        worldY >= y1 * tileSize + boundsShiftPx.top &&
        worldY <= (y2 + 1) * tileSize + boundsShiftPx.bottom;
      const isInsideTileBounds = gx >= x1 && gx <= x2 && gy >= y1 && gy <= y2;
      if (isInsideShiftedBounds || isInsideTileBounds) {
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

    const ts = this.scene.tileSize;
    const hintY = -ts * 1.85;
    const cameraZoom = this.scene?.cameras?.main?.zoom || 1;
    const uiScale = Phaser.Math.Clamp(1 / cameraZoom, 1, 1.7);
    const prompt = String(text).trim();
    const promptMatch = prompt.match(/^press\s+x\s+to\s+(.+)$/i);
    const hasKeyPrompt = Boolean(promptMatch);
    const actionText = (promptMatch?.[1] || prompt).trim().toUpperCase();
    const actionFontSize = Math.max(7, Math.round(7 * uiScale));
    const keyFontSize = Math.max(6, Math.round(6 * uiScale));

    this.hintActionText = this.scene.add.text(0, hintY, actionText, {
      fontSize: actionFontSize,
      fontFamily: '"Press Start 2P", "Pixelify Sans", monospace',
      color: '#000000',
      resolution: 2,
    }).setOrigin(0, 0.5);
    this.hintActionText.setScale(1 / (this.scene.cameras?.main?.zoom || 1));
    this.hintActionText.setPadding(0, 1, 0, 0);

    const textGap = Math.max(5, Math.round(5 * uiScale));
    const padX = Math.max(6, Math.round(6 * uiScale));
    let keyBoxW = 0;
    let keyBoxX = 0;
    const baseTextH = this.hintActionText.height || 10;
    let keyTextH = 0;

    if (hasKeyPrompt) {
      this.hintKeyText = this.scene.add.text(0, hintY, 'X', {
        fontSize: keyFontSize,
        fontFamily: '"Press Start 2P", "Pixelify Sans", monospace',
        color: '#000000',
        resolution: 2,
      }).setOrigin(0.5, 0.5);
      this.hintKeyText.setScale(1 / (this.scene.cameras?.main?.zoom || 1));
      this.hintKeyText.setPadding(0, 0, 0, 0);

      keyBoxW = Math.max(Math.round(12 * uiScale), this.hintKeyText.width + Math.round(6 * uiScale));
      keyTextH = this.hintKeyText.height || 10;
    }

    const contentH = Math.max(baseTextH, keyTextH);
    const h = Math.max(Math.round(18 * uiScale), contentH + Math.round(8 * uiScale));
    const keyBoxH = Math.max(Math.round(10 * uiScale), keyTextH + Math.round(2 * uiScale));

    const w = this.hintActionText.width + padX * 2 + (hasKeyPrompt ? keyBoxW + textGap : 0);
    const leftX = -w / 2;

    this.hintBg = this.scene.add.graphics();
    // Pixel drop shadow
    this.hintBg.fillStyle(0x000000, 1);
    this.hintBg.fillRect(leftX + 2, hintY - h / 2 + 2, w, h);
    // Main prompt card
    this.hintBg.fillStyle(0xffffff, 0.98);
    this.hintBg.fillRect(leftX, hintY - h / 2, w, h);
    this.hintBg.lineStyle(2, 0x000000, 1);
    this.hintBg.strokeRect(leftX, hintY - h / 2, w, h);

    if (hasKeyPrompt) {
      keyBoxX = leftX + padX;
      this.hintBg.fillStyle(0xffd12b, 1);
      this.hintBg.fillRect(keyBoxX, hintY - keyBoxH / 2, keyBoxW, keyBoxH);
      this.hintBg.lineStyle(2, 0x000000, 1);
      this.hintBg.strokeRect(keyBoxX, hintY - keyBoxH / 2, keyBoxW, keyBoxH);
      this.hintKeyText.setPosition(keyBoxX + keyBoxW / 2, hintY - 0.5);
      this.hintActionText.setPosition(keyBoxX + keyBoxW + textGap, hintY);
      this.scene.myAvatar.add([this.hintBg, this.hintKeyText, this.hintActionText]);
      return;
    }

    this.hintActionText.setPosition(leftX + padX, hintY);
    this.scene.myAvatar.add([this.hintBg, this.hintActionText]);
  }

  hideHint() {
    if (this.hintActionText) {
      this.hintActionText.destroy();
      this.hintActionText = null;
    }
    if (this.hintKeyText) {
      this.hintKeyText.destroy();
      this.hintKeyText = null;
    }
    if (this.hintText) {
      this.hintText.destroy();
      this.hintText = null;
    }
    if (this.hintBg) {
      this.hintBg.destroy();
      this.hintBg = null;
    }
  }

  /**
   * Check if interact key (X) is pressed this frame.
   */
  isInteractKeyDown() {
    const key = this.scene.interactKey;
    const requested = this.pendingInteractRequest;
    this.pendingInteractRequest = false;
    if (isEditableElementActive()) return Boolean(requested);
    return Boolean(requested || (key && Phaser.Input.Keyboard.JustDown(key)));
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
  update(gx, gy, worldX = null, worldY = null) {
    const obj = this.getObjectAt(gx, gy);
    const featureZone = this.getFeatureZoneAt(gx, gy, worldX, worldY);
    const inZone = !!obj;
    const isInteracting = this.stateMachine.isInteracting();
    const isMobileDevice = Boolean(this.scene?.isMobileDevice);
    const controlsLocked = Boolean(this.scene?.controlsLocked);
    const shouldSuppressFeatureHintOnMobile = Boolean(
      featureZone && isMobileDevice
    );

    if (controlsLocked) {
      this.pendingInteractRequest = false;
      this.hideHint();
      return { inZone: false, object: null, shouldLock: false, featureZone: null };
    }

    if (isInteracting) {
      if (isMobileDevice) {
        this.hideHint();
      } else {
        this.showHint('Press X to get up');
      }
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
      return {
        inZone: false,
        object: null,
        shouldLock: true,
        mobileAction: isMobileDevice
          ? {
              type: 'state',
              id: 'get-up',
              hintText: 'Get up',
            }
          : null,
      };
    }

    if (inZone && obj) {
      if (isMobileDevice) {
        this.hideHint();
      } else {
        this.showHint(this.getHintText(obj));
      }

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
      if (shouldSuppressFeatureHintOnMobile) {
        this.hideHint();
      } else {
        this.showHint(featureZone.hintText);
      }
      if (this.isInteractKeyDown()) {
        return {
          inZone: true,
          object: null,
          shouldLock: false,
          featureZone,
          triggerFeatureZone: true,
        };
      }
      return {
        inZone: false,
        object: null,
        shouldLock: false,
        featureZone,
        triggerFeatureZone: false,
      };
    } else {
      this.hideHint();
    }

    return { inZone, object: obj, shouldLock: false, featureZone: null };
  }
}

