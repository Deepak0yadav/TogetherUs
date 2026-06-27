import Phaser from 'phaser';
import { getLobbyMapData } from './lobbyMapData';
import {
  preloadCharacterSprites,
  getLobbyCharacterSheetKey,
  getCharacterFrame,
} from './characters';

// TextureManager -> Set<textureKey> currently queued/processing.
const _tilesetsInFlightByTextureManager = new WeakMap();

function getTilesetsInFlight(scene) {
  let set = _tilesetsInFlightByTextureManager.get(scene.textures);
  if (!set) {
    set = new Set();
    _tilesetsInFlightByTextureManager.set(scene.textures, set);
  }
  return set;
}

function isLoaderBusy(scene) {
  return typeof scene.load?.isLoading === 'function'
    ? scene.load.isLoading()
    : true;
}

const AVATAR_SPEED = 210;
const NAMETAG_OFFSET_Y = -42;
const SPRITE_SCALE = 0.75;
const WALK_FRAME_MS = 180;
const ZOOM_MIN = 0.75;
const ZOOM_MAX = 2.0;
const RESPONSIVE_DEFAULT_ZOOM = 1.15;
const ZOOM_STEP = 0.003;  // zoom units per ms while key held
const ZOOM_WHEEL_STEP = 0.12;
const REMOTE_LERP_TIME_MS = 120;   // exponential smoothing window for remote avatars
const SNAPSHOT_COOLDOWN_MS = 1500; // ignore snapshot updates when live events are fresher
// Jump > this many px in one update → snap immediately rather than lerping across the gap.
// Triggered by reconnects and unusually large network delays; 5 tiles at 32 px/tile.
const REMOTE_SNAP_DISTANCE_PX = 160;
const MOBILE_JOYSTICK_RADIUS = 54;
const MOBILE_JOYSTICK_KNOB_RADIUS = 20;
const MOBILE_JOYSTICK_DEAD_ZONE = 12;
const RESPONSIVE_JOYSTICK_RADIUS = 38;
const RESPONSIVE_JOYSTICK_KNOB_RADIUS = 15;
const RESPONSIVE_JOYSTICK_DEAD_ZONE = 9;
const MOBILE_JOYSTICK_FADE_MS = 120;

// Water framing strips rendered outside the playable area on both sides
const WATER_STRIP_TILES = 0; // CSS panels in LobbyPage handle the water framing

// Layer render order: BOTTOM_LAYERS depth 0–3 (below avatars), TOP_LAYERS depth 50+ (above)
// 'hidden' is listed first so the single-layer TMX (which uses only that layer name) renders
// correctly; it remains in the collision lists too so tiles continue to block movement.
const BOTTOM_LAYERS = ['hidden', 'Ground', 'Floor', 'wall', 'Object', 'trunk', 'tree'];
const TOP_LAYERS = ['OBJECT TOP'];
const ANIMATED_OBJECT_TILESET_NAMES = new Set([
  'fountain_spritesheet',
  'pond_spritesheet',
  'lamp_spritesheet',
]);
const REPLACED_STATIC_OBJECT_TILESET_NAMES = new Set(['Fountain', 'Fountain1', 'Lamp']);
const LAMP_SPRITESHEET_TILESET_NAME = 'lamp_spritesheet';
const LEGACY_LAMP_TILESET_NAME = 'Lamp';
const SOLID_ANIMATED_COLLISION_TILESET_NAMES = new Set(['fountain_spritesheet', 'pond_spritesheet']);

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

