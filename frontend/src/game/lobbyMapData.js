import lobbyMapTmx from '../../assets/maps/LobbyMap.tmx?raw';
import fountainSpritesheetTsx from '../../assets/tilesets/fountain_spritesheet.tsx?raw';
import pondSpritesheetTsx from '../../assets/tilesets/pond_spritesheet.tsx?raw';
import lampSpritesheetTsx from '../../assets/tilesets/lamp_spritesheet.tsx?raw';

const TILESET_IMAGE_BY_SOURCE = {
  'terrain_atlas.tsx': new URL('../../assets/tilesets/terrain_atlas.png', import.meta.url).href,
  'garden.tsx': new URL('../../assets/tilesets/garden.png', import.meta.url).href,
  'floors.tsx': new URL('../../assets/tilesets/floors.png', import.meta.url).href,
  'blonde-wood.tsx': new URL('../../assets/tilesets/blonde-wood.png', import.meta.url).href,
  'Speaker.tsx': new URL('../../assets/tilesets/Speaker.png', import.meta.url).href,
  'Guitar.tsx': new URL('../../assets/tilesets/Guitar.png', import.meta.url).href,
  'guitar1.tsx': new URL('../../assets/tilesets/guitar1.png', import.meta.url).href,
  'open_tileset.old.tsx': new URL('../../assets/tilesets/open_tileset.old.png', import.meta.url).href,
  'base_out_atlas.tsx': new URL('../../assets/tilesets/base_out_atlas.png', import.meta.url).href,
  'movie_room_decor1.tsx': new URL('../../assets/tilesets/movie_room_decor1.png', import.meta.url).href,
  'Notice Board.tsx': new URL('../../assets/tilesets/Notice Board.png', import.meta.url).href,
  'StudyTable2.tsx': new URL('../../assets/tilesets/StudyTable2.png', import.meta.url).href,
  'house_inside.tsx': new URL('../../assets/tilesets/house_inside.png', import.meta.url).href,
  'Whiteboard.tsx': new URL('../../assets/tilesets/Whiteboard.png', import.meta.url).href,
  'Canva1.tsx': new URL('../../assets/tilesets/Canva1.png', import.meta.url).href,
  'Canva2.tsx': new URL('../../assets/tilesets/Canva2.png', import.meta.url).href,
  'Canva3.tsx': new URL('../../assets/tilesets/Canva3.png', import.meta.url).href,
  'Table1.tsx': new URL('../../assets/tilesets/Table1.png', import.meta.url).href,
  'Table2.tsx': new URL('../../assets/tilesets/Table2.png', import.meta.url).href,
  'LeaderBoard.tsx': new URL('../../assets/tilesets/LeaderBoard.png', import.meta.url).href,
  'First.tsx': new URL('../../assets/tilesets/First.png', import.meta.url).href,
  'Third.tsx': new URL('../../assets/tilesets/Third.png', import.meta.url).href,
  'Second.tsx': new URL('../../assets/tilesets/Second.png', import.meta.url).href,
  'Drum.tsx': new URL('../../assets/tilesets/Drum.png', import.meta.url).href,
  'benches.tsx': new URL('../../assets/tilesets/benches.png', import.meta.url).href,
  'Wall.tsx': new URL('../../assets/tilesets/Wall.png', import.meta.url).href,
  'fountain_spritesheet.tsx': new URL('../../assets/tilesets/fountain_spritesheet.png', import.meta.url).href,
  'pond_spritesheet.tsx': new URL('../../assets/tilesets/pond_spritesheet.png', import.meta.url).href,
  'lamp_spritesheet.tsx': new URL('../../assets/tilesets/lamp_spritesheet.png', import.meta.url).href,
};

const TILESET_XML_BY_SOURCE = {
  'fountain_spritesheet.tsx': fountainSpritesheetTsx,
  'pond_spritesheet.tsx': pondSpritesheetTsx,
  'lamp_spritesheet.tsx': lampSpritesheetTsx,
};

// Per-tileset frame size overrides for tilesets whose tile dimensions differ from
// the map's global tileWidth/tileHeight (e.g. large decorative sprites).
const TILESET_FRAME_OVERRIDE = {
  // tileWidth/tileHeight: pixel dimensions of each frame (overrides map global).
  // tileCount: total animation frames in the spritesheet.
  // animDuration: fallback ms per frame when the external TSX has no valid sequence.
  'fountain_spritesheet.tsx': { tileWidth: 256, tileHeight: 256, tileCount: 4, animDuration: 140 },
  'pond_spritesheet.tsx': { tileWidth: 320, tileHeight: 288, tileCount: 4, animDuration: 100 },
  'lamp_spritesheet.tsx': { tileWidth: 32, tileHeight: 96, tileCount: 4, animDuration: 200 },
};

