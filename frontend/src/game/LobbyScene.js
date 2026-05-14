import Phaser from 'phaser';
import { getLobbyMapData } from './lobbyMapData';

const AVATAR_SPEED = 160;
const IDLE_WANDER_INTERVAL = 3000;
const NAMETAG_OFFSET_Y = -38;

const AVATAR_COLORS = [
  0xff6b9d, 0x9b59b6, 0x6c63ff, 0x27ae60,
  0xf39c12, 0xe74c3c, 0x1abc9c, 0x3498db,
];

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
    this._lastDir = 'down';
    this._blocked = null;
    this._tileSize = 32;
    this._mapWidth = 100;
    this._mapHeight = 100;
    this._tilesetData = [];
    this._layerData = new Map();
    this._tilemap = null;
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

    this._renderTiledMap();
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

    this.physics.world.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.setBackgroundColor('#1a3a2a');
  }

  _renderTiledMap() {
    // Use Phaser's native TilemapLayer: putTileAt() is CPU-only (array writes),
    // so create() returns quickly. Phaser batches WebGL draws per-frame and
    // culls off-screen tiles, avoiding the massive synchronous drawFrame() loop
    // that the old RenderTexture approach required.
    const map = this.make.tilemap({
      width: this._mapWidth,
      height: this._mapHeight,
      tileWidth: this._tileSize,
      tileHeight: this._tileSize,
    });
    this._tilemap = map;

    const phaserTilesets = this._tilesetData
      .map((ts) =>
        map.addTilesetImage(ts.name, ts.key, ts.tileWidth, ts.tileHeight, 0, 0, ts.firstgid)
      )
      .filter(Boolean);

    const allLayers = [
      ...BOTTOM_LAYERS.map((name, i) => ({ name, depth: i })),
      ...TOP_LAYERS.map((name, i) => ({ name, depth: 50 + i })),
    ];

    allLayers.forEach(({ name, depth }) => {
      const layerData = this._layerData.get(name);
      if (!layerData) return;
      const layer = map.createBlankLayer(name, phaserTilesets, 0, 0, this._mapWidth, this._mapHeight);
      if (!layer) return;
      for (let y = 0; y < layerData.height; y++) {
        for (let x = 0; x < layerData.width; x++) {
          const gid = layerData.rows[y]?.[x] ?? 0;
          if (gid) layer.putTileAt(gid, x, y);
        }
      }
      layer.setDepth(depth);
    });
  }

  _buildBlockedMap() {
    const blocked = Array(this._mapHeight)
      .fill(null)
      .map(() => Array(this._mapWidth).fill(false));

    ['wall', 'hidden'].forEach((layerName) => {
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
    this.cameras.main.startFollow(container, true, 0.1, 0.1);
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
    const colorIndex = this._stringToColorIndex(userId);
    const bodyColor = AVATAR_COLORS[colorIndex];

    const g = this.add.graphics();

    // Shadow
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(0, 18, 32, 10);

    // Body circle
    g.fillStyle(bodyColor);
    g.fillCircle(0, 0, 16);

    // Face
    g.fillStyle(0xffe0b2);
    g.fillCircle(0, -2, 10);

    // Eyes
    g.fillStyle(0x333333);
    g.fillCircle(-4, -4, 2);
    g.fillCircle(4, -4, 2);

    // Smile
    g.lineStyle(1.5, 0x333333);
    g.beginPath();
    g.arc(0, -1, 4, 0.3, Math.PI - 0.3);
    g.strokePath();

    // "Me" indicator
    if (isMe) {
      g.lineStyle(2.5, 0xffd700);
      g.strokeCircle(0, 0, 18);
    }

    const container = this.add.container(0, 0, [g]);
    container.setSize(32, 32);
    container.setDepth(10);
    this.physics.world.enable(container);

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
      container.setInteractive(new Phaser.Geom.Circle(0, 0, 20), Phaser.Geom.Circle.Contains);
      container.on('pointerdown', () => {
        this._onAvatarClick?.(userId);
      });
      container.on('pointerover', () => {
        this.input.setDefaultCursor('pointer');
        g.clear();
        this._redrawAvatar(g, bodyColor, false, true);
      });
      container.on('pointerout', () => {
        this.input.setDefaultCursor('default');
        g.clear();
        this._redrawAvatar(g, bodyColor, false, false);
      });
    }

    container._nameTxt = nameTxt;
    container._vibeTxt = vibeTxt;
    container._userId = userId;

    return container;
  }

  _redrawAvatar(g, bodyColor, isMe, hovered) {
    g.fillStyle(0x000000, 0.18);
    g.fillEllipse(0, 18, 32, 10);
    g.fillStyle(hovered ? 0xffffff : bodyColor);
    g.fillCircle(0, 0, 16);
    g.fillStyle(0xffe0b2);
    g.fillCircle(0, -2, 10);
    g.fillStyle(0x333333);
    g.fillCircle(-4, -4, 2);
    g.fillCircle(4, -4, 2);
    g.lineStyle(1.5, 0x333333);
    g.beginPath();
    g.arc(0, -1, 4, 0.3, Math.PI - 0.3);
    g.strokePath();
    if (isMe) {
      g.lineStyle(2.5, 0xffd700);
      g.strokeCircle(0, 0, 18);
    }
    if (hovered) {
      g.lineStyle(2, 0xff6b9d);
      g.strokeCircle(0, 0, 20);
    }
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
    this.tweens.add({
      targets: container,
      x,
      y,
      duration: 120,
      ease: 'Linear',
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
    this._syncNametags();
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

    // Tile-based collision: check proposed destination before applying velocity
    if (this._blocked && (vx !== 0 || vy !== 0)) {
      const ts = this._tileSize;
      const cx = this._myContainer.x;
      const cy = this._myContainer.y;
      const dt = delta / 1000;

      if (vx !== 0) {
        const nx = cx + vx * dt;
        if (!this._canMoveTo(Math.floor(nx / ts), Math.floor(cy / ts))) vx = 0;
      }
      if (vy !== 0) {
        const ny = cy + vy * dt;
        if (!this._canMoveTo(Math.floor(cx / ts), Math.floor(ny / ts))) vy = 0;
      }
    }

    body.setVelocity(vx, vy);

    // Throttle move events to ~10/sec
    this._moveThrottle += delta;
    if (this._moveThrottle >= 100 && (vx !== 0 || vy !== 0)) {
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

  _stringToColorIndex(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash << 5) - hash + str.charCodeAt(i);
    return Math.abs(hash) % AVATAR_COLORS.length;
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