export class LobbyScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LobbyScene' });
    // userId -> { container, targetX, targetY, _targetDirection, lastNetworkAt, _walkFrameTimer, _walkFrame }
    this._avatars = new Map();
    this._myUserId = null;
    this._myContainer = null;
    this._keys = null;
    this._onAvatarClick = null;  // callback(userId)
    this._onProximityChat = null; // callback(userId) — E key near player
    this._onMove = null;         // callback({x, y, direction})
    this._onMobileActionChange = null;
    this._moveThrottle = 0;
    this._walkFrameTimer = 0;
    this._walkFrame = 0;
    this._lastDir = 'down';
    this._blocked = null;
    this._tileSize = 32;
    this._mapWidth = 100;
    this._mapHeight = 100;
    this._tilesetData = [];
    this._layerData = new Map();
    this._tilemap = null;
    this._tilesetByGidCache = new Map();  // gid -> Tileset | false
    this._targetZoom = 1.5;   // lerp destination; cam.zoom smoothly approaches this each frame
    this._zoomDiscrete = false; // true when last wheel event was a discrete mouse click
    this._keyZoomIn = null;
    this._keyZoomOut = null;
    this._lastRemoteMoveAt = 0;           // used by LobbyPage snapshot cooldown check
    this._activeZone = null;
    this._onZoneChange = null;
    this._onFeatureInteract = null;
    this._zonePrompt = null;
    this._interactKey = null;
    this._eKey = null;
    this._proxHintBg = null;
    this._proxHintKey = null;
    this._proxHintLabel = null;
    this._proxAvatar = null;
    this._movementLocked = false;
    this._onDisabledZoneEnter = null;   // callback() fired when player enters a disabled zone
    this._disabledZoneOutline = null;   // subtle static red border (always visible)
    this._disabledZoneHighlight = null; // bright red glow shown while player is inside
    this._activeDisabledZone = null;    // currently occupied disabled zone id (edge-detect)
    this._musicDanceFloorGlow = null;
    this._musicDanceFloorActive = false;
    this._musicDanceFloorBounds = null;
    this._musicDanceFloorSpotlightActive = false;
    this._musicDanceFloorSpotlight = null;
    this._leaderboardSpotlightActive = false;
    this._leaderboardSpotlight = null;
    this._waterGfx = null;
    this._waterShimmer = null;
    this._waterShimmerState = null;
    this._waterStripW = 0;
    this._virtualJoystick = null;
    this._activeTouchPointers = new Map();
    this._pinchZoomStartDistance = 0;
    this._pinchZoomStartZoom = 0;
    this._virtualInputState = { left: false, right: false, up: false, down: false };
    this._isMobileDevice = false;
    this._usesResponsiveActionUi = false;
    this._mobileFeatureAction = null;
    this._mobileProximityAction = null;
    this._lastMobileActionKey = '';
    this._animatedObjectSprites = [];
  }

  init({ userId, onAvatarClick, onMove, onZoneChange, onFeatureInteract, onProximityChat, onDisabledZoneEnter, onMobileActionChange } = {}) {
    this._myUserId = userId;
    this._onAvatarClick = onAvatarClick;
    this._onProximityChat = onProximityChat || null;
    this._onMove = onMove;
    this._onZoneChange = onZoneChange;
    this._onFeatureInteract = onFeatureInteract;
    this._onDisabledZoneEnter = onDisabledZoneEnter ?? null;
    this._onMobileActionChange = onMobileActionChange || null;
    // Reset readiness flag on every restart so pre-create calls are queued
    this._mapReady = false;
    this._pendingAvatars = [];
    this._activeZone = null;
    this._activeDisabledZone = null;
    this._zonePrompt = null;
    this._movementLocked = false;
    this._musicDanceFloorActive = false;
    this._musicDanceFloorSpotlightActive = false;
    this._leaderboardSpotlightActive = false;
    this._virtualInputState = { left: false, right: false, up: false, down: false };
    this._activeTouchPointers = new Map();
    this._pinchZoomStartDistance = 0;
    this._pinchZoomStartZoom = 0;
    this._mobileFeatureAction = null;
    this._mobileProximityAction = null;
    this._lastMobileActionKey = '';
    this._animatedObjectSprites = [];
  }

  preload() {
    // Remove any listeners left over from a previous preload() run on the same
    // loader instance (Phaser reuses the LoaderPlugin across restarts).
    this.load.removeAllListeners('progress');
    this.load.removeAllListeners('complete');

    const mapData = getLobbyMapData();
    const tilesetsInFlight = getTilesetsInFlight(this);
    this._tileSize = mapData.tileWidth || 32;
    this._mapWidth = mapData.width;
    this._mapHeight = mapData.height;

    // LobbyPage handles the loading overlay; avoid duplicating a dark preload panel here.

    preloadCharacterSprites(this);

    mapData.tilesets
      .filter((ts) => ts.imageUrl)
      .forEach((ts) => {
        if (this.textures.exists(ts.key)) return;
        if (tilesetsInFlight.has(ts.key)) {
          if (isLoaderBusy(this)) return;
          tilesetsInFlight.delete(ts.key);
        }
        tilesetsInFlight.add(ts.key);
        const cleanup = () => tilesetsInFlight.delete(ts.key);
        this.load.once(`filecomplete-spritesheet-${ts.key}`, cleanup);
        this.load.once('complete', cleanup);
        this.load.spritesheet(ts.key, ts.imageUrl, {
          frameWidth: ts.tileWidth,
          frameHeight: ts.tileHeight,
        });
      });
  }

  create() {
    const mapData = getLobbyMapData();
    this._tileSize = mapData.tileWidth || 32;
    this._mapWidth = mapData.width;
    this._mapHeight = mapData.height;
    this._tilesetData = mapData.tilesets.filter((ts) => ts.imageUrl);
    this._layerData = new Map(mapData.layers.map((l) => [l.name, l]));

    // Set nearest filter mode on tileset textures to prevent sub-pixel bleeding and grid lines
    this._tilesetData.forEach((ts) => {
      const texture = this.textures.get(ts.key);
      if (texture?.setFilter) {
        texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
      // Disable texture smoothing to prevent grid line artifacts
      if (texture?.source?.[0]) {
        const source = texture.source[0];
        if (source.scaleMode !== undefined) {
          source.scaleMode = Phaser.ScaleModes.NEAREST;
        }
      }
    });

    const worldW = this._mapWidth * this._tileSize;
    const worldH = this._mapHeight * this._tileSize;

    try {
      this._renderTiledMap();
    } catch (e) {
      console.error('[LobbyScene] _renderTiledMap failed:', e);
    }
    this._blocked = this._buildBlockedMap();
    // Stricter blocked map used only for spawn validation (also excludes object layers)
    this._spawnBlocked = this._buildSpawnBlockedMap();

    // Water framing strips — outside [0, worldW], no effect on collision/zones
    this._waterStripW = WATER_STRIP_TILES * this._tileSize;
    this._renderWaterStrips(worldW, worldH, this._waterStripW);

    this._keys = this.input.keyboard.createCursorKeys();

    // Snaps camera scroll in postupdate (after Phaser camera follows player container)
    // to guarantee 100% pixel-aligned camera coordinates during rendering.
    this.events.on('postupdate', () => {
      // Do NOT snap the local player container — integer-rounding its sub-pixel
      // physics position every frame creates visible stutter at normal walk speeds.
      // Camera alignment is handled by applyCameraPixelSnap() below.
      this._avatars.forEach(({ container }) => {
        if (container) {
          container.x = Math.round(container.x);
          container.y = Math.round(container.y);
        }
      });
      this.applyCameraPixelSnap();
      this._syncNametags();
    });
    this._wasd = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    });
    const device = this.sys?.game?.device;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const mobileOs = Boolean(device?.os?.android || device?.os?.iOS);
    const coarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
    const touchCapable = typeof window !== 'undefined' &&
      (('ontouchstart' in window) || (navigator.maxTouchPoints > 0));
    this._isMobileDevice = Boolean(mobileUa || mobileOs || coarsePointer || touchCapable);
    const viewportWidth = typeof window !== 'undefined'
      ? Math.min(window.innerWidth || Number.MAX_SAFE_INTEGER, window.visualViewport?.width || Number.MAX_SAFE_INTEGER)
      : Number.MAX_SAFE_INTEGER;
    this._usesResponsiveActionUi = viewportWidth < 1280;
    // Don't capture movement/typing keys — let the browser pass them to focused inputs
    this.input.keyboard.removeCapture([
      Phaser.Input.Keyboard.KeyCodes.W,
      Phaser.Input.Keyboard.KeyCodes.A,
      Phaser.Input.Keyboard.KeyCodes.S,
      Phaser.Input.Keyboard.KeyCodes.D,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.SHIFT,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);

    // Zoom keys: + / = for zoom-in, - for zoom-out (both main keyboard and numpad)
    this._keyZoomIn = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.PLUS);
    this._keyZoomOut = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.MINUS);
    this._keyZoomInNum = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.NUMPAD_ADD);
    this._keyZoomOutNum = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.NUMPAD_SUBTRACT);
    this._interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X, false);
    this.input.keyboard.removeCapture(Phaser.Input.Keyboard.KeyCodes.X);
    this._eKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, false);
    this.input.keyboard.removeCapture(Phaser.Input.Keyboard.KeyCodes.E);

    // Wheel zoom is handled by the DOM-level non-passive listener in LobbyPage.jsx
    // (via adjustZoomFromWheel). Do NOT register input.on('wheel') here — Phaser's
    // internal handler cannot call preventDefault(), which causes Mac momentum scroll
    // to compete with the zoom interpolation and produce jitter.

    // Clip the empty border rows/cols of the TMX so no background bleed shows
    const TOP_CLIP = this._usesResponsiveActionUi ? 0 : 18 * this._tileSize;
    const BOTTOM_CLIP = 5 * this._tileSize;
    this.physics.world.setBounds(0, 0, worldW, worldH);

    // On mobile the CSS water-band overlays cover the top and bottom of the canvas.
    // If we don't account for them in the camera bounds the character can slide behind
    // the overlay when in the upper/lower edges of the map, making the camera look stuck.
    // clamp() mirrors the CSS: clamp(76px, 15dvh, 132px) top / clamp(76px, 16dvh, 140px) bottom.
    const screenH = typeof window !== 'undefined' ? (window.visualViewport?.height || window.innerHeight) : 667;
    const isMobileLayout = this._usesResponsiveActionUi; // viewport < 1280px
    const topBandPx    = isMobileLayout ? Math.min(132, Math.max(76, screenH * 0.15)) : 0;
    const bottomBandPx = isMobileLayout ? Math.min(140, Math.max(76, screenH * 0.16)) : 0;
    const initialZoom = this._usesResponsiveActionUi ? RESPONSIVE_DEFAULT_ZOOM : 1.5;
    const zoom = initialZoom;
    // Convert CSS-pixel band heights to world units so the camera never lets the
    // player character slide behind the overlay.
    const topBandWorld    = Math.ceil(topBandPx    / zoom);
    const bottomBandWorld = Math.ceil(bottomBandPx / zoom);

    const camBoundsY = TOP_CLIP + topBandWorld;
    const camBoundsH = worldH - TOP_CLIP - BOTTOM_CLIP - topBandWorld - bottomBandWorld;
    this.cameras.main.setBounds(0, camBoundsY, worldW, Math.max(1, camBoundsH));
    // Store so getClampedCameraScroll can stay in sync after zoom changes.
    this._topBandWorld    = topBandWorld;
    this._bottomBandWorld = bottomBandWorld;
    this.cameras.main.roundPixels = true;
    this.cameras.main.setZoom(initialZoom);
    this._targetZoom = this.cameras.main.zoom;
    // Dark background — blends with map edges; water is handled by CSS panels
    this.cameras.main.setBackgroundColor('#0a0f1e');
    // Disable camera effects that might cause visual artifacts
    this.cameras.main.transparent = false;

    // Textures are now loaded — mark ready and flush any avatars that arrived early
    this._mapReady = true;
    if (this._pendingAvatars?.length) {
      const pending = this._pendingAvatars;
      this._pendingAvatars = [];
      pending.forEach((args) => this.spawnRemoteAvatar(...args));
    }
    this._setupMusicDanceFloorGlow();
    this._setupMusicDanceFloorSpotlight(worldW, worldH);
    this._setupLeaderboardSpotlight(worldW, worldH);
    this._setupDisabledZoneOverlay();

    // ── Modal input isolation (profile card, invite popup, etc.) ──────────
    // Use a counter so overlapping modals don't accidentally re-enable input.
    // Input is disabled when ANY modal is open and re-enabled when ALL close.
    this._modalOverlayCount = 0;
    const disableInput = () => {
      this._modalOverlayCount++;
      if (this.input) this.input.enabled = false;
    };
    const enableInput = () => {
      this._modalOverlayCount = Math.max(0, this._modalOverlayCount - 1);
      if (this._modalOverlayCount === 0 && this.input) this.input.enabled = true;
    };
    this._profileCardOpenHandler = disableInput;
    this._profileCardCloseHandler = enableInput;
    this._inviteModalOpenHandler = disableInput;
    this._inviteModalCloseHandler = enableInput;
    this._characterModalOpenHandler = disableInput;
    this._characterModalCloseHandler = enableInput;

    window.addEventListener('profileCardOpen', this._profileCardOpenHandler);
    window.addEventListener('profileCardClose', this._profileCardCloseHandler);
    window.addEventListener('inviteModalOpen', this._inviteModalOpenHandler);
    window.addEventListener('inviteModalClose', this._inviteModalCloseHandler);
    window.addEventListener('characterModalOpen', this._characterModalOpenHandler);
    window.addEventListener('characterModalClose', this._characterModalCloseHandler);

    // Clean up when the scene is shut down (e.g. navigating away from lobby)
    const cleanupListeners = () => {
      window.removeEventListener('profileCardOpen', this._profileCardOpenHandler);
      window.removeEventListener('profileCardClose', this._profileCardCloseHandler);
      window.removeEventListener('inviteModalOpen', this._inviteModalOpenHandler);
      window.removeEventListener('inviteModalClose', this._inviteModalCloseHandler);
      window.removeEventListener('characterModalOpen', this._characterModalOpenHandler);
      window.removeEventListener('characterModalClose', this._characterModalCloseHandler);
    };
    this.events.once('shutdown', cleanupListeners);
    this.events.once('destroy', cleanupListeners);

    this._syncFeatureZone = () => {
      if (!this._myContainer || !this._onZoneChange) return;
      const zones = getLobbyMapData().featureZones || [];
      const tx = Math.floor(this._myContainer.x / this._tileSize);
      const ty = Math.floor(this._myContainer.y / this._tileSize);
      // ── Disabled zones: highlight on entry, skip normal zone actions ────────
      const disabledZone = zones.find((zone) => zone.disabled && this._isInsideFeatureActivationTile(zone, tx, ty)) || null;
      const disabledId = disabledZone?.id ?? null;
      if (disabledId !== this._activeDisabledZone) {
        this._activeDisabledZone = disabledId;
        this._disabledZoneHighlight?.setVisible(Boolean(disabledZone));
        if (disabledZone) this._onDisabledZoneEnter?.();
      }

      // ── Normal (enabled) zones ────────────────────────────────────────────
      const active = zones.find((zone) => !zone.disabled && this._isInsideFeatureActivationTile(zone, tx, ty)) || null;
      const nextZoneId = active?.id || null;
      if (nextZoneId !== this._activeZone) {
        this._activeZone = nextZoneId;
        this._onZoneChange(nextZoneId, active);
      }
      this._syncZonePrompt(active);
      if (
        (active?.feature === 'leaderboard' || active?.feature === 'music') &&
        this._interactKey &&
        !isEditableElementActive() &&
        Phaser.Input.Keyboard.JustDown(this._interactKey)
      ) {
        this._onFeatureInteract?.(active);
      }
    };

    this._setupMobileVirtualJoystick();
  }

  setMusicDanceFloorActive(active) {
    this._musicDanceFloorActive = Boolean(active);
    if (!this._musicDanceFloorActive) {
      this._musicDanceFloorGlow?.clear();
      this._musicDanceFloorGlow?.setVisible(false);
      return;
    }
    this._setupMusicDanceFloorGlow();
    this._musicDanceFloorGlow?.setVisible(true);
  }

  setMusicDanceFloorSpotlightActive(active) {
    this._musicDanceFloorSpotlightActive = Boolean(active);
    this._setupMusicDanceFloorSpotlight();
    this._musicDanceFloorSpotlight?.forEach((item) => item?.setVisible(this._musicDanceFloorSpotlightActive));
  }

  setLeaderboardSpotlightActive(active) {
    this._leaderboardSpotlightActive = Boolean(active);
    this._setupLeaderboardSpotlight();
    this._leaderboardSpotlight?.forEach((item) => item?.setVisible(this._leaderboardSpotlightActive));
  }

  _setupMusicDanceFloorGlow() {
    if (!this._musicDanceFloorBounds) {
      const musicZone = getLobbyMapData().featureZones?.find((zone) => zone.feature === 'music');
      const bounds = musicZone?.tileBounds;
      if (bounds) {
        this._musicDanceFloorBounds = {
          x1: bounds.x1 + 3,
          y1: bounds.y1 + 4,
          x2: bounds.x2 - 3,
          y2: bounds.y2 - 2,
        };
      }
    }
    if (!this._musicDanceFloorGlow) {
      this._musicDanceFloorGlow = this.add.graphics();
      this._musicDanceFloorGlow
        .setDepth(1.5)
        .setBlendMode(Phaser.BlendModes.NORMAL)
        .setVisible(this._musicDanceFloorActive);
    }
  }

  _setupMusicDanceFloorSpotlight(worldW, worldH) {
    if (this._musicDanceFloorSpotlight) return;

    const bounds = this._getFeatureZonePixelBounds('music');
    if (!bounds) return;

    const worldWidth = worldW || this._mapWidth * this._tileSize;
    const worldHeight = worldH || this._mapHeight * this._tileSize;
    const { x, y, width, height } = bounds;
    const depth = 86;

    const dimTop = this.add.rectangle(worldWidth / 2, y / 2, worldWidth, Math.max(0, y), 0x000000, 0.42);
    const dimBottom = this.add.rectangle(
      worldWidth / 2,
      y + height + Math.max(0, worldHeight - y - height) / 2,
      worldWidth,
      Math.max(0, worldHeight - y - height),
      0x000000,
      0.42
    );
    const dimLeft = this.add.rectangle(x / 2, y + height / 2, Math.max(0, x), height, 0x000000, 0.42);
    const dimRight = this.add.rectangle(
      x + width + Math.max(0, worldWidth - x - width) / 2,
      y + height / 2,
      Math.max(0, worldWidth - x - width),
      height,
      0x000000,
      0.42
    );
    const glow = this.add.rectangle(x + width / 2, y + height / 2, width, height, 0xfff4df, 0.2);
    const border = this.add.graphics();
    border.lineStyle(3, 0xf7eddc, 0.96);
    border.strokeRoundedRect(x, y, width, height, 10);

    this._musicDanceFloorSpotlight = [dimTop, dimBottom, dimLeft, dimRight, glow, border];
    this._musicDanceFloorSpotlight.forEach((item) => {
      item.setDepth(depth);
      item.setVisible(this._musicDanceFloorSpotlightActive);
    });
  }

  _setupLeaderboardSpotlight(worldW, worldH) {
    if (this._leaderboardSpotlight) return;

    const bounds = this._getFeatureZonePixelBounds('leaderboard');
    if (!bounds) return;

    const worldWidth = worldW || this._mapWidth * this._tileSize;
    const worldHeight = worldH || this._mapHeight * this._tileSize;
    const { x, y, width, height } = bounds;
    const depth = 86;

    const dimTop = this.add.rectangle(worldWidth / 2, y / 2, worldWidth, Math.max(0, y), 0x000000, 0.42);
    const dimBottom = this.add.rectangle(
      worldWidth / 2,
      y + height + Math.max(0, worldHeight - y - height) / 2,
      worldWidth,
      Math.max(0, worldHeight - y - height),
      0x000000,
      0.42
    );
    const dimLeft = this.add.rectangle(x / 2, y + height / 2, Math.max(0, x), height, 0x000000, 0.42);
    const dimRight = this.add.rectangle(
      x + width + Math.max(0, worldWidth - x - width) / 2,
      y + height / 2,
      Math.max(0, worldWidth - x - width),
      height,
      0x000000,
      0.42
    );
    const glow = this.add.rectangle(x + width / 2, y + height / 2, width, height, 0xfff4df, 0.2);
    const border = this.add.graphics();
    border.lineStyle(3, 0xf7eddc, 0.96);
    border.strokeRoundedRect(x, y, width, height, 10);

    this._leaderboardSpotlight = [dimTop, dimBottom, dimLeft, dimRight, glow, border];
    this._leaderboardSpotlight.forEach((item) => {
      item.setDepth(depth);
      item.setVisible(this._leaderboardSpotlightActive);
    });
  }

  _getFeatureZonePixelBounds(feature) {
    const zone = getLobbyMapData().featureZones?.find((candidate) => candidate.feature === feature);
    const bounds = zone?.tileBounds;
    if (!bounds) return null;

    const ts = this._tileSize || 32;
    const x1 = bounds.x1;
    const y1 = bounds.y1;
    const x2 = bounds.x2;
    const y2 = bounds.y2;

    return {
      x: x1 * ts,
      y: y1 * ts,
      width: Math.max(ts, (x2 - x1 + 1) * ts),
      height: Math.max(ts, (y2 - y1 + 1) * ts),
    };
  }

  _getHudTextScale() {
    const zoom = this.cameras?.main?.zoom || 1;
    return 1 / zoom;
  }

  _createHudText(x, y, text, style, origin = [0.5, 0.5]) {
    const hudText = this.add.text(x, y, text, {
      ...style,
      resolution: 4,
    });
    hudText.setOrigin(origin[0], origin[1]);
    hudText.setScale(this._getHudTextScale());
    return hudText;
  }

  _createHudGraphics() {
    const graphics = this.add.graphics();
    graphics.setScale(this._getHudTextScale());
    return graphics;
  }

  // Draws two graphic layers for every disabled zone:
  //  • _disabledZoneOutline  — faint dashed border, always visible (passive hint)
  //  • _disabledZoneHighlight — bright red glow, shown only while the player is inside
  _setupDisabledZoneOverlay() {
    const zones = getLobbyMapData().featureZones?.filter((z) => z.disabled) ?? [];
    if (!zones.length) return;

    const pixelBounds = zones.map((z) => this._getFeatureZonePixelBounds(z.feature)).filter(Boolean);
    if (!pixelBounds.length) return;

    // ── Active highlight (hidden until player enters) ────────────────────────
    const highlight = this.add.graphics().setDepth(3).setVisible(false);
    for (const { x, y, width, height } of pixelBounds) {
      highlight.fillStyle(0xff2222, 0.18);
      highlight.fillRect(x, y, width, height);
      highlight.lineStyle(3, 0xff2222, 0.95);
      highlight.strokeRect(x, y, width, height);
      highlight.lineStyle(1, 0xff6666, 0.55);
      highlight.strokeRect(x + 3, y + 3, width - 6, height - 6);
    }
    this._disabledZoneHighlight = highlight;
  }

  
  _updateMusicDanceFloorGlow(time = 0) {
    if (!this._musicDanceFloorActive || !this._musicDanceFloorGlow || !this._musicDanceFloorBounds) return;

    const glow = this._musicDanceFloorGlow;
    const { x1, y1, x2, y2 } = this._musicDanceFloorBounds;
    const ts = this._tileSize || 32;
    glow.clear();

    const beat = Math.floor(time / 180);
    const palette = [
      0x2fb35a, // emerald grass
      0x5a9bd8, // diamond blue
      0x9b5de5, // enchanted purple
      0xd6a33a, // torch gold
      0xc84f4f, // redstone
      0x5f8f3a, // moss green
    ];
    const shadowPalette = [
      0x1d6f38,
      0x2f5f90,
      0x5b348f,
      0x8a6121,
      0x7f2f2f,
      0x3e6428,
    ];
    for (let ty = y1; ty <= y2; ty++) {
      for (let tx = x1; tx <= x2; tx++) {
        const wave = Math.sin(time * 0.0045 + tx * 0.9 + ty * 0.65);
        const paletteIndex = Math.abs((tx * 3 + ty * 5 + beat) % palette.length);
        const color = palette[paletteIndex];
        const tilePad = 1;
        glow.fillStyle(color, 1);
        glow.fillRect(tx * ts + tilePad, ty * ts + tilePad, ts - tilePad * 2, ts - tilePad * 2);

        glow.fillStyle(0xf6e6b8, wave > 0.35 ? 0.18 : 0.08);
        glow.fillRect(tx * ts + 4, ty * ts + 4, ts - 10, 4);

        glow.fillStyle(shadowPalette[paletteIndex], 0.55);
        glow.fillRect(tx * ts + 1, ty * ts + ts - 7, ts - 2, 6);
        glow.fillRect(tx * ts + ts - 7, ty * ts + 1, 6, ts - 2);

        glow.fillStyle(0x1b1f18, 0.45);
        glow.fillRect(tx * ts, ty * ts, ts, 2);
        glow.fillRect(tx * ts, ty * ts, 2, ts);
      }
    }
  }

  // ── Water framing strips ─────────────────────────────────────────────────

  _renderWaterStrips(worldW, worldH, stripW) {
    // Static base layer — drawn once
    const gfx = this.add.graphics();
    gfx.setDepth(-10);

    // Match the terrain_atlas water tile palette from the private room
    const BASE = 0x52b0e0; // bright sky blue
    const DARK = 0x3a9cc8; // tile-grid lines (slightly deeper)
    const LIGHT = 0x6ec8f0; // tile highlights

    const TS = this._tileSize; // 32 — draw water as fake tiles matching the map grid

    for (const [startX] of [[-stripW], [worldW]]) {
      // Solid base
      gfx.fillStyle(BASE, 1);
      gfx.fillRect(startX, 0, stripW, worldH);

      // Simulate the tiled water texture by drawing a grid of 32×32 cells
      for (let row = 0; row < worldH; row += TS) {
        for (let col = startX; col < startX + stripW; col += TS) {
          // Subtle cell top-left highlight
          gfx.fillStyle(LIGHT, 0.22);
          gfx.fillRect(col + 1, row + 1, TS - 2, 5);
          gfx.fillRect(col + 1, row + 1, 5, TS - 2);

          // Subtle cell bottom-right shadow
          gfx.fillStyle(DARK, 0.25);
          gfx.fillRect(col + 1, row + TS - 5, TS - 2, 4);
          gfx.fillRect(col + TS - 5, row + 1, 4, TS - 2);
        }
      }

      // Thin dark seam where water meets the map edge
      const seamX = startX > 0 ? startX : startX + stripW - 2;
      gfx.fillStyle(0x1e5a78, 0.85);
      gfx.fillRect(seamX, 0, 2, worldH);
    }

    this._waterGfx = gfx;

    // Animated shimmer layer (redrawn each frame)
    this._waterShimmer = this.add.graphics();
    this._waterShimmer.setDepth(-9);
    this._waterShimmerState = { worldW, worldH, stripW };
  }

  _updateWaterStrips(time) {
    const sh = this._waterShimmer;
    const st = this._waterShimmerState;
    if (!sh || !st) return;
    sh.clear();

    const { worldW, worldH, stripW } = st;
    const SHIMMER_GAP = 80;
    const SCROLL = 0.025; // px per ms
    const offset = (time * SCROLL) % SHIMMER_GAP;

    sh.fillStyle(0xaee6ff, 0.14);
    for (const [baseX] of [[-stripW], [worldW]]) {
      for (let row = -offset; row < worldH; row += SHIMMER_GAP) {
        const wave = Math.sin(row * 0.03 + time * 0.001) * (stripW * 0.12);
        sh.fillRect(baseX + stripW * 0.15 + wave, row, stripW * 0.55, 3);
        sh.fillRect(baseX + stripW * 0.4 - wave, row + 40, stripW * 0.35, 2);
      }
    }
  }

  setMovementLocked(locked) {
    this._movementLocked = Boolean(locked);
    if (this._movementLocked && this._myContainer?.body) {
      this._myContainer.body.setVelocity(0, 0);
    }
  }

  _isInsideFeatureActivationTile(zone, tx, ty) {
    const bounds = zone?.tileBounds;
    if (!bounds) return false;

    if (zone.feature === 'leaderboard') {
      return tx >= bounds.x1 && tx <= bounds.x2 && ty >= bounds.y1 && ty <= bounds.y2;
    }

    return tx >= bounds.x1 && tx <= bounds.x2 && ty >= bounds.y1 && ty <= bounds.y2;
  }

  _syncZonePrompt(activeZone) {
    if (activeZone?.feature === 'leaderboard') {
      this._setMobileFeatureAction(activeZone, 'leaderboard');
    } else if (activeZone?.feature === 'music') {
      this._setMobileFeatureAction(activeZone, 'music');
    } else {
      this._setMobileFeatureAction(null);
    }
  }

  _setMobileFeatureAction(zone = null, action = '') {
    const next = zone
      ? {
        type: 'feature',
        feature: zone.feature,
        action,
        label: action === 'music'
          ? 'ADD SONG'
          : 'VIEW LEADERBOARD',
      }
      : null;
    const currentKey = this._mobileFeatureAction
      ? `${this._mobileFeatureAction.type}:${this._mobileFeatureAction.action}`
      : '';
    const nextKey = next ? `${next.type}:${next.action}` : '';
    if (currentKey === nextKey) return;
    this._mobileFeatureAction = next;
    this._emitMobileActionState();
  }

  _setMobileProximityAction(userId = null) {
    const next = userId
      ? {
        type: 'proximity',
        userId,
        label: 'PERSONAL CHAT',
      }
      : null;
    const currentKey = this._mobileProximityAction
      ? `${this._mobileProximityAction.type}:${this._mobileProximityAction.userId}`
      : '';
    const nextKey = next ? `${next.type}:${next.userId}` : '';
    if (currentKey === nextKey) return;
    this._mobileProximityAction = next;
    this._syncResponsiveProximityGlow(userId);
    this._emitMobileActionState();
  }

  _syncResponsiveProximityGlow(activeUserId = null) {
    if (!this._avatars?.size) return;
    this._avatars.forEach(({ container }, userId) => {
      if (!container) return;
      const shouldGlow = Boolean(this._usesResponsiveActionUi && activeUserId && userId === activeUserId);
      if (container._responsiveProximityGlow === shouldGlow) return;
      container._responsiveProximityGlow = shouldGlow;
      if (shouldGlow) {
        container._glowActive = true;
        container._glowTime = 0;
        container._sprite?.setTint?.(0xf0ddff);
        container._glowGraphics?.setVisible(true);
        return;
      }
      if (!container._hoverGlowActive) {
        container._glowActive = false;
        container._sprite?.clearTint?.();
        container._glowGraphics?.clear();
        container._glowGraphics?.setVisible(false);
        container._sparkles?.forEach((sparkle) => sparkle.setAlpha(0));
      }
    });
  }

  _emitMobileActionState() {
    if (typeof this._onMobileActionChange !== 'function') return;
    const actions = [this._mobileFeatureAction, this._mobileProximityAction].filter(Boolean);
    const action = actions.length ? actions : null;
    const key = actions.map((item) => `${item.type}:${item.action || item.userId || ''}`).join('|');
    if (key === this._lastMobileActionKey) return;
    this._lastMobileActionKey = key;
    this._onMobileActionChange(action);
  }

  requestMobileAction(requestedAction = null) {
    const action = requestedAction || this._mobileFeatureAction || this._mobileProximityAction || null;
    if (!action) return;
    if (action.type === 'feature') {
      const zones = getLobbyMapData().featureZones || [];
      const active = zones.find((zone) => zone.feature === action.feature) || null;
      this._onFeatureInteract?.(active || { feature: action.feature });
      return;
    }
    if (action.type === 'proximity' && action.userId) {
      this._onProximityChat?.(action.userId);
    }
  }

  // Returns the loaded Tileset object for a given GID, or null if the GID belongs
  // to a tileset with no backing PNG asset.
  // Results are cached so the linear scan over _tilesetData only runs once per GID.
  _resolveTilesetByGid(gid) {
    if (!gid || gid <= 0) return null;
    if (this._tilesetByGidCache.has(gid)) {
      return this._tilesetByGidCache.get(gid) || null;
    }
    const found = this._tilesetData.find(
      (ts) => gid >= ts.firstgid && gid <= ts.lastgid
    );
    this._tilesetByGidCache.set(gid, found || false);
    return found || null;
  }

  _renderTiledMap() {
    // Use Phaser's native TilemapLayer: putTileAt() is CPU-only (array writes),
    // so create() returns quickly. Phaser batches WebGL draws per-frame and
    // culls off-screen tiles, avoiding the massive synchronous drawFrame() loop
    // that the old RenderTexture approach required.
    //
    // IMPORTANT: putTileAt(gid) internally does tilemap.tiles[gid][2] to look up
    // the tileset index. For blank tilemaps, tilemap.tiles is only populated for
    // GIDs that belong to a registered (loaded) tileset. Calling putTileAt with a
    // GID from an unregistered tileset (e.g. Wall.tsx or Drum.tsx which have no
    // PNG asset) throws "Cannot read properties of undefined (reading '2')". That
    // TypeError propagates out of the forEach callback, stopping all subsequent
    // layers from being created. Fix: guard every putTileAt with _resolveTilesetByGid.
    const map = this.make.tilemap({
      width: this._mapWidth,
      height: this._mapHeight,
      tileWidth: this._tileSize,
      tileHeight: this._tileSize,
    });
    this._tilemap = map;
    this._tilesetByGidCache.clear();

    // Oversized animated objects are rendered as sprites, not tilemap cells.
    const phaserTilesets = this._tilesetData
      .filter(
        (ts) =>
          !ANIMATED_OBJECT_TILESET_NAMES.has(ts.name) &&
          !REPLACED_STATIC_OBJECT_TILESET_NAMES.has(ts.name) &&
          this.textures.exists(ts.key)
      )
      .map((ts) =>
        map.addTilesetImage(ts.name, ts.key, ts.tileWidth, ts.tileHeight, 0, 0, ts.firstgid)
      )
      .filter(Boolean);

    if (phaserTilesets.length === 0) {
      console.error('[LobbyScene] No tilesets loaded; map will be blank');
      return;
    }

    const warnedMissing = new Set();

    const allTilesets = getLobbyMapData().tilesets;

    // Pre-build a sorted range table for the tilesets that need per-tile routing.
    // Using a sorted list + early-exit keeps the per-tile routing cheap.
    const ROUTED_NAMES = new Set([
      ...ANIMATED_OBJECT_TILESET_NAMES,
      ...REPLACED_STATIC_OBJECT_TILESET_NAMES,
    ]);
    const routedRanges = allTilesets
      .filter((ts) => ROUTED_NAMES.has(ts.name))
      .map((ts) => ({ min: ts.firstgid, max: ts.mapLastgid ?? ts.lastgid, name: ts.name }))
      .sort((a, b) => a.min - b.min);
    const getRoutedName = (gid) => {
      for (const r of routedRanges) {
        if (gid < r.min) return null;
        if (gid <= r.max) return r.name;
      }
      return null;
    };

    const allLayers = [
      ...BOTTOM_LAYERS.map((name, i) => ({ name, depth: i })),
      ...TOP_LAYERS.map((name, i) => ({ name, depth: 50 + i })),
    ];
    const layerDepthByName = new Map(allLayers.map(({ name, depth }) => [name, depth]));

    // Track layers so we can bake them
    this._layers = {};

    allLayers.forEach(({ name, depth }) => {
      const layerData = this._layerData.get(name);
      if (!layerData) return;
      const layer = map.createBlankLayer(name, phaserTilesets, 0, 0, this._mapWidth, this._mapHeight);
      if (!layer) {
        console.warn(`[LobbyScene] createBlankLayer returned null for layer "${name}"`);
        return;
      }
      try {
        for (let y = 0; y < layerData.height; y++) {
          for (let x = 0; x < layerData.width; x++) {
            const gid = layerData.rows[y]?.[x] ?? 0;
            if (!gid) continue;
            const rName = getRoutedName(gid);

            if (
              ANIMATED_OBJECT_TILESET_NAMES.has(rName) ||
              REPLACED_STATIC_OBJECT_TILESET_NAMES.has(rName)
            ) {
              continue;
            }

            // Guard: skip GIDs with no registered tileset (Wall.tsx, Drum.tsx, etc. have no PNG).
            if (!this._resolveTilesetByGid(gid)) {
              if (!warnedMissing.has(gid)) {
                warnedMissing.add(gid);
                console.warn(`[LobbyScene] Skipping GID ${gid} in layer "${name}"; no loaded tileset`);
              }
              continue;
            }

            // recalculate=false: skip CalculateFacesAt per-tile (we use _blocked for collision)
            layer.putTileAt(gid, x, y, false);
          }
        }
      } catch (e) {
        console.error(`[LobbyScene] Error rendering layer "${name}":`, e);
      }
      layer.setDepth(depth);
      if (layer.setScale) {
        layer.setScale(1.001);
      }
      this._layers[name] = layer;
    });

    this._getRoutedName = getRoutedName;

    // Bake static tile layers individually to preserve intermediate sprite depths and eliminate WebGL seams
    ['hidden', 'Ground', 'Floor', 'wall', 'Object', 'trunk', 'tree', 'OBJECT TOP'].forEach((name) => {
      this._bakeStaticTileLayer(name);
    });

    this._renderAnimatedObjectSprites(layerDepthByName);

  }

  _bakeStaticTileLayer(layerName) {
    const displayLayer = this._layers[layerName];
    const data = this._layerData.get(layerName);

    if (!displayLayer || !data) return;

    const worldWidth = this._mapWidth * this._tileSize;
    const worldHeight = this._mapHeight * this._tileSize;
    const bakedLayer = this.add.renderTexture(0, 0, worldWidth, worldHeight);
    bakedLayer.setOrigin(0, 0);
    bakedLayer.setDepth(displayLayer.depth ?? 20);

    for (let y = 0; y < data.height; y++) {
      for (let x = 0; x < data.width; x++) {
        const tileIndex = data.rows[y]?.[x] ?? 0;
        if (!tileIndex) continue;
        const rName = this._getRoutedName ? this._getRoutedName(tileIndex) : null;
        if (
          rName &&
          (ANIMATED_OBJECT_TILESET_NAMES.has(rName) ||
            REPLACED_STATIC_OBJECT_TILESET_NAMES.has(rName))
        ) {
          continue;
        }
        const ts = this._resolveTilesetByGid(tileIndex);
        if (!ts) continue;
        bakedLayer.drawFrame(ts.key, tileIndex - ts.firstgid, x * this._tileSize, y * this._tileSize);
      }
    }

    if (typeof bakedLayer.texture?.setFilter === 'function') {
      bakedLayer.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    displayLayer.setVisible(false);
    if (!this._bakedStaticLayers) this._bakedStaticLayers = [];
    this._bakedStaticLayers.push(bakedLayer);
  }

  _resolveAnimatedObjectTileset(gid) {
    if (!gid || gid <= 0) return null;
    return this._tilesetData.find(
      (ts) =>
        ts.renderAsAnimatedObject &&
        ANIMATED_OBJECT_TILESET_NAMES.has(ts.name) &&
        gid >= ts.firstgid &&
        gid <= ts.lastgid
    ) || null;
  }

  _getAnimatedObjectTilesetByName(name) {
    return this._tilesetData.find(
      (ts) =>
        ts.name === name &&
        ts.renderAsAnimatedObject &&
        ANIMATED_OBJECT_TILESET_NAMES.has(ts.name) &&
        this.textures.exists(ts.key)
    ) || null;
  }

  _getAnimatedObjectAnimation(tileset, localId) {
    const animations = tileset.animations || [];
    const direct = animations.find((animation) => animation.localId === localId);
    const containing = animations.find((animation) =>
      animation.frames.some((frame) => frame.tileid === localId)
    );
    const animation = direct || containing || animations[0];
    if (animation?.frames?.length) return animation;

    const tileCount = tileset.tileCount || 1;
    const duration = tileset.animDuration || 100;
    return {
      localId: 0,
      frames: Array.from({ length: tileCount }, (_, tileid) => ({ tileid, duration })),
    };
  }

  _createAnimatedObjectAnimation(tileset, localId) {
    const animation = this._getAnimatedObjectAnimation(tileset, localId);
    const frames = animation.frames.filter(
      (frame) => frame.tileid >= 0 && (!tileset.tileCount || frame.tileid < tileset.tileCount)
    );
    if (frames.length === 0) return null;

    const startIndex = Math.max(0, frames.findIndex((frame) => frame.tileid === localId));
    const orderedFrames = startIndex > 0
      ? [...frames.slice(startIndex), ...frames.slice(0, startIndex)]
      : frames;
    const frameSignature = orderedFrames
      .map((frame) => `${frame.tileid}_${frame.duration || tileset.animDuration || 100}`)
      .join('-');
    const animKey = `lobby-${tileset.name}-${tileset.firstgid}-${localId}-${frameSignature}-anim`;

    if (!this.anims.exists(animKey)) {
      this.anims.create({
        key: animKey,
        frames: orderedFrames.map((frame) => ({ key: tileset.key, frame: frame.tileid })),
        duration: orderedFrames.reduce(
          (sum, frame) => sum + (frame.duration || tileset.animDuration || 100),
          0
        ),
        repeat: -1,
      });
    }

    return { animKey, initialFrame: orderedFrames[0].tileid };
  }

  _renderAnimatedObjectSprites(layerDepthByName) {
    this._animatedObjectSprites = [];
    const placements = [];
    const seen = new Set();
    const tileSize = this._tileSize;
    const mapData = getLobbyMapData();
    const lampTileset = this._getAnimatedObjectTilesetByName(LAMP_SPRITESHEET_TILESET_NAME);
    const legacyLampRanges = mapData.tilesets
      .filter((ts) => ts.name === LEGACY_LAMP_TILESET_NAME)
      .map((ts) => ({ min: ts.firstgid, max: ts.mapLastgid ?? ts.lastgid }));
    const isLegacyLampGid = (gid) =>
      legacyLampRanges.some((range) => gid >= range.min && gid <= range.max);
    const isAnimatedLampGid = (gid) =>
      this._resolveAnimatedObjectTileset(gid)?.name === LAMP_SPRITESHEET_TILESET_NAME;

    const getAnimatedDepth = (tileset, baseDepth, pixelY) => {
      if (tileset?.name === LAMP_SPRITESHEET_TILESET_NAME) {
        return 100 + pixelY;
      }
      return baseDepth + 0.25;
    };

    const addPlacement = ({ gid, x, y, layerName, depth }) => {
      const tileset = this._resolveAnimatedObjectTileset(gid);
      if (!tileset || !this.textures.exists(tileset.key)) return;
      const localId = gid - tileset.firstgid;
      const key = `${tileset.firstgid}:${localId}:${Math.round(x * 100) / 100}:${Math.round(y * 100) / 100}`;
      if (seen.has(key)) return;
      seen.add(key);
      const baseDepth = layerDepthByName.get(layerName) ?? 20;
      const resolvedDepth = tileset?.name === LAMP_SPRITESHEET_TILESET_NAME
        ? getAnimatedDepth(tileset, baseDepth, y)
        : (depth ?? getAnimatedDepth(tileset, baseDepth, y));
      placements.push({
        tileset,
        localId,
        x,
        y,
        depth: resolvedDepth,
      });
    };

    mapData.objectGroups.forEach((group) => {
      const baseDepth = layerDepthByName.get(group.name) ?? 20;
      group.objects.forEach((object) => {
        if (!object.gid) return;
        addPlacement({
          gid: object.gid,
          x: object.x,
          y: object.y,
          layerName: group.name,
          depth: baseDepth + 0.25,
        });
      });
    });

    this._layerData.forEach((layerData, layerName) => {
      const baseDepth = layerDepthByName.get(layerName) ?? 20;
      for (let ty = 0; ty < layerData.height; ty++) {
        for (let tx = 0; tx < layerData.width; tx++) {
          const gid = layerData.rows[ty]?.[tx] ?? 0;
          if (!gid) continue;
          addPlacement({
            gid,
            x: tx * tileSize,
            y: (ty + 1) * tileSize,
            layerName,
            depth: baseDepth + 0.25,
          });
        }
      }

      // Some public-lobby lamps are still authored as the old three-cell Lamp
      // stack. The Lamp PNG is intentionally no longer loaded, so synthesize one
      // full-height animated lamp sprite at the bottom of each legacy stack.
      if (!lampTileset || legacyLampRanges.length === 0) return;
      for (let ty = 0; ty < layerData.height; ty++) {
        for (let tx = 0; tx < layerData.width; tx++) {
          const gid = layerData.rows[ty]?.[tx] ?? 0;
          if (!isLegacyLampGid(gid)) continue;

          const belowGid = layerData.rows[ty + 1]?.[tx] ?? 0;
          if (isLegacyLampGid(belowGid) || isAnimatedLampGid(belowGid)) continue;

          addPlacement({
            gid: lampTileset.firstgid,
            x: tx * tileSize,
            y: (ty + 1) * tileSize,
            layerName,
            depth: baseDepth + 0.25,
          });
        }
      }
    });

    placements.forEach(({ tileset, localId, x, y, depth }) => {
      const animation = this._createAnimatedObjectAnimation(tileset, localId);
      if (!animation) return;
      const sprite = this.add.sprite(x, y, tileset.key, animation.initialFrame);
      sprite.setOrigin(0, 1);
      sprite.setDepth(depth);
      sprite.play(animation.animKey);
      this._animatedObjectSprites.push(sprite);
    });
  }

  _markAnimatedObjectFootprint(blocked, gid, tileX, tileY) {
    const tileset = this._resolveAnimatedObjectTileset(gid);
    if (!tileset || !SOLID_ANIMATED_COLLISION_TILESET_NAMES.has(tileset.name)) return false;

    const tilesWide = Math.max(1, Math.ceil((tileset.tileWidth || this._tileSize) / this._tileSize));
    const tilesHigh = Math.max(1, Math.ceil((tileset.tileHeight || this._tileSize) / this._tileSize));
    const minX = tileX;
    const maxX = tileX + tilesWide - 1;
    const minY = tileY - tilesHigh + 1;
    const maxY = tileY;

    for (let y = minY; y <= maxY; y++) {
      if (y < 0 || y >= this._mapHeight) continue;
      for (let x = minX; x <= maxX; x++) {
        if (x < 0 || x >= this._mapWidth) continue;
        blocked[y][x] = true;
      }
    }

    return true;
  }

  _buildBlockedMap() {
    const blocked = Array(this._mapHeight)
      .fill(null)
      .map(() => Array(this._mapWidth).fill(false));

    const allTilesets = getLobbyMapData().tilesets;
    const gidToName = (gid) => {
      for (const ts of allTilesets) {
        if (gid >= ts.firstgid && gid <= ts.lastgid) return ts.name;
      }
      return null;
    };

    // Layers that contribute solid collision tiles.
    // Object and wall layers are fully solid, except lamp upper tiles so players
    // can pass behind the post while the base still blocks movement.
    // hidden-layer tiles that have a Floor tile at the same position look like
    // walkable floor to the player, so they are skipped here — the designer uses
    // Floor tiles to mark which hidden walls are actually passable ground.
    const floorDataForHidden = this._layerData.get('Floor');
    ['wall', 'hidden', 'trunk', 'tree', 'Object'].forEach((layerName) => {
      const data = this._layerData.get(layerName);
      if (!data) return;
      for (let y = 0; y < data.height; y++) {
        for (let x = 0; x < data.width; x++) {
          const gid = data.rows[y]?.[x] ?? 0;
          if (!gid) continue;
          if (layerName === 'hidden' && (floorDataForHidden?.rows[y]?.[x] ?? 0)) continue;
          if (layerName === 'Object' && gidToName(gid) === 'Lamp') {
            const belowGid = data.rows[y + 1]?.[x] ?? 0;
            if (belowGid && gidToName(belowGid) === 'Lamp') continue;
          }
          if (layerName === 'Object' && this._markAnimatedObjectFootprint(blocked, gid, x, y)) {
            continue;
          }
          blocked[y][x] = true;
        }
      }
    });

    // Block only large above-player structures in OBJECT TOP.
    // Also extend their footprint 1 tile downward so the avatar can't stand "behind" the
    // visible base/stand of a screen or sign panel (e.g. whiteboard stand, leaderboard base).
    const SOLID_IN_OBJECT_TOP = new Set(['Fountain1', 'LeaderBoard', 'Whiteboard']);
    const EXTEND_BELOW_OBJECT_TOP = new Set(['Whiteboard', 'LeaderBoard']);

    const topData = this._layerData.get('OBJECT TOP');
    if (topData) {
      for (let y = 0; y < topData.height; y++) {
        for (let x = 0; x < topData.width; x++) {
          const gid = topData.rows[y]?.[x] ?? 0;
          if (!gid) continue;
          const name = gidToName(gid);
          if (!name) continue;
          if (name === 'Lamp') {
            const belowGid = topData.rows[y + 1]?.[x] ?? 0;
            const belowName = belowGid ? gidToName(belowGid) : null;
            if (belowName !== 'Lamp') {
              blocked[y][x] = true;
            }
            continue;
          }
          if (SOLID_IN_OBJECT_TOP.has(name)) blocked[y][x] = true;
          if (EXTEND_BELOW_OBJECT_TOP.has(name) && y + 1 < this._mapHeight) {
            blocked[y + 1][x] = true;
          }
        }
      }
    }

    return blocked;
  }

  // Stricter map for spawn checks: blocks wall/hidden plus all object/decoration layers
  // so the avatar never materialises on top of furniture or trees.
  _buildSpawnBlockedMap() {
    const blocked = Array(this._mapHeight)
      .fill(null)
      .map(() => Array(this._mapWidth).fill(false));

    ['hidden', 'wall', 'Object', 'OBJECT TOP', 'trunk', 'tree'].forEach((layerName) => {
      const data = this._layerData.get(layerName);
      if (!data) return;
      for (let y = 0; y < data.height; y++) {
        for (let x = 0; x < data.width; x++) {
          const gid = data.rows[y]?.[x] ?? 0;
          if (gid <= 0) continue;
          if (layerName === 'Object' && this._markAnimatedObjectFootprint(blocked, gid, x, y)) {
            continue;
          }
          blocked[y][x] = true;
        }
      }
    });

    return blocked;
  }

  _canMoveTo(tileX, tileY) {
    if (tileX < 0 || tileY < 0 || tileX >= this._mapWidth || tileY >= this._mapHeight) return false;
    return !this._blocked?.[tileY]?.[tileX];
  }

  // Same as _canMoveTo but also excludes object/decoration layers so the avatar
  // never spawns on top of furniture, trees, or wall tiles.
  _canSpawnAt(tileX, tileY) {
    if (tileX < 0 || tileY < 0 || tileX >= this._mapWidth || tileY >= this._mapHeight) return false;
    return !this._spawnBlocked?.[tileY]?.[tileX];
  }

  _toWorldPoint(tx, ty) {
    return {
      x: tx * this._tileSize + this._tileSize / 2,
      y: ty * this._tileSize + this._tileSize / 2,
    };
  }

  // Returns true if any existing avatar occupies a tile within `radius` of (tx, ty).
  _isTileOccupied(tx, ty, radius = 1) {
    const check = (wx, wy) => {
      if (wx == null || wy == null) return false;
      const otx = Math.floor(wx / this._tileSize);
      const oty = Math.floor(wy / this._tileSize);
      return Math.abs(otx - tx) <= radius && Math.abs(oty - ty) <= radius;
    };
    if (this._myContainer && check(this._myContainer.x, this._myContainer.y)) return true;
    for (const { container } of this._avatars.values()) {
      if (check(container.x, container.y)) return true;
    }
    return false;
  }

  // Pick a random walkable tile inside the Spawn zone, excluding tiles near existing avatars.
  // Falls back: any spawn-zone tile → full-map scan → hard zone/map centre.
  _findRandomSpawnTile() {
    const data = getLobbyMapData();
    const spawnZone = data.spawnZones?.[0];

    // Collect all walkable tiles inside the spawn zone
    const candidates = [];
    if (spawnZone?.tileBounds) {
      const { x1, y1, x2, y2 } = spawnZone.tileBounds;
      for (let ty = y1; ty <= y2; ty++) {
        for (let tx = x1; tx <= x2; tx++) {
          if (this._canSpawnAt(tx, ty)) candidates.push({ x: tx, y: ty });
        }
      }
    }

    if (candidates.length === 0) {
      console.warn('[LobbyScene] No walkable tiles in spawn zone — full-map fallback');
      for (let ty = 0; ty < this._mapHeight; ty++) {
        for (let tx = 0; tx < this._mapWidth; tx++) {
          if (this._canSpawnAt(tx, ty)) candidates.push({ x: tx, y: ty });
        }
      }
    }

    if (candidates.length === 0) {
      const tb = spawnZone?.tileBounds;
      const cx = tb ? Math.floor((tb.x1 + tb.x2) / 2) : Math.floor(this._mapWidth / 2);
      const cy = tb ? Math.floor((tb.y1 + tb.y2) / 2) : Math.floor(this._mapHeight / 2);
      console.warn('[LobbyScene] Emergency fallback spawn at zone centre');
      return { x: cx, y: cy };
    }

    // Build exclusion zone from avatar positions (2-tile radius)
    const TILE_RADIUS = 2;
    const occupiedKeys = new Set();
    const markOccupied = (wx, wy) => {
      if (wx == null || wy == null) return;
      const otx = Math.floor(wx / this._tileSize);
      const oty = Math.floor(wy / this._tileSize);
      for (let dy = -TILE_RADIUS; dy <= TILE_RADIUS; dy++) {
        for (let dx = -TILE_RADIUS; dx <= TILE_RADIUS; dx++) {
          occupiedKeys.add(`${otx + dx},${oty + dy}`);
        }
      }
    };
    if (this._myContainer) markOccupied(this._myContainer.x, this._myContainer.y);
    this._avatars.forEach(({ container }) => markOccupied(container.x, container.y));

    const free = candidates.filter((t) => !occupiedKeys.has(`${t.x},${t.y}`));
    const pool = free.length > 0 ? free : candidates;

    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Spawns the local player's avatar. Returns the actual world-space {x, y} chosen.
  // hintX/hintY: preferred position (from pickLobbySpawnPoint in LobbyPage).
  // If the hint is blocked or overlaps an existing avatar the scene picks its own random tile.
  spawnMyAvatar(userId, avatarId, hintX, hintY) {
    this._myUserId = userId;

    let wx, wy;
    if (hintX != null && hintY != null) {
      const tx = Math.floor(hintX / this._tileSize);
      const ty = Math.floor(hintY / this._tileSize);
      if (this._canSpawnAt(tx, ty) && !this._isTileOccupied(tx, ty)) {
        wx = hintX; wy = hintY;
      }
    }

    if (wx == null) {
      const tile = this._findRandomSpawnTile();
      const pt = this._toWorldPoint(tile.x, tile.y);
      wx = pt.x; wy = pt.y;
    }

    const container = this._createAvatarContainer(userId, avatarId, 'You', '', true);
    container.setPosition(wx, wy);

    this.physics.world.enable(container);
    container.body.setCollideWorldBounds(true);

    this._myContainer = container;
    this.cameras.main.startFollow(container, true, 1, 1);

    // Sync actual spawn position to backend so other clients see the right initial location.
    // This is a best-effort fire — if the socket join hasn't completed yet the move handler
    // will silently drop it; the position will self-correct on first keyboard movement.
    this._onMove?.({ x: Math.round(wx), y: Math.round(wy), direction: 'down' });
    this._syncFeatureZone?.();
    this._buildProxHint();
    this._proxAvatar = null;

    return { x: wx, y: wy };
  }

  spawnRemoteAvatar(userId, avatarId, x, y, displayName, vibeTag, direction = 'down') {
    if (!userId || userId === this._myUserId) return;
    // Textures aren't ready until create() completes — queue and replay once ready
    if (!this._mapReady) {
      if (!this._pendingAvatars) this._pendingAvatars = [];
      const idx = this._pendingAvatars.findIndex((a) => a[0] === userId);
      const entry = [userId, avatarId, x, y, displayName, vibeTag, direction];
      if (idx >= 0) this._pendingAvatars[idx] = entry;
      else this._pendingAvatars.push(entry);
      return;
    }
    if (this._avatars.has(userId)) {
      const entry = this._avatars.get(userId);
      // Only overwrite target from snapshot if live events are not flowing
      if (!entry.lastNetworkAt || Date.now() - entry.lastNetworkAt > SNAPSHOT_COOLDOWN_MS) {
        entry.targetX = x;
        entry.targetY = y;
        entry._targetDirection = direction || entry._targetDirection || 'down';
      }
      if (displayName && entry.container?._nameTxt) entry.container._nameTxt.setText(displayName);
      if (vibeTag && entry.container?._vibeTxt) entry.container._vibeTxt.setText(vibeTag);
      return;
    }
    const container = this._createAvatarContainer(userId, avatarId, displayName, vibeTag, false);
    container.setPosition(x, y);
    this._avatars.set(userId, {
      container,
      userId,
      targetX: x,
      targetY: y,
      _targetDirection: direction || 'down',
      lastNetworkAt: null,
      lastUpdateAt: null,   // server updatedAt of the most recent applied update
      _walkFrameTimer: 0,
      _walkFrame: 0,
    });
  }

  _createAvatarContainer(userId, avatarId, displayName, vibeTag, isMe) {
    const sheetKey = getLobbyCharacterSheetKey(avatarId);
    const standingFrame = getCharacterFrame('down', null, false, 0);

    const sprite = this.add.sprite(0, 0, sheetKey, standingFrame);
    sprite.setOrigin(0.5, 1);
    sprite.setScale(SPRITE_SCALE);

    const items = [sprite];

    const spriteH = 64 * SPRITE_SCALE;
    const container = this.add.container(0, 0, items);
    container.setSize(32, spriteH);
    container.setDepth(10);
    this.physics.world.enable(container);

    container._sprite = sprite;
    container._avatarId = avatarId;

    // Create a glowing hover effect with multiple layers
    const glowGraphics = this.add.graphics();
    glowGraphics.setDepth(-2);
    glowGraphics.setVisible(false);
    container.add(glowGraphics);
    container._glowGraphics = glowGraphics;

    // Create sparkle particles
    const sparkles = [];
    for (let i = 0; i < 6; i++) {
      const sparkle = this.add.circle(0, 0, 2, 0xA855F7, 0); // Purple color
      sparkle.setDepth(5);
      container.add(sparkle);
      sparkles.push(sparkle);
    }
    container._sparkles = sparkles;

    // Name tag — scene-level objects (NOT container children) so they always
    // render above characters, map tiles and objects regardless of character
    // depth. Position is synced to the container every frame in _syncNametags.
    // nameBg depth 10000, nameTxt depth 10001 ensures text paints above its bg.
    const nameBg = this.add.graphics().setDepth(10000).setVisible(false);
    const nameTxt = this.add.text(0, 0, displayName, {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#ffffff',
      backgroundColor: 'rgba(0,0,0,0)',
      padding: { x: 5, y: 2 },
      resolution: 3,
    }).setOrigin(0.5, 1).setDepth(10001).setVisible(false);
    {
      const bgWidth = nameTxt.width + 12;
      const pad = 3;
      nameBg.fillStyle(0x000000, 0.75);
      nameBg.fillRoundedRect(-bgWidth / 2, -(nameTxt.height + pad), bgWidth, nameTxt.height + pad * 2, 6);
    }
    // Do NOT add to container — they live in the scene's own display list.
    container._nameBg = nameBg;

    // Vibe tags intentionally disabled — do not render any vibe label
    let vibeTxt = null;

    // Click to view profile (all avatars, including local player)
    // Expanded clickable area to cover the entire character body from head to feet
    // Since sprite origin is (0.5, 1), Y=0 is at the feet, and Y=-spriteH is at the head
    // We extend the area from above the head to well below the feet for easy clicking
    if (!this._usesResponsiveActionUi) {
      container.setInteractive(
        new Phaser.Geom.Rectangle(-24, -spriteH - 8, 48, spriteH + 20),
        Phaser.Geom.Rectangle.Contains
      );
      container.on('pointerdown', () => this._onAvatarClick?.(userId));
      container.on('pointerover', () => {
        this.input.setDefaultCursor('pointer');
        if (!isMe) {
          sprite.setTint(0xddddff);
          // Enable the glow effect
          container._hoverGlowActive = true;
          container._glowActive = true;
          container._glowTime = 0;
          if (container._glowGraphics) {
            container._glowGraphics.setVisible(true);
          }
        }
      });
      container.on('pointerout', () => {
        this.input.setDefaultCursor('default');
        if (!isMe) {
          sprite.clearTint();
          // Disable the hover glow, but keep responsive proximity glow if active.
          container._hoverGlowActive = false;
          if (!container._responsiveProximityGlow) {
            container._glowActive = false;
            if (container._glowGraphics) {
              container._glowGraphics.clear();
              container._glowGraphics.setVisible(false);
            }
            if (container._sparkles) {
              container._sparkles.forEach(s => s.setAlpha(0));
            }
          }
        }
      });

      nameTxt.setInteractive();
      nameTxt.on('pointerdown', () => this._onAvatarClick?.(userId));
      nameTxt.on('pointerover', () => {
        this.input.setDefaultCursor('pointer');
        // Enable the glow effect when hovering over name
        if (!isMe) {
          sprite.setTint(0xddddff);
          container._hoverGlowActive = true;
          container._glowActive = true;
          container._glowTime = 0;
          if (container._glowGraphics) {
            container._glowGraphics.setVisible(true);
          }
        }
      });
      nameTxt.on('pointerout', () => {
        this.input.setDefaultCursor('default');
        // Disable the glow effect when leaving name
        if (!isMe) {
          sprite.clearTint();
          container._hoverGlowActive = false;
          if (!container._responsiveProximityGlow) {
            container._glowActive = false;
            if (container._glowGraphics) {
              container._glowGraphics.clear();
              container._glowGraphics.setVisible(false);
            }
            if (container._sparkles) {
              container._sparkles.forEach(s => s.setAlpha(0));
            }
          }
        }
      });
    }

    container._nameTxt = nameTxt;
    container._vibeTxt = vibeTxt;
    container._userId = userId;

    return container;
  }

  // Set target position/direction for a remote avatar; lerp runs in update().
  updateRemoteAvatar(userId, x, y, direction, data = {}) {
    if (!userId || userId === this._myUserId) return;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    if (!this._avatars.has(userId)) {
      this.spawnRemoteAvatar(
        userId,
        data.avatarId || 'char_1',
        x,
        y,
        data.displayName || 'Wanderer',
        data.vibeTag || '',
        direction || 'down'
      );
    }
    const entry = this._avatars.get(userId);
    if (!entry) return;

    // Reject stale updates: if this packet's server timestamp is older than the
    // last one we applied, a reordered/replayed packet arrived — discard it.
    const incomingTs = typeof data.updatedAt === 'number' ? data.updatedAt : null;
    if (incomingTs !== null && entry.lastUpdateAt !== null && incomingTs <= entry.lastUpdateAt) {
      return;
    }
    entry.lastUpdateAt = incomingTs ?? Date.now();

    // Large position jumps (reconnect, burst after high latency) — snap instead
    // of lerping so the avatar doesn't slide across half the map visibly.
    if (entry.lastNetworkAt !== null) {
      const jumpDist = Phaser.Math.Distance.Between(entry.container.x, entry.container.y, x, y);
      if (jumpDist > REMOTE_SNAP_DISTANCE_PX) {
        entry.container.x = x;
        entry.container.y = y;
        console.debug(`[LobbyScene] ${userId} snapped ${Math.round(jumpDist)}px to avoid long lerp`);
      }
    }

    entry.targetX = x;
    entry.targetY = y;
    entry._targetDirection = direction || entry._targetDirection || 'down';
    entry.lastNetworkAt = Date.now();
    this._lastRemoteMoveAt = Date.now();
    if (data.avatarId) entry.container._avatarId = data.avatarId;
    if (data.displayName && entry.container?._nameTxt) entry.container._nameTxt.setText(data.displayName);
    if (data.vibeTag && entry.container?._vibeTxt) entry.container._vibeTxt.setText(data.vibeTag);
  }

  // Correct local avatar position after authoritative server response.
  // Rejects the server position if it falls on a blocked tile (e.g. stale Redis entry
  // that predates fountain-spawn-blocking) and keeps the player where they already are.
  correctMyAvatarPosition(x, y) {
    if (!this._myContainer) return;
    const tx = Math.floor(x / this._tileSize);
    const ty = Math.floor(y / this._tileSize);
    if (!this._canSpawnAt(tx, ty)) {
      console.warn(`[LobbyScene] correctMyAvatarPosition: server pos (${x},${y}) tile (${tx},${ty}) is blocked — ignoring`);
      return;
    }
    this._myContainer.setPosition(x, y);
    this._syncFeatureZone?.();
  }

  // Swap the local player's sprite texture to a different character sheet.
  // Called when the user changes their character in the settings modal without
  // leaving the lobby — avoids a full respawn.
  updateMyAvatarId(avatarId) {
    if (!this._myContainer?._sprite) return;
    const sheetKey = getLobbyCharacterSheetKey(avatarId);
    const standingFrame = getCharacterFrame('down', null, false, 0);
    this._myContainer._sprite.setTexture(sheetKey, standingFrame);
  }

  // Lerp all remote avatars toward their targets and animate walk frames.
  updateRemoteAvatarSmoothing(delta) {
    if (this._avatars.size === 0) return;
    const alpha = 1 - Math.exp(-delta / REMOTE_LERP_TIME_MS);

    this._avatars.forEach((entry) => {
      if (typeof entry.targetX !== 'number' || typeof entry.targetY !== 'number') return;

      const prevX = entry.container.x;
      const prevY = entry.container.y;

      entry.container.x += (entry.targetX - entry.container.x) * alpha;
      entry.container.y += (entry.targetY - entry.container.y) * alpha;

      const movedDist = Phaser.Math.Distance.Between(prevX, prevY, entry.container.x, entry.container.y);
      const remainDist = Phaser.Math.Distance.Between(
        entry.container.x, entry.container.y, entry.targetX, entry.targetY
      );

      // Snap to exact target when within 2 px.  Exponential lerp asymptotically
      // approaches the target and would otherwise keep the walk animation running
      // for ~25 extra frames of imperceptible micro-movement.
      if (remainDist < 2.0) {
        entry.container.x = entry.targetX;
        entry.container.y = entry.targetY;
      }

      // Walking only when the avatar actually moved a visible amount this frame.
      const isWalking = movedDist > 0.5;

      const sprite = entry.container._sprite;
      if (!sprite) return;

      if (isWalking) {
        entry._walkFrameTimer += delta;
        if (entry._walkFrameTimer >= WALK_FRAME_MS) {
          entry._walkFrameTimer = 0;
          entry._walkFrame = entry._walkFrame === 0 ? 1 : 0;
        }
        sprite.setFrame(getCharacterFrame(entry._targetDirection, null, true, entry._walkFrame));
      } else {
        entry._walkFrameTimer = 0;
        entry._walkFrame = 0;
        sprite.setFrame(getCharacterFrame(entry._targetDirection, null, false, 0));
      }
    });
  }

  removeRemoteAvatar(userId) {
    const entry = this._avatars.get(userId);
    if (!entry) return;
    const { container } = entry;
    if (container._nameBg) { container._nameBg.destroy(); container._nameBg = null; }
    if (container._nameTxt) { container._nameTxt.destroy(); container._nameTxt = null; }
    if (container._vibeTxt) { container._vibeTxt.destroy(); container._vibeTxt = null; }
    container.destroy();
    this._avatars.delete(userId);
  }

  removeRemoteAvatarsNotIn(activeUserIds = new Set()) {
    const active = activeUserIds instanceof Set ? activeUserIds : new Set(activeUserIds);
    Array.from(this._avatars.keys()).forEach((userId) => {
      if (!active.has(userId)) this.removeRemoteAvatar(userId);
    });
  }

  update(time, delta) {
    this._updateZoom(delta);
    this._syncFeatureZone?.();
    this._updateMusicDanceFloorGlow(time);
    this._updateWaterStrips(time);
    this._updateMyMovement(delta);
    this.updateRemoteAvatarSmoothing(delta);
    this.applyCameraPixelSnap();
    this._updatePlayerProximity();
    this._updateLightBlinks(delta);
  }

  // Called by the non-passive DOM wheel listener in LobbyPage.jsx.
  // deltaMode: 0 = pixel (Chrome/Safari, touchpad/mouse), 1 = line (Firefox mouse), 2 = page.
  stepZoom(direction) {
    const step = direction > 0 ? ZOOM_WHEEL_STEP : -ZOOM_WHEEL_STEP;
    this._targetZoom = Phaser.Math.Clamp(this._targetZoom + step, ZOOM_MIN, ZOOM_MAX);
    this._zoomDiscrete = true;
  }

  adjustZoomFromWheel(deltaY, deltaMode = 0) {
    const camera = this.cameras.main;
    if (!camera || !Number.isFinite(deltaY) || deltaY === 0) return;
    const nextZoom = Phaser.Math.Clamp(
      camera.zoom + (deltaY > 0 ? -ZOOM_WHEEL_STEP : ZOOM_WHEEL_STEP),
      ZOOM_MIN,
      ZOOM_MAX
    );
    if (nextZoom !== camera.zoom) {
      camera.setZoom(nextZoom);
      this._targetZoom = nextZoom;
      this.applyCameraPixelSnap();
    }
  }

  _updateZoom(delta) {
    const cam = this.cameras.main;
    let keyHeld = false;

    if (this._keyZoomIn?.isDown || this._keyZoomInNum?.isDown) {
      this._targetZoom = Phaser.Math.Clamp(this._targetZoom + ZOOM_STEP * delta, ZOOM_MIN, ZOOM_MAX);
      keyHeld = true;
    }
    if (this._keyZoomOut?.isDown || this._keyZoomOutNum?.isDown) {
      this._targetZoom = Phaser.Math.Clamp(this._targetZoom - ZOOM_STEP * delta, ZOOM_MIN, ZOOM_MAX);
      keyHeld = true;
    }

    const diff = this._targetZoom - cam.zoom;
    if (Math.abs(diff) < 0.0002) {
      if (cam.zoom !== this._targetZoom) cam.setZoom(this._targetZoom);
      this._zoomDiscrete = false;
      return;
    }

    // Frame-rate-independent exponential approach.
    // Three rates:
    //   0.25 — key held: camera tracks key press with minimal perceived lag
    //   0.18 — discrete mouse-wheel click: fast settle so each click feels snappy
    //   0.10 — touchpad / magic mouse: cinematic ease-out deceleration
    const rate = keyHeld ? 0.25 : this._zoomDiscrete ? 0.18 : 0.10;
    const alpha = 1 - Math.pow(1 - rate, delta / 16.667);
    cam.setZoom(cam.zoom + diff * alpha);
    this.applyCameraPixelSnap();
  }

  snapCameraScrollValue(value, zoom = this.cameras.main?.zoom || 1) {
    const step = zoom > 0 ? 1 / zoom : 1;
    return Math.round(value / step) * step;
  }

  getClampedCameraScroll(scrollX, scrollY, camera = this.cameras.main) {
    if (!camera?.bounds) {
      return { x: scrollX, y: scrollY };
    }

    const cameraWidth  = camera.width  / camera.zoom;
    const cameraHeight = camera.height / camera.zoom;

    // Correct formula: max scroll = bounds origin + bounds size - viewport size.
    // The old code used (bounds.width - cameraWidth) for Y, omitting bounds.y,
    // which caused the camera to stop ~TOP_CLIP pixels too early at the bottom.
    const maxScrollX = Math.max(camera.bounds.x, camera.bounds.x + camera.bounds.width  - cameraWidth);
    const maxScrollY = Math.max(camera.bounds.y, camera.bounds.y + camera.bounds.height - cameraHeight);
    return {
      x: Phaser.Math.Clamp(scrollX, camera.bounds.x, maxScrollX),
      y: Phaser.Math.Clamp(scrollY, camera.bounds.y, maxScrollY),
    };
  }

  applyCameraPixelSnap() {
    const camera = this.cameras.main;
    if (!camera) return;

    const snappedX = this.snapCameraScrollValue(camera.scrollX, camera.zoom);
    const snappedY = this.snapCameraScrollValue(camera.scrollY, camera.zoom);
    const clamped = this.getClampedCameraScroll(snappedX, snappedY, camera);
    camera.scrollX = clamped.x;
    camera.scrollY = clamped.y;
  }

  _setupMobileVirtualJoystick() {
    if (!this._isMobileDevice) return;

    const radius = this._usesResponsiveActionUi ? RESPONSIVE_JOYSTICK_RADIUS : MOBILE_JOYSTICK_RADIUS;
    const knobRadius = this._usesResponsiveActionUi ? RESPONSIVE_JOYSTICK_KNOB_RADIUS : MOBILE_JOYSTICK_KNOB_RADIUS;
    const deadZone = this._usesResponsiveActionUi ? RESPONSIVE_JOYSTICK_DEAD_ZONE : MOBILE_JOYSTICK_DEAD_ZONE;

    const base = this.add.circle(0, 0, radius, 0x0f172a, 0.22);
    base.setStrokeStyle(2, 0xffffff, 0.45);
    const knob = this.add.circle(0, 0, knobRadius, 0xffffff, 0.55);
    knob.setStrokeStyle(2, 0x111827, 0.55);

    const container = this.add.container(0, 0, [base, knob]);
    container.setScrollFactor(0);
    container.setDepth(1600);
    container.setAlpha(0);
    container.setVisible(false);

    this._virtualJoystick = {
      base,
      knob,
      container,
      fadeTween: null,
      pointerId: null,
      radius,
      deadZone,
    };

    this._handleJoystickPointerDown = (pointer) => {
      if (pointer.pointerType === 'mouse') return;
      this._trackTouchPointer(pointer);
      if (this._updatePinchZoomGesture()) return;
      if (!this._virtualJoystick || this._virtualJoystick.pointerId !== null) return;
      if (this._movementLocked) return;
      if (this._virtualJoystick.fadeTween) {
        this._virtualJoystick.fadeTween.stop();
        this._virtualJoystick.fadeTween = null;
      }

      this._virtualJoystick.container.setPosition(pointer.x, pointer.y);
      this._virtualJoystick.container.setVisible(true);
      this._virtualJoystick.container.setAlpha(0);
      this._virtualJoystick.fadeTween = this.tweens.add({
        targets: this._virtualJoystick.container,
        alpha: 1,
        duration: MOBILE_JOYSTICK_FADE_MS,
      });
      this._virtualJoystick.pointerId = pointer.id;
      this._updateMobileVirtualJoystick(pointer);
    };

    this._handleJoystickPointerMove = (pointer) => {
      this._trackTouchPointer(pointer);
      if (this._updatePinchZoomGesture()) return;
      if (!this._virtualJoystick || this._virtualJoystick.pointerId !== pointer.id) return;
      this._updateMobileVirtualJoystick(pointer);
    };

    this._handleJoystickPointerUp = (pointer) => {
      this._untrackTouchPointer(pointer);
      this._resetPinchZoomGesture();
      if (!this._virtualJoystick || this._virtualJoystick.pointerId !== pointer.id) return;
      this._resetMobileVirtualJoystick();
    };

    this.input.on('pointerdown', this._handleJoystickPointerDown);
    this.input.on('pointermove', this._handleJoystickPointerMove);
    this.input.on('pointerup', this._handleJoystickPointerUp);
    this.input.on('pointerupoutside', this._handleJoystickPointerUp);

    this.events.once('shutdown', () => this._destroyMobileVirtualJoystick());
    this.events.once('destroy', () => this._destroyMobileVirtualJoystick());
  }

  _trackTouchPointer(pointer) {
    if (!this._usesResponsiveActionUi || pointer.pointerType === 'mouse') return;
    this._activeTouchPointers.set(pointer.id, { x: pointer.x, y: pointer.y });
  }

  _untrackTouchPointer(pointer) {
    this._activeTouchPointers?.delete(pointer.id);
  }

  _getPinchDistance() {
    const pointers = Array.from(this._activeTouchPointers?.values?.() || []);
    if (pointers.length < 2) return 0;
    const [a, b] = pointers;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  _updatePinchZoomGesture() {
    if (!this._usesResponsiveActionUi) return false;
    const distance = this._getPinchDistance();
    if (!distance) return false;

    if (this._virtualJoystick?.pointerId !== null) {
      this._resetMobileVirtualJoystick();
    }

    const camera = this.cameras.main;
    if (!camera) return true;

    if (!this._pinchZoomStartDistance) {
      this._pinchZoomStartDistance = distance;
      this._pinchZoomStartZoom = camera.zoom || this._targetZoom || RESPONSIVE_DEFAULT_ZOOM;
      return true;
    }

    const nextZoom = Phaser.Math.Clamp(
      this._pinchZoomStartZoom * (distance / this._pinchZoomStartDistance),
      ZOOM_MIN,
      ZOOM_MAX,
    );
    camera.setZoom(nextZoom);
    this._targetZoom = nextZoom;
    this._zoomDiscrete = true;
    this.applyCameraPixelSnap();
    return true;
  }

  _resetPinchZoomGesture() {
    if ((this._activeTouchPointers?.size || 0) >= 2) return;
    this._pinchZoomStartDistance = 0;
    this._pinchZoomStartZoom = 0;
  }

  _updateMobileVirtualJoystick(pointer) {
    if (!this._virtualJoystick?.container) return;

    const centerX = this._virtualJoystick.container.x;
    const centerY = this._virtualJoystick.container.y;
    const dx = pointer.x - centerX;
    const dy = pointer.y - centerY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const radius = this._virtualJoystick.radius || MOBILE_JOYSTICK_RADIUS;
    const deadZone = this._virtualJoystick.deadZone || MOBILE_JOYSTICK_DEAD_ZONE;
    const clampedDistance = Math.min(distance, radius);
    const angle = distance > 0 ? Math.atan2(dy, dx) : 0;
    const joyX = Math.cos(angle) * clampedDistance;
    const joyY = Math.sin(angle) * clampedDistance;

    this._virtualJoystick.knob.setPosition(joyX, joyY);
    this._virtualInputState = {
      left: joyX < -deadZone,
      right: joyX > deadZone,
      up: joyY < -deadZone,
      down: joyY > deadZone,
    };
  }

  _resetMobileVirtualJoystick() {
    if (!this._virtualJoystick) return;

    this._virtualJoystick.pointerId = null;
    this._virtualJoystick.knob?.setPosition(0, 0);
    this._virtualInputState = { left: false, right: false, up: false, down: false };

    if (this._virtualJoystick.fadeTween) {
      this._virtualJoystick.fadeTween.stop();
      this._virtualJoystick.fadeTween = null;
    }
    this._virtualJoystick.fadeTween = this.tweens.add({
      targets: this._virtualJoystick.container,
      alpha: 0,
      duration: MOBILE_JOYSTICK_FADE_MS,
      onComplete: () => {
        if (!this._virtualJoystick?.container) return;
        this._virtualJoystick.container.setVisible(false);
      },
    });
  }

  _destroyMobileVirtualJoystick() {
    if (this.input && this._handleJoystickPointerDown) {
      this.input.off('pointerdown', this._handleJoystickPointerDown);
      this._handleJoystickPointerDown = null;
    }
    if (this.input && this._handleJoystickPointerMove) {
      this.input.off('pointermove', this._handleJoystickPointerMove);
      this._handleJoystickPointerMove = null;
    }
    if (this.input && this._handleJoystickPointerUp) {
      this.input.off('pointerup', this._handleJoystickPointerUp);
      this.input.off('pointerupoutside', this._handleJoystickPointerUp);
      this._handleJoystickPointerUp = null;
    }
    if (this._virtualJoystick?.fadeTween) {
      this._virtualJoystick.fadeTween.stop();
      this._virtualJoystick.fadeTween = null;
    }
    this._virtualJoystick?.container?.destroy(true);
    this._virtualJoystick = null;
    this._activeTouchPointers?.clear();
    this._pinchZoomStartDistance = 0;
    this._pinchZoomStartZoom = 0;
    this._virtualInputState = { left: false, right: false, up: false, down: false };
  }

  _updateMyMovement(delta) {
    if (!this._myContainer?.body) return;

    const body = this._myContainer.body;
    if (this._movementLocked) {
      body.setVelocity(0, 0);
      return;
    }
    if (isEditableElementActive()) {
      body.setVelocity(0, 0);
      return;
    }

    const keys = this._keys;
    const wasd = this._wasd;
    let vx = 0, vy = 0;

    const virtual = this._virtualInputState || {};

    if (keys.left.isDown || wasd.left.isDown || virtual.left) { vx = -AVATAR_SPEED; this._lastDir = 'left'; }
    else if (keys.right.isDown || wasd.right.isDown || virtual.right) { vx = AVATAR_SPEED; this._lastDir = 'right'; }

    if (keys.up.isDown || wasd.up.isDown || virtual.up) { vy = -AVATAR_SPEED; this._lastDir = 'up'; }
    else if (keys.down.isDown || wasd.down.isDown || virtual.down) { vy = AVATAR_SPEED; this._lastDir = 'down'; }

    if (vx !== 0 && vy !== 0) { vx *= 0.707; vy *= 0.707; }

    const cx = this._myContainer.x;
    const cy = this._myContainer.y;
    const dt = delta / 1000;

    // Tile-based collision: multi-point check at avatar foot-area leading edges.
    // HW = horizontal half-width (pixels), VR = vertical foot-area radius.
    if (this._blocked && (vx !== 0 || vy !== 0)) {
      const ts = this._tileSize;
      const HW = 11;  // half foot-width
      const VR = 8;   // vertical foot radius

      if (vx !== 0) {
        const nx = cx + vx * dt;
        const ex = nx + Math.sign(vx) * HW;
        if (!this._canMoveTo(Math.floor(ex / ts), Math.floor(cy / ts)) ||
          !this._canMoveTo(Math.floor(ex / ts), Math.floor((cy - VR) / ts))) vx = 0;
      }
      if (vy !== 0) {
        const ny = cy + vy * dt;
        const ey = ny + Math.sign(vy) * VR;
        if (!this._canMoveTo(Math.floor((cx - HW) / ts), Math.floor(ey / ts)) ||
          !this._canMoveTo(Math.floor((cx + HW) / ts), Math.floor(ey / ts))) vy = 0;
      }
    }

    // Player-to-player collision: prevent walking through other avatars.
    if ((vx !== 0 || vy !== 0) && this._avatars?.size > 0) {
      const nx = cx + vx * dt;
      const ny = cy + vy * dt;
      if (!this._canOccupyWorldPosition(nx, ny)) {
        const canX = vx !== 0 && this._canOccupyWorldPosition(cx + vx * dt, cy);
        const canY = vy !== 0 && this._canOccupyWorldPosition(cx, cy + vy * dt);
        if (canX && !canY) vy = 0;
        else if (canY && !canX) vx = 0;
        else { vx = 0; vy = 0; }
      }
    }

    body.setVelocity(vx, vy);

    // Animate sprite walk frames
    const isMoving = vx !== 0 || vy !== 0;
    const sprite = this._myContainer?._sprite;
    if (sprite) {
      if (isMoving) {
        this._walkFrameTimer += delta;
        if (this._walkFrameTimer >= WALK_FRAME_MS) {
          this._walkFrameTimer = 0;
          this._walkFrame = this._walkFrame === 0 ? 1 : 0;
        }
      } else {
        this._walkFrameTimer = 0;
        this._walkFrame = 0;
      }
      sprite.setFrame(getCharacterFrame(this._lastDir, null, isMoving, this._walkFrame));
    }

    // Throttle move events to ~20/sec (matches RoomScene and server rate limit headroom)
    this._moveThrottle += delta;
    if (this._moveThrottle >= 50 && isMoving) {
      this._moveThrottle = 0;
      this._onMove?.({
        x: Math.round(this._myContainer.x),
        y: Math.round(this._myContainer.y),
        direction: this._lastDir,
      });
    }
  }

  _getPlayerCollisionRadius() {
    // Sprites render at 32px × 0.75 scale = 24px wide; keep centers 26px apart
    // so sprites never visually overlap regardless of approach direction.
    return 26;
  }

  _canOccupyWorldPosition(worldX, worldY) {
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return false;
    if (!this._avatars || this._avatars.size === 0) return true;
    const radius = this._getPlayerCollisionRadius();
    const radiusSq = radius * radius;
    for (const entry of this._avatars.values()) {
      const { container } = entry;
      if (!container) continue;
      const avatarX = Number.isFinite(entry.targetX) ? entry.targetX : container.x;
      const avatarY = Number.isFinite(entry.targetY) ? entry.targetY : container.y;
      if (!Number.isFinite(avatarX) || !Number.isFinite(avatarY)) continue;
      const dx = worldX - avatarX;
      const dy = worldY - avatarY;
      if (dx * dx + dy * dy < radiusSq) return false;
    }
    return true;
  }

  _syncNametags() {
    // Sync scene-level name tags to their container's world position every frame
    // and apply Y-depth so characters lower on screen render in front.
    const hudScale = this._getHudTextScale();
    const syncOne = (container) => {
      if (!container) return;
      // Y-sort: characters at higher Y appear in front. +100 keeps all avatars
      // above tile layers which sit at depth 0.
      container.setDepth(100 + container.y);
      if (!container._nameTxt) return;
      const wx = Math.round(container.x);
      const wy = Math.round(container.y + NAMETAG_OFFSET_Y);
      container._nameTxt.setScale(hudScale).setPosition(wx, wy).setVisible(true);
      if (container._nameBg) container._nameBg.setScale(hudScale).setPosition(wx, wy).setVisible(true);
      if (container._vibeTxt) container._vibeTxt.setScale(hudScale).setPosition(wx, Math.round(wy - 20)).setVisible(true);
    };

    if (this._myContainer) syncOne(this._myContainer);
    this._avatars.forEach(({ container }) => syncOne(container));
  }

  _updateLightBlinks(delta) {
    // Update glow effect for hovered avatars
    const updateGlow = (container) => {
      if (!container || !container._glowActive || !container._glowGraphics) return;

      container._glowTime = (container._glowTime || 0) + delta;
      const time = container._glowTime;
      const gfx = container._glowGraphics;

      gfx.clear();

      // Draw radial glow behind character (multiple circles with decreasing alpha) - Purple
      const glowLayers = 5;
      for (let i = glowLayers; i > 0; i--) {
        const radius = 25 + (i * 8);
        const alpha = (0.15 / i) * (0.8 + Math.sin(time * 0.003) * 0.2);
        gfx.fillStyle(0xA855F7, alpha); // Purple color
        gfx.fillCircle(0, -20, radius);
      }

      // Animate sparkles
      if (container._sparkles) {
        container._sparkles.forEach((sparkle, i) => {
          const angle = (time * 0.001 + i * Math.PI * 2 / 6);
          const distance = 25 + Math.sin(time * 0.002 + i) * 5;
          const x = Math.cos(angle) * distance;
          const y = -25 + Math.sin(angle) * distance;

          sparkle.setPosition(x, y);
          const sparkleAlpha = 0.6 + Math.sin(time * 0.005 + i) * 0.4;
          sparkle.setAlpha(sparkleAlpha);
        });
      }
    };

    this._avatars.forEach(({ container }) => updateGlow(container));
  }

  // ── Proximity Chat ──────────────────────────────────────────────────────────

  _buildProxHint() {
    // Replaced by the React <ProximityKeyHint> DOM overlay in LobbyPage.
  }

  _updatePlayerProximity() {
    const RADIUS = 96;

    if (!this._myContainer || !this._eKey || !this._avatars?.size) {
      if (this._proxAvatar) {
        this._proxAvatar = null;
        this._setMobileProximityAction(null);
      }
      return;
    }

    let nearest = null;
    let nearestDist2 = RADIUS * RADIUS;
    for (const [userId, entry] of this._avatars) {
      const { container } = entry;
      if (!container) continue;
      const dx = this._myContainer.x - container.x;
      const dy = this._myContainer.y - container.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearestDist2) { nearestDist2 = d2; nearest = { userId, container }; }
    }

    const prevId = this._proxAvatar?.userId ?? null;
    const nextId = nearest?.userId ?? null;
    if (prevId !== nextId) {
      this._proxAvatar = nearest;
      this._setMobileProximityAction(nearest?.userId || null);
    }

    if (nearest && Phaser.Input.Keyboard.JustDown(this._eKey)) {
      if (typeof this._onProximityChat === 'function') {
        this._onProximityChat(nearest.userId);
      }
    }
  }

  shutdown() {
    this._proxAvatar = null;
    this._setMobileFeatureAction(null);
    this._setMobileProximityAction(null);
    this._musicDanceFloorGlow?.destroy();
    this._musicDanceFloorGlow = null;
    this._musicDanceFloorSpotlight?.forEach((item) => item?.destroy());
    this._musicDanceFloorSpotlight = null;
    this._leaderboardSpotlight?.forEach((item) => item?.destroy());
    this._leaderboardSpotlight = null;
    this._musicDanceFloorBounds = null;
    this._waterGfx?.destroy();
    this._waterGfx = null;
    this._waterShimmer?.destroy();
    this._waterShimmer = null;
    this._waterShimmerState = null;
    this._avatars.forEach(({ container, idleTween }) => {
      if (container._nameBg) container._nameBg.destroy();
      if (container._nameTxt) container._nameTxt.destroy();
      if (container._vibeTxt) container._vibeTxt.destroy();
      if (idleTween) idleTween.stop();
      container.destroy();
    });
    this._avatars.clear();
  }
}
