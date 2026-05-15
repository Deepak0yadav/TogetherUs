import Phaser from 'phaser';
import { getLobbyMapData } from './lobbyMapData';
import {
  preloadCharacterSprites,
  getLobbyCharacterSheetKey,
  getCharacterFrame,
} from './characters';

const AVATAR_SPEED = 160;
const IDLE_WANDER_INTERVAL = 3000;
const NAMETAG_OFFSET_Y = -42;
const SPRITE_SCALE = 0.75;
const WALK_FRAME_MS = 180;
const ZOOM_MIN = 0.75;
const ZOOM_MAX = 2.0;
const ZOOM_STEP = 0.003;  // zoom units per ms while key held

// Layer render order: BOTTOM_LAYERS depth 0–3 (below avatars), TOP_LAYERS depth 50+ (above)
const BOTTOM_LAYERS = ['Ground', 'Floor', 'wall', 'Object'];
const TOP_LAYERS = ['OBJECT TOP', 'trunk', 'tree'];

export class LobbyScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LobbyScene' });
    this._avatars = new Map();   // userId -> { container, nameTag, vibeTag, tween }
    this._myUserId = null;
    this._myContainer = null;
    this._keys = null;
    this._onAvatarClick = null;  // callback(userId)
    this._onMove = null;         // callback({x, y, direction})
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
    this._keyZoomIn = null;
    this._keyZoomOut = null;
  }

  init({ userId, onAvatarClick, onMove } = {}) {
    this._myUserId = userId;
    this._onAvatarClick = onAvatarClick;
    this._onMove = onMove;
  }

  preload() {
    const mapData = getLobbyMapData();
    this._tileSize = mapData.tileWidth || 32;
    this._mapWidth = mapData.width;
    this._mapHeight = mapData.height;

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;
    const loadBg = this.add.rectangle(cx, cy, 280, 56, 0x000000, 0.75).setScrollFactor(0).setDepth(1000);
    const loadTxt = this.add.text(cx, cy, 'Loading lobby... 0%', {
      fontFamily: 'monospace', fontSize: '14px', color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1001);

    this.load.on('progress', (v) => {
      loadTxt.setText(`Loading lobby... ${Math.round(v * 100)}%`);
    });
    this.load.on('complete', () => {
      loadBg.destroy();
      loadTxt.destroy();
    });

    preloadCharacterSprites(this);

    mapData.tilesets
      .filter((ts) => ts.imageUrl)
      .forEach((ts) => {
        if (!this.textures.exists(ts.key)) {
          this.load.spritesheet(ts.key, ts.imageUrl, {
            frameWidth: ts.tileWidth,
            frameHeight: ts.tileHeight,
          });
        }
      });
  }

  create() {
    const mapData = getLobbyMapData();
    this._tileSize = mapData.tileWidth || 32;
    this._mapWidth = mapData.width;
    this._mapHeight = mapData.height;
    this._tilesetData = mapData.tilesets.filter((ts) => ts.imageUrl);
    this._layerData = new Map(mapData.layers.map((l) => [l.name, l]));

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

    this._keys = this.input.keyboard.createCursorKeys();
    this._wasd = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    });

    // Zoom keys: + / = for zoom-in, - for zoom-out (both main keyboard and numpad)
    this._keyZoomIn = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.PLUS);
    this._keyZoomOut = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.MINUS);
    this._keyZoomInNum = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.NUMPAD_ADD);
    this._keyZoomOutNum = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.NUMPAD_SUBTRACT);

    // Mouse-wheel zoom: scroll up = zoom in, scroll down = zoom out
    this.input.on('wheel', (_ptr, _objs, _dx, deltaY) => {
      const cam = this.cameras.main;
      cam.setZoom(Phaser.Math.Clamp(cam.zoom - deltaY * 0.0008, ZOOM_MIN, ZOOM_MAX));
    });

    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setZoom(1.0);
    this.cameras.main.setBackgroundColor('#1a3a2a');
  }

  // Returns the loaded Tileset object for a given GID, or null if the GID belongs
  // to a tileset with no backing PNG asset (e.g. Wall.tsx, Drum.tsx).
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

    const phaserTilesets = this._tilesetData
      .filter((ts) => this.textures.exists(ts.key))
      .map((ts) =>
        map.addTilesetImage(ts.name, ts.key, ts.tileWidth, ts.tileHeight, 0, 0, ts.firstgid)
      )
      .filter(Boolean);

    if (phaserTilesets.length === 0) {
      console.error('[LobbyScene] No tilesets loaded — map will be blank');
      return;
    }

    const warnedMissing = new Set();

    const allLayers = [
      ...BOTTOM_LAYERS.map((name, i) => ({ name, depth: i })),
      ...TOP_LAYERS.map((name, i) => ({ name, depth: 50 + i })),
    ];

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
            // Guard: skip GIDs with no loaded tileset to avoid putTileAt throwing
            // "Cannot read properties of undefined (reading '2')" in Phaser's
            // BuildTilesetIndex lookup (tilemap.tiles[gid] is undefined for
            // unregistered tilesets like Wall.tsx / Drum.tsx).
            if (!this._resolveTilesetByGid(gid)) {
              if (!warnedMissing.has(gid)) {
                warnedMissing.add(gid);
                console.warn(`[LobbyScene] Skipping GID ${gid} in layer "${name}" — no loaded tileset covers this GID (tileset PNG may be missing)`);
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
    });
  }

  _buildBlockedMap() {
    const blocked = Array(this._mapHeight)
      .fill(null)
      .map(() => Array(this._mapWidth).fill(false));

    // Explicit collision layers from the map author
    ['wall', 'hidden'].forEach((layerName) => {
      const data = this._layerData.get(layerName);
      if (!data) return;
      for (let y = 0; y < data.height; y++) {
        for (let x = 0; x < data.width; x++) {
          if ((data.rows[y]?.[x] ?? 0) > 0) blocked[y][x] = true;
        }
      }
    });

    // terrain_atlas = cobblestone walkable paths. Everything else in Object layer is solid
    // (plants, planters, bushes, fence posts, pond border, furniture — all garden and others).
    const WALKABLE_IN_OBJECT = new Set(['terrain_atlas']);
    // Block only large above-player structures in OBJECT TOP.
    // Also extend their footprint 1 tile downward so the avatar can't stand "behind" the
    // visible base/stand of a screen or sign panel (e.g. whiteboard stand, leaderboard base).
    const SOLID_IN_OBJECT_TOP = new Set(['Fountain1', 'LeaderBoard', 'Whiteboard']);
    const EXTEND_BELOW_OBJECT_TOP = new Set(['Whiteboard', 'LeaderBoard']);

    const allTilesets = getLobbyMapData().tilesets;
    const gidToName = (gid) => {
      for (const ts of allTilesets) {
        if (gid >= ts.firstgid && gid <= ts.lastgid) return ts.name;
      }
      return null;
    };

    const objData = this._layerData.get('Object');
    if (objData) {
      for (let y = 0; y < objData.height; y++) {
        for (let x = 0; x < objData.width; x++) {
          const gid = objData.rows[y]?.[x] ?? 0;
          if (!gid) continue;
          const name = gidToName(gid);
          if (name && !WALKABLE_IN_OBJECT.has(name)) blocked[y][x] = true;
        }
      }
    }

    const topData = this._layerData.get('OBJECT TOP');
    if (topData) {
      for (let y = 0; y < topData.height; y++) {
        for (let x = 0; x < topData.width; x++) {
          const gid = topData.rows[y]?.[x] ?? 0;
          if (!gid) continue;
          const name = gidToName(gid);
          if (!name) continue;
          if (SOLID_IN_OBJECT_TOP.has(name)) blocked[y][x] = true;
          // Extend 1 row below so the avatar can't stand behind the screen/panel base.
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
          if ((data.rows[y]?.[x] ?? 0) > 0) blocked[y][x] = true;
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

  // Search for a walkable spawn tile starting from the center of tileBounds, expanding outward.
  _findSpawnTileFromZone(tileBounds) {
    if (!tileBounds) return null;
    const cx = Math.floor((tileBounds.x1 + tileBounds.x2) / 2);
    const cy = Math.floor((tileBounds.y1 + tileBounds.y2) / 2);
    if (this._canSpawnAt(cx, cy)) return { x: cx, y: cy };
    for (let radius = 1; radius <= 5; radius++) {
      for (let gy = cy - radius; gy <= cy + radius; gy++) {
        for (let gx = cx - radius; gx <= cx + radius; gx++) {
          if (this._canSpawnAt(gx, gy)) return { x: gx, y: gy };
        }
      }
    }
    return null;
  }

  _findSpawnTile() {
    const spawnZone = getLobbyMapData().spawnZones?.[0];
    const tile = this._findSpawnTileFromZone(spawnZone?.tileBounds);
    if (tile) return tile;
    // Full-map scan fallback
    for (let ty = 0; ty < this._mapHeight; ty++) {
      for (let tx = 0; tx < this._mapWidth; tx++) {
        if (this._canSpawnAt(tx, ty)) return { x: tx, y: ty };
      }
    }
    // Hard fallback: zone center regardless of occupancy
    const tb = spawnZone?.tileBounds;
    if (tb) return { x: Math.floor((tb.x1 + tb.x2) / 2), y: Math.floor((tb.y1 + tb.y2) / 2) };
    return { x: Math.floor(this._mapWidth / 2), y: Math.floor(this._mapHeight / 2) };
  }

  spawnMyAvatar(userId, avatarId, startX, startY) {
    this._myUserId = userId;

    let wx, wy;
    if (startX != null && startY != null) {
      // Validate passed coords; fall back to zone search if the tile is occupied
      const tx = Math.floor(startX / this._tileSize);
      const ty = Math.floor(startY / this._tileSize);
      if (this._canSpawnAt(tx, ty)) { wx = startX; wy = startY; }
    }
    if (wx == null) {
      const tile = this._findSpawnTile();
      const pt = this._toWorldPoint(tile.x, tile.y);
      wx = pt.x;
      wy = pt.y;
    }

    const container = this._createAvatarContainer(userId, avatarId, '▶ You', '', true);
    container.setPosition(wx, wy);

    this.physics.world.enable(container);
    container.body.setCollideWorldBounds(true);

    this._myContainer = container;
    this.cameras.main.startFollow(container, true, 0.08, 0.08);
    return container;
  }

  spawnRemoteAvatar(userId, avatarId, x, y, displayName, vibeTag) {
    if (this._avatars.has(userId)) {
      this.updateRemoteAvatar(userId, x, y, 'down');
      return;
    }
    const container = this._createAvatarContainer(userId, avatarId, displayName, vibeTag, false);
    container.setPosition(x, y);
    this._avatars.set(userId, { container, userId });
    this._startIdleWander(userId);
  }

  _createAvatarContainer(userId, avatarId, displayName, vibeTag, isMe) {
    const sheetKey = getLobbyCharacterSheetKey(avatarId);
    const standingFrame = getCharacterFrame('down', null, false, 0);

    const sprite = this.add.sprite(0, 0, sheetKey, standingFrame);
    sprite.setOrigin(0.5, 1);
    sprite.setScale(SPRITE_SCALE);

    const items = [sprite];

    // Gold ring around the local player's sprite
    if (isMe) {
      const ring = this.add.graphics();
      const r = 14;
      ring.lineStyle(2.5, 0xffd700, 1);
      ring.strokeCircle(0, -r, r + 4);
      items.unshift(ring);
    }

    const spriteH = 64 * SPRITE_SCALE;
    const container = this.add.container(0, 0, items);
    container.setSize(32, spriteH);
    container.setDepth(10);
    this.physics.world.enable(container);

    container._sprite = sprite;
    container._avatarId = avatarId;

    // Name tag
    const nameTxt = this.add.text(0, NAMETAG_OFFSET_Y, displayName, {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#ffffff',
      backgroundColor: isMe ? '#9b59b6cc' : '#000000aa',
      padding: { x: 5, y: 2 },
    }).setOrigin(0.5, 1).setDepth(100);

    // Vibe tag
    let vibeTxt = null;
    if (vibeTag) {
      vibeTxt = this.add.text(0, NAMETAG_OFFSET_Y - 18, vibeTag, {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: '#ff6b9d',
        backgroundColor: '#1a1a2ecc',
        padding: { x: 4, y: 2 },
      }).setOrigin(0.5, 1).setDepth(100);
    }

    // Click to view profile (only non-me avatars)
    if (!isMe) {
      container.setInteractive(new Phaser.Geom.Rectangle(-16, -spriteH, 32, spriteH), Phaser.Geom.Rectangle.Contains);
      container.on('pointerdown', () => this._onAvatarClick?.(userId));
      container.on('pointerover', () => {
        this.input.setDefaultCursor('pointer');
        sprite.setTint(0xddddff);
      });
      container.on('pointerout', () => {
        this.input.setDefaultCursor('default');
        sprite.clearTint();
      });
    }

    container._nameTxt = nameTxt;
    container._vibeTxt = vibeTxt;
    container._userId = userId;

    return container;
  }

  _startIdleWander(userId) {
    const entry = this._avatars.get(userId);
    if (!entry) return;

    const worldW = this._mapWidth * this._tileSize;
    const worldH = this._mapHeight * this._tileSize;

    const wander = () => {
      const current = this._avatars.get(userId);
      if (!current) return;
      const { container } = current;
      const tx = Phaser.Math.Between(100, worldW - 100);
      const ty = Phaser.Math.Between(100, worldH - 100);
      const dist = Phaser.Math.Distance.Between(container.x, container.y, tx, ty);
      const dur = (dist / 80) * 1000;

      const tween = this.tweens.add({
        targets: container,
        x: tx,
        y: ty,
        duration: dur,
        ease: 'Linear',
        onComplete: () => {
          this.time.delayedCall(IDLE_WANDER_INTERVAL + Math.random() * 2000, wander);
        },
      });
      current.tween = tween;
    };

    this.time.delayedCall(Math.random() * 2000, wander);
  }

  updateRemoteAvatar(userId, x, y, direction) {
    const entry = this._avatars.get(userId);
    if (!entry) return;
    const { container } = entry;
    if (entry.tween) {
      entry.tween.stop();
      entry.tween = null;
    }
    if (container._sprite && direction) {
      container._sprite.setFrame(getCharacterFrame(direction, null, true, 0));
    }
    entry.tween = this.tweens.add({
      targets: container,
      x,
      y,
      duration: 120,
      ease: 'Linear',
      onComplete: () => {
        if (container._sprite && direction) {
          container._sprite.setFrame(getCharacterFrame(direction, null, false, 0));
        }
      },
    });
  }

  removeRemoteAvatar(userId) {
    const entry = this._avatars.get(userId);
    if (!entry) return;
    const { container } = entry;
    if (container._nameTxt) container._nameTxt.destroy();
    if (container._vibeTxt) container._vibeTxt.destroy();
    container.destroy();
    this._avatars.delete(userId);
  }

  update(time, delta) {
    this._updateMyMovement(delta);
    this._updateZoom(delta);
    this._syncNametags();
  }

  _updateZoom(delta) {
    const cam = this.cameras.main;
    let zd = 0;
    if (this._keyZoomIn?.isDown || this._keyZoomInNum?.isDown) zd = ZOOM_STEP * delta;
    if (this._keyZoomOut?.isDown || this._keyZoomOutNum?.isDown) zd = -ZOOM_STEP * delta;
    if (zd !== 0) cam.setZoom(Phaser.Math.Clamp(cam.zoom + zd, ZOOM_MIN, ZOOM_MAX));
  }

  _updateMyMovement(delta) {
    if (!this._myContainer?.body) return;

    const body = this._myContainer.body;
    const keys = this._keys;
    const wasd = this._wasd;
    let vx = 0, vy = 0;

    if (keys.left.isDown || wasd.left.isDown) { vx = -AVATAR_SPEED; this._lastDir = 'left'; }
    else if (keys.right.isDown || wasd.right.isDown) { vx = AVATAR_SPEED; this._lastDir = 'right'; }

    if (keys.up.isDown || wasd.up.isDown) { vy = -AVATAR_SPEED; this._lastDir = 'up'; }
    else if (keys.down.isDown || wasd.down.isDown) { vy = AVATAR_SPEED; this._lastDir = 'down'; }

    if (vx !== 0 && vy !== 0) { vx *= 0.707; vy *= 0.707; }

    // Tile-based collision: multi-point check at avatar foot-area leading edges.
    // HW = horizontal half-width (pixels), VR = vertical foot-area radius.
    if (this._blocked && (vx !== 0 || vy !== 0)) {
      const ts = this._tileSize;
      const cx = this._myContainer.x;
      const cy = this._myContainer.y;
      const dt = delta / 1000;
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

    // Throttle move events to ~10/sec
    this._moveThrottle += delta;
    if (this._moveThrottle >= 100 && isMoving) {
      this._moveThrottle = 0;
      this._onMove?.({
        x: Math.round(this._myContainer.x),
        y: Math.round(this._myContainer.y),
        direction: this._lastDir,
      });
    }
  }

  _syncNametags() {
    const syncContainer = (container) => {
      if (!container || !container._nameTxt) return;
      container._nameTxt.setPosition(container.x, container.y + NAMETAG_OFFSET_Y);
      if (container._vibeTxt) {
        container._vibeTxt.setPosition(container.x, container.y + NAMETAG_OFFSET_Y - 20);
      }
    };

    syncContainer(this._myContainer);
    this._avatars.forEach(({ container }) => syncContainer(container));
  }

  shutdown() {
    this._avatars.forEach(({ container }) => {
      if (container._nameTxt) container._nameTxt.destroy();
      if (container._vibeTxt) container._vibeTxt.destroy();
      container.destroy();
    });
    this._avatars.clear();
  }
}