const ANIMATED_OBJECT_TILESET_NAMES = new Set([
  'fountain_spritesheet',
  'pond_spritesheet',
  'lamp_spritesheet',
]);

// Feature zones named in the TMX Zones objectgroup.
// disabled:true zones are visually outlined red, block character entry, and
// show an "In Progress" popup instead of triggering normal zone actions.
const FEATURE_ZONE_DEFINITIONS = {
  canva: { id: 'canva', feature: 'canva', disabled: true },
  leaderboard: { id: 'leaderboard', feature: 'leaderboard' },
  music: { id: 'music', feature: 'music' },
};

// Spawn zone: object named "Spawn" in the Zones objectgroup
const SPAWN_ZONE_DEFINITIONS = {
  spawn: { id: 'spawn' },
};

function getBasename(filePath) {
  return filePath.split('/').pop().split('\\').pop();
}

function normalizeObjectName(name = '') {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseObjectAttributes(text) {
  return Object.fromEntries(
    [...text.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]])
  );
}

function toFiniteNumber(value, fallback = null) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

const parsedTilesetCache = new Map();

function parseExternalTileset(sourceBase) {
  const xml = TILESET_XML_BY_SOURCE[sourceBase];
  if (!xml) return null;
  if (parsedTilesetCache.has(sourceBase)) return parsedTilesetCache.get(sourceBase);

  const tilesetAttrs = parseObjectAttributes(xml.match(/<tileset\b([^>]*)>/)?.[1] || '');
  const imageAttrs = parseObjectAttributes(xml.match(/<image\b([^>]*)\/>/)?.[1] || '');
  const animations = [...xml.matchAll(/<tile\b([^>]*)>([\s\S]*?)<\/tile>/g)]
    .map((match) => {
      const attrs = parseObjectAttributes(match[1]);
      const localId = toFiniteNumber(attrs.id);
      const frames = [...match[2].matchAll(/<frame\b([^>]*)\/>/g)]
        .map((frameMatch) => {
          const frameAttrs = parseObjectAttributes(frameMatch[1]);
          const tileid = toFiniteNumber(frameAttrs.tileid);
          const duration = toFiniteNumber(frameAttrs.duration, 100);
          return tileid == null ? null : { tileid, duration };
        })
        .filter(Boolean);
      return localId == null || frames.length === 0 ? null : { localId, frames };
    })
    .filter(Boolean);

  const parsed = {
    name: tilesetAttrs.name || sourceBase.replace(/\.tsx$/i, ''),
    tileWidth: toFiniteNumber(tilesetAttrs.tilewidth),
    tileHeight: toFiniteNumber(tilesetAttrs.tileheight),
    tileCount: toFiniteNumber(tilesetAttrs.tilecount),
    columns: toFiniteNumber(tilesetAttrs.columns),
    imageWidth: toFiniteNumber(imageAttrs.width),
    imageHeight: toFiniteNumber(imageAttrs.height),
    animations,
  };
  parsedTilesetCache.set(sourceBase, parsed);
  return parsed;
}

function getFallbackAnimationDuration(animations, fallback = 100) {
  const durations = animations.flatMap((animation) => animation.frames.map((frame) => frame.duration));
  return durations.length ? Math.max(...durations) : fallback;
}

function normalizeTilesetAnimations(animations, tileCount, fallbackDuration) {
  const validAnimations = animations
    .map((animation) => ({
      localId: animation.localId,
      frames: animation.frames.filter(
        (frame) => frame.tileid >= 0 && (!tileCount || frame.tileid < tileCount)
      ),
    }))
    .filter(
      (animation) =>
        animation.frames.length > 0 &&
        animation.localId >= 0 &&
        (!tileCount || animation.localId < tileCount)
    );

  if (validAnimations.length > 0 || !tileCount) return validAnimations;

  return [
    {
      localId: 0,
      frames: Array.from({ length: tileCount }, (_, tileid) => ({
        tileid,
        duration: fallbackDuration,
      })),
    },
  ];
}

function shouldRenderAsAnimatedObject({ name, source, mapTileCount, tileCount }) {
  if (!ANIMATED_OBJECT_TILESET_NAMES.has(name)) return false;
  if (name !== 'fountain_spritesheet') return true;
  if (source.includes('../')) return true;
  return Boolean(mapTileCount && tileCount && mapTileCount <= tileCount);
}

