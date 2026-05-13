import Phaser from 'phaser';

const TILE = 32;
const WORLD_W = 1600;
const WORLD_H = 1200;
const AVATAR_SPEED = 160;
const IDLE_WANDER_INTERVAL = 3000;
const NAMETAG_OFFSET_Y = -38;

const AVATAR_COLORS = [
  0xff6b9d, 0x9b59b6, 0x6c63ff, 0x27ae60,
  0xf39c12, 0xe74c3c, 0x1abc9c, 0x3498db,
];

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
  }

  init({ userId, onAvatarClick, onMove } = {}) {
    this._myUserId = userId;
    this._onAvatarClick = onAvatarClick;
    this._onMove = onMove;
  }

  preload() {
    // Grass tile — we generate it procedurally if no asset
  }

  create() {
    this._buildWorld();
    this._keys = this.input.keyboard.createCursorKeys();
    this.input.keyboard.addKeys('W,A,S,D');
    this._wasd = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    });

    // Camera follows player once spawned
    this.cameras.main.setBackgroundColor('#4a7c59');
  }

  _buildWorld() {
    const g = this.add.graphics();

    // Grass base
    g.fillStyle(0x4a7c59);
    g.fillRect(0, 0, WORLD_W, WORLD_H);

    // Darker grass patches for texture
    for (let row = 0; row < WORLD_H / TILE; row++) {
      for (let col = 0; col < WORLD_W / TILE; col++) {
        if ((row + col) % 3 === 0) {
          g.fillStyle(0x3d6b4a, 0.4);
          g.fillRect(col * TILE, row * TILE, TILE, TILE);
        }
      }
    }

    // Paths
    g.fillStyle(0xc8a96e, 0.7);
    g.fillRect(WORLD_W / 2 - 24, 0, 48, WORLD_H);       // vertical center path
    g.fillRect(0, WORLD_H / 2 - 24, WORLD_W, 48);        // horizontal center path

    // Fountain in center
    this._drawFountain(WORLD_W / 2, WORLD_H / 2);

    // Trees around edges and random spots
    const treeSpots = [
      [80, 80], [200, 120], [400, 60], [700, 80], [1000, 70], [1300, 90], [1500, 120],
      [60, 400], [60, 700], [60, 1000], [100, 1100],
      [1540, 300], [1540, 600], [1540, 900], [1500, 1100],
      [300, 1150], [600, 1150], [900, 1140], [1200, 1140],
      [400, 400], [800, 300], [1100, 450], [350, 800], [1200, 750],
    ];
    treeSpots.forEach(([tx, ty]) => this._drawTree(tx, ty));

    // Benches
    const benchSpots = [
      [WORLD_W / 2 - 120, WORLD_H / 2 - 80],
      [WORLD_W / 2 + 120, WORLD_H / 2 - 80],
      [WORLD_W / 2 - 120, WORLD_H / 2 + 80],
      [WORLD_W / 2 + 120, WORLD_H / 2 + 80],
    ];
    benchSpots.forEach(([bx, by]) => this._drawBench(bx, by));

    // World bounds
    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
  }

  _drawFountain(cx, cy) {
    const g = this.add.graphics();
    g.fillStyle(0x5b8ea8, 0.9);
    g.fillCircle(cx, cy, 60);
    g.fillStyle(0x7ab8d4, 0.7);
    g.fillCircle(cx, cy, 40);
    g.fillStyle(0xc8e8f4, 0.9);
    g.fillCircle(cx, cy, 16);
    g.lineStyle(3, 0x3a6a88, 0.9);
    g.strokeCircle(cx, cy, 60);
  }

  _drawTree(x, y) {
    const g = this.add.graphics();
    g.fillStyle(0x5a4020);
    g.fillRect(x - 5, y + 10, 10, 20);
    g.fillStyle(0x2d8c42);
    g.fillCircle(x, y, 22);
    g.fillStyle(0x3aac50);
    g.fillCircle(x - 6, y - 6, 14);
    g.fillStyle(0x1f6b30);
    g.fillCircle(x + 6, y + 4, 12);
  }

  _drawBench(x, y) {
    const g = this.add.graphics();
    g.fillStyle(0x8b6340);
    g.fillRect(x - 20, y, 40, 8);
    g.fillRect(x - 18, y - 10, 6, 10);
    g.fillRect(x + 12, y - 10, 6, 10);
  }

  spawnMyAvatar(userId, avatarId, startX = WORLD_W / 2, startY = WORLD_H / 2 + 100) {
    this._myUserId = userId;
    const container = this._createAvatarContainer(userId, avatarId, '▶ You', '', true);
    container.setPosition(startX, startY);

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
    this.physics.world.enable(container);

    // Name tag
    const nameTxt = this.add.text(0, NAMETAG_OFFSET_Y, displayName, {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#ffffff',
      backgroundColor: isMe ? '#9b59b6cc' : '#000000aa',
      padding: { x: 5, y: 2 },
    }).setOrigin(0.5, 1);

    // Vibe tag
    let vibeTxt = null;
    if (vibeTag) {
      vibeTxt = this.add.text(0, NAMETAG_OFFSET_Y - 18, vibeTag, {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: '#ff6b9d',
        backgroundColor: '#1a1a2ecc',
        padding: { x: 4, y: 2 },
      }).setOrigin(0.5, 1);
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

    // Attach metadata so we can update name/vibe later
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

    const wander = () => {
      const current = this._avatars.get(userId);
      if (!current) return;
      const { container } = current;
      const tx = Phaser.Math.Between(100, WORLD_W - 100);
      const ty = Phaser.Math.Between(100, WORLD_H - 100);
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

    if (vx !== 0 && vy !== 0) {
      vx *= 0.707;
      vy *= 0.707;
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
    // Keep nametags above all avatars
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
