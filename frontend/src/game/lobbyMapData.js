import lobbyMapTmx from '../../assets/maps/LobbyMap.tmx?raw';

const TILESET_IMAGE_BY_SOURCE = {
  'terrain_atlas.tsx': new URL('../../assets/tilesets/terrain_atlas.png', import.meta.url).href,
  'garden.tsx': new URL('../../assets/tilesets/garden.png', import.meta.url).href,
  'floors.tsx': new URL('../../assets/tilesets/floors.png', import.meta.url).href,
  'blonde-wood.tsx': new URL('../../assets/tilesets/blonde-wood.png', import.meta.url).href,
  'Speaker.tsx': new URL('../../assets/tilesets/Speaker.png', import.meta.url).href,
  'Guitar.tsx': new URL('../../assets/tilesets/Guitar.png', import.meta.url).href,
  'guitar1.tsx': new URL('../../assets/tilesets/guitar1.png', import.meta.url).href,
  'open_tileset.old.tsx': new URL('../../assets/tilesets/open_tileset.old.png', import.meta.url).href,
  'Lamp.tsx': new URL('../../assets/tilesets/Lamp.png', import.meta.url).href,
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
  'Fountain.tsx': new URL('../../assets/tilesets/Fountain.png', import.meta.url).href,
  'Drum.tsx': new URL('../../assets/tilesets/Drum.png', import.meta.url).href,
  'Fountain1.tsx': new URL('../../assets/tilesets/Fountain1.png', import.meta.url).href,
  'benches.tsx': new URL('../../assets/tilesets/benches.png', import.meta.url).href,
  'Wall.tsx': new URL('../../assets/tilesets/Wall.png', import.meta.url).href,
};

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

  const tilesets = [
    ...xml.matchAll(/<tileset firstgid="(\d+)" source="([^"]+)"\/>/g),
  ].map((m) => {
    const source = m[2];
    const sourceBase = getBasename(source);
    const imageUrl = TILESET_IMAGE_BY_SOURCE[sourceBase];
    return {
      firstgid: Number(m[1]),
      source,
      sourceBase,
      imageUrl,
      key: `lobby-ts-${sourceBase.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
      name: sourceBase.replace(/\.tsx$/i, ''),
      tileWidth,
      tileHeight,
    };
  });

  for (let i = 0; i < tilesets.length; i++) {
    tilesets[i].lastgid = (tilesets[i + 1]?.firstgid ?? Number.MAX_SAFE_INTEGER) - 1;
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
    const objects = [...m[2].matchAll(/<object\b([^>]*)\/>/g)].map((om) => {
      const attrs = parseObjectAttributes(om[1]);
      return {
        id: Number(attrs.id),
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

  const blocked = new Set();
  SPAWN_BLOCK_LAYERS.forEach((layerName) => {
    const layer = data.layers.find((l) => l.name === layerName);
    if (!layer) return;
    for (let ty = y1; ty <= y2; ty++) {
      for (let tx = x1; tx <= x2; tx++) {
        if ((layer.rows[ty]?.[tx] ?? 0) > 0) blocked.add(`${tx},${ty}`);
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
  const R = SPAWN_OCCUPY_RADIUS;

  const occupiedTileKeys = new Set();
  occupiedPositions.forEach(({ x, y }) => {
    const otx = Math.floor(x / tw);
    const oty = Math.floor(y / tw);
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