function getTileBounds(object, tileWidth, tileHeight) {
  const x1 = Math.floor(object.x / tileWidth);
  const y1 = Math.floor(object.y / tileHeight);
  const x2 = Math.ceil((object.x + object.width) / tileWidth) - 1;
  const y2 = Math.ceil((object.y + object.height) / tileHeight) - 1;
  return { x1, y1, x2, y2 };
}

function parseCsvRows(csv, width, height) {
  const rows = csv
    .trim()
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .split(',')
        .map((v) => v.trim())
        .filter((v) => v !== '')
        .map((v) => {
          const n = Number(v);
          return Number.isFinite(n) ? n : 0;
        })
    )
    .filter((row) => row.length > 0)
    .slice(0, height);

  while (rows.length < height) rows.push(Array(width).fill(0));
  return rows.map((row) => {
    if (row.length > width) return row.slice(0, width);
    if (row.length < width) return [...row, ...Array(width - row.length).fill(0)];
    return row;
  });
}

function parseTmx(xml) {
  const mapMatch = xml.match(
    /<map[^>]*width="(\d+)"[^>]*height="(\d+)"[^>]*tilewidth="(\d+)"[^>]*tileheight="(\d+)"/
  );
  if (!mapMatch) throw new Error('Failed to parse map dimensions from LobbyMap.tmx');

  const tileWidth = Number(mapMatch[3]);
  const tileHeight = Number(mapMatch[4]);

  const seenKeys = new Map();
  const tilesetMatches = [...xml.matchAll(/<tileset firstgid="(\d+)" source="([^"]+)"\/>/g)];
  const tilesets = tilesetMatches.map((m, index) => {
    const source = m[2];
    const sourceBase = getBasename(source);
    const imageUrl = TILESET_IMAGE_BY_SOURCE[sourceBase];
    const externalTileset = parseExternalTileset(sourceBase);
    const frameDims = TILESET_FRAME_OVERRIDE[sourceBase] || {};
    const parsedAnimations = externalTileset?.animations || [];
    const fallbackDuration = frameDims.animDuration ?? getFallbackAnimationDuration(parsedAnimations);
    const parsedTileCount = frameDims.tileCount ?? externalTileset?.tileCount ?? null;
    const nextFirstgid = toFiniteNumber(tilesetMatches[index + 1]?.[1]);
    const mapTileCount = nextFirstgid ? nextFirstgid - Number(m[1]) : null;
    const name = externalTileset?.name || sourceBase.replace(/\.tsx$/i, '');
    // Make keys unique when the same basename appears more than once (e.g. the
    // duplicate ../fountain_spritesheet.tsx entry). Both still load the same
    // underlying texture; only the Phaser tileset registration name differs.
    const baseKey = `lobby-ts-${sourceBase.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;
    const count = (seenKeys.get(baseKey) || 0) + 1;
    seenKeys.set(baseKey, count);
    const key = count > 1 ? `${baseKey}-${count}` : baseKey;
    return {
      firstgid: Number(m[1]),
      source,
      sourceBase,
      imageUrl,
      mapTileCount,
      mapLastgid: nextFirstgid
        ? nextFirstgid - 1
        : (parsedTileCount ? Number(m[1]) + parsedTileCount - 1 : Number.MAX_SAFE_INTEGER),
      // Duplicate entries share the same texture, so keep the base key for lookups.
      key: baseKey,
      tilesetKey: key,
      name,
      tileWidth: frameDims.tileWidth ?? externalTileset?.tileWidth ?? tileWidth,
      tileHeight: frameDims.tileHeight ?? externalTileset?.tileHeight ?? tileHeight,
      tileCount: parsedTileCount,
      animDuration: fallbackDuration,
      animations: normalizeTilesetAnimations(parsedAnimations, parsedTileCount, fallbackDuration),
      renderAsAnimatedObject: shouldRenderAsAnimatedObject({
        name,
        source,
        mapTileCount,
        tileCount: parsedTileCount,
      }),
    };
  });

  for (let i = 0; i < tilesets.length; i++) {
    tilesets[i].lastgid = tilesets[i].tileCount
      ? tilesets[i].firstgid + tilesets[i].tileCount - 1
      : (tilesets[i + 1]?.firstgid ?? Number.MAX_SAFE_INTEGER) - 1;
  }

  const layers = [
    ...xml.matchAll(
      /<layer[^>]*name="([^"]+)"[^>]*width="(\d+)"[^>]*height="(\d+)"[^>]*>[\s\S]*?<data encoding="csv">([\s\S]*?)<\/data>[\s\S]*?<\/layer>/g
    ),
  ].map((m) => ({
    name: m[1],
    width: Number(m[2]),
    height: Number(m[3]),
    rows: parseCsvRows(m[4], Number(m[2]), Number(m[3])),
  }));

  const objectGroups = [
    ...xml.matchAll(/<objectgroup[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/objectgroup>/g),
  ].map((m) => {
    const groupName = m[1];
    const objects = [...m[2].matchAll(/<object\b([^>]*?)(?:\/>|>[\s\S]*?<\/object>)/g)].map((om) => {
      const attrs = parseObjectAttributes(om[1]);
      return {
        id: Number(attrs.id),
        gid: Number(attrs.gid || 0),
        name: attrs.name || '',
        x: Number(attrs.x || 0),
        y: Number(attrs.y || 0),
        width: Number(attrs.width || 0),
        height: Number(attrs.height || 0),
      };
    });
    return { name: groupName, objects };
  });

  const featureZones = objectGroups.flatMap((group) =>
    group.objects
      .map((obj) => {
        const definition = FEATURE_ZONE_DEFINITIONS[normalizeObjectName(obj.name)];
        if (!definition || !obj.width || !obj.height) return null;
        return {
          ...definition,
          name: obj.name,
          objectId: obj.id,
          groupName: group.name,
          tileBounds: getTileBounds(obj, tileWidth, tileHeight),
        };
      })
      .filter(Boolean)
  );

  const spawnZones = objectGroups.flatMap((group) =>
    group.objects
      .map((obj) => {
        const definition = SPAWN_ZONE_DEFINITIONS[normalizeObjectName(obj.name)];
        if (!definition || !obj.width || !obj.height) return null;
        return {
          ...definition,
          name: obj.name,
          objectId: obj.id,
          groupName: group.name,
          tileBounds: getTileBounds(obj, tileWidth, tileHeight),
        };
      })
      .filter(Boolean)
  );

  return {
    width: Number(mapMatch[1]),
    height: Number(mapMatch[2]),
    tileWidth,
    tileHeight,
    layers,
    tilesets,
    objectGroups,
    featureZones,
    spawnZones,
  };
}

export function getLobbyMapData() {
  if (!getLobbyMapData._cache) {
    getLobbyMapData._cache = parseTmx(lobbyMapTmx);
  }
  return getLobbyMapData._cache;
}

// Returns the center of the TMX Spawn zone as world-space pixel coordinates.
// Kept as a fallback; prefer pickLobbySpawnPoint() for actual spawning.
export function getLobbySpawnPoint() {
  const data = getLobbyMapData();
  const spawnZone = data.spawnZones?.[0];
  if (spawnZone?.tileBounds) {
    const { x1, x2, y1, y2 } = spawnZone.tileBounds;
    const tx = Math.floor((x1 + x2) / 2);
    const ty = Math.floor((y1 + y2) / 2);
    return {
      x: tx * data.tileWidth + Math.floor(data.tileWidth / 2),
      y: ty * data.tileHeight + Math.floor(data.tileHeight / 2),
    };
  }
  return {
    x: Math.floor(data.width / 2) * data.tileWidth + Math.floor(data.tileWidth / 2),
    y: Math.floor(data.height / 2) * data.tileHeight + Math.floor(data.tileHeight / 2),
  };
}

const SPAWN_BLOCK_LAYERS = ['hidden', 'wall', 'Object', 'OBJECT TOP', 'trunk', 'tree'];
// Tiles to keep clear around each occupied position (prevents visible overlap)
const SPAWN_OCCUPY_RADIUS = 2;

// Animated tilesets whose sprites are solid obstacles — full multi-tile footprint must be blocked.
// Must match SOLID_ANIMATED_COLLISION_TILESET_NAMES in LobbyScene.js.
const SOLID_ANIMATED_SPAWN_TILESET_NAMES = new Set(['fountain_spritesheet', 'pond_spritesheet']);

// Resolve which tileset a GID belongs to; returns the tileset entry or null.
function resolveTilesetByGid(tilesets, gid) {
  for (const ts of tilesets) {
    if (gid >= ts.firstgid && gid <= ts.lastgid) return ts;
  }
  return null;
}

// Returns all valid spawn tile candidates inside the TMX Spawn zone, cached after first call.
// Each entry: { tx, ty, x, y } where x/y are world-space pixel centres.
export function buildSpawnCandidates() {
  if (buildSpawnCandidates._cache) return buildSpawnCandidates._cache;

  const data = getLobbyMapData();
  const spawnZone = data.spawnZones?.[0];
  if (!spawnZone?.tileBounds) {
    buildSpawnCandidates._cache = [];
    return [];
  }

  const { x1, y1, x2, y2 } = spawnZone.tileBounds;
  const tw = data.tileWidth;
  const th = data.tileHeight;
  const mapW = data.width;
  const mapH = data.height;

  const blocked = new Set();

  SPAWN_BLOCK_LAYERS.forEach((layerName) => {
    const layer = data.layers.find((l) => l.name === layerName);
    if (!layer) return;

    if (layerName === 'Object') {
      // Scan the FULL Object layer (not just the spawn zone) so that large animated
      // sprites whose anchor sits outside the zone but whose footprint overlaps it
      // are correctly blocked. Each large tile only stores one anchor GID in Tiled;
      // we must expand it to cover the full sprite extent.
      for (let ty = 0; ty < layer.height; ty++) {
        for (let tx = 0; tx < layer.width; tx++) {
          const gid = layer.rows[ty]?.[tx] ?? 0;
          if (gid <= 0) continue;

          const ts = resolveTilesetByGid(data.tilesets, gid);
          if (ts && ts.renderAsAnimatedObject && SOLID_ANIMATED_SPAWN_TILESET_NAMES.has(ts.name)) {
            // Anchor is placed at the bottom-left of the sprite (Tiled object origin).
            // Expand upward and rightward to cover the full sprite footprint.
            const tilesWide = Math.max(1, Math.ceil(ts.tileWidth / tw));
            const tilesHigh = Math.max(1, Math.ceil(ts.tileHeight / th));
            const fMinX = tx;
            const fMaxX = tx + tilesWide - 1;
            const fMinY = ty - tilesHigh + 1;
            const fMaxY = ty;
            console.debug(
              `[buildSpawnCandidates] Blocking ${ts.name} footprint: ` +
              `anchor=(${tx},${ty}) size=${tilesWide}×${tilesHigh} ` +
              `tiles X[${fMinX}–${fMaxX}] Y[${fMinY}–${fMaxY}]`
            );
            for (let fy = Math.max(0, fMinY); fy <= Math.min(mapH - 1, fMaxY); fy++) {
              for (let fx = Math.max(0, fMinX); fx <= Math.min(mapW - 1, fMaxX); fx++) {
                blocked.add(`${fx},${fy}`);
              }
            }
          } else {
            // Non-animated object: block only the anchor tile (normal single-tile objects)
            blocked.add(`${tx},${ty}`);
          }
        }
      }
    } else {
      // All other layers: only scan within spawn zone bounds (fast path)
      for (let ty = y1; ty <= y2; ty++) {
        for (let tx = x1; tx <= x2; tx++) {
          if ((layer.rows[ty]?.[tx] ?? 0) > 0) blocked.add(`${tx},${ty}`);
        }
      }
    }
  });

  const candidates = [];
  for (let ty = y1; ty <= y2; ty++) {
    for (let tx = x1; tx <= x2; tx++) {
      if (!blocked.has(`${tx},${ty}`)) {
        candidates.push({ tx, ty, x: tx * tw + Math.floor(tw / 2), y: ty * th + Math.floor(th / 2) });
      }
    }
  }

  console.debug(
    `[buildSpawnCandidates] Zone (${x1},${y1})→(${x2},${y2}): ` +
    `${candidates.length} valid spawn tiles after blocking ${blocked.size} tiles`
  );

  buildSpawnCandidates._cache = candidates;
  return candidates;
}

// Pick a random valid spawn point that is not near any of the occupiedPositions.
// occupiedPositions: Array<{x, y}> in world-space pixels.
// Falls back to any valid candidate if all are occupied, then to zone centre.
export function pickLobbySpawnPoint(occupiedPositions = []) {
  const data = getLobbyMapData();
  const candidates = buildSpawnCandidates();

  if (candidates.length === 0) {
    console.warn('[lobbyMapData] No spawn candidates — using centre fallback');
    return getLobbySpawnPoint();
  }

  const tw = data.tileWidth;
  const th = data.tileHeight;
  const R = SPAWN_OCCUPY_RADIUS;

  const occupiedTileKeys = new Set();
  occupiedPositions.forEach(({ x, y }) => {
    const otx = Math.floor(x / tw);
    const oty = Math.floor(y / th);
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        occupiedTileKeys.add(`${otx + dx},${oty + dy}`);
      }
    }
  });

  let pool = candidates.filter((c) => !occupiedTileKeys.has(`${c.tx},${c.ty}`));
  if (pool.length === 0) {
    console.warn('[lobbyMapData] All spawn candidates occupied — picking any valid tile');
    pool = candidates;
  }

  return pool[Math.floor(Math.random() * pool.length)];
}
