import togetherFinalTmx from '../../assets/maps/together-final.tmx?raw';

const TILESET_IMAGE_BY_SOURCE = {
  'ground.tsx': new URL('../../assets/tilesets/base_out_atlas.png', import.meta.url).href,
  'random.tsx': new URL('../../assets/tilesets/terrain_atlas.png', import.meta.url).href,
  'furniture.tsx': new URL('../../assets/tilesets/blonde-wood.png', import.meta.url).href,
  'open_tileset_2x.tsx': new URL('../../assets/tilesets/open_tileset_2x.png', import.meta.url).href,
  'floors.tsx': new URL('../../assets/tilesets/floors.png', import.meta.url).href,
  'house_inside.tsx': new URL('../../assets/tilesets/house_inside.png', import.meta.url).href,
  'open_tileset.old.tsx': new URL('../../assets/tilesets/open_tileset.old.png', import.meta.url).href,
  'movie.tsx': new URL('../../assets/tilesets/movie.png', import.meta.url).href,
  'sofa.tsx': new URL('../../assets/tilesets/sofa.png', import.meta.url).href,
  'wall1.tsx': new URL('../../assets/tilesets/wall1.png', import.meta.url).href,
  'windows.tsx': new URL('../../assets/tilesets/windows.png', import.meta.url).href,
  'garden.tsx': new URL('../../assets/tilesets/garden.png', import.meta.url).href,
  'movie_room_decor1.tsx': new URL('../../assets/tilesets/movie_room_decor1.png', import.meta.url).href,
  'movie_room_decor2.tsx': new URL('../../assets/tilesets/movie_room_decor2.png', import.meta.url).href,
  'StudyLamp.tsx': new URL('../../assets/tilesets/StudyLamp.png', import.meta.url).href,
  'StudyTable1.tsx': new URL('../../assets/tilesets/StudyTable1.png', import.meta.url).href,
  'Notice Board.tsx': new URL('../../assets/tilesets/Notice Board.png', import.meta.url).href,
  'StudyTable2.tsx': new URL('../../assets/tilesets/StudyTable2.png', import.meta.url).href,
  'Book Shelf.tsx': new URL('../../assets/tilesets/Book Shelf.png', import.meta.url).href,
  'Study Chair.tsx': new URL('../../assets/tilesets/Study Chair.png', import.meta.url).href,
  // New tilesets added with map redesign
  'guitar1.tsx': new URL('../../assets/tilesets/guitar1.png', import.meta.url).href,
  'music.tsx': new URL('../../assets/tilesets/music.png', import.meta.url).href,
  'shelf.tsx': new URL('../../assets/tilesets/shelf.png', import.meta.url).href,
  'BedRoomLabel.tsx': new URL('../../assets/tilesets/BedRoomLabel.png', import.meta.url).href,
  'BoysLAbel.tsx': new URL('../../assets/tilesets/BoysLAbel.png', import.meta.url).href,
  'GAmeTAble.tsx': new URL('../../assets/tilesets/GAmeTAble.png', import.meta.url).href,
  'GamesLabel.tsx': new URL('../../assets/tilesets/GamesLabel.png', import.meta.url).href,
  'Gaming SetUp.tsx': new URL('../../assets/tilesets/Gaming SetUp.png', import.meta.url).href,
  'GamingLamp.tsx': new URL('../../assets/tilesets/GamingLamp.png', import.meta.url).href,
  'GamingMat.tsx': new URL('../../assets/tilesets/GamingMat.png', import.meta.url).href,
  'GamingShelf.tsx': new URL('../../assets/tilesets/GamingShelf.png', import.meta.url).href,
  'GardenLabel.tsx': new URL('../../assets/tilesets/GardenLabel.png', import.meta.url).href,
  'GirlsLAbel.tsx': new URL('../../assets/tilesets/GirlsLAbel.png', import.meta.url).href,
  'Guitar.tsx': new URL('../../assets/tilesets/Guitar.png', import.meta.url).href,
  'KitchenLAbel.tsx': new URL('../../assets/tilesets/KitchenLAbel.png', import.meta.url).href,
  'Mario.tsx': new URL('../../assets/tilesets/Mario.png', import.meta.url).href,
  'Mic.tsx': new URL('../../assets/tilesets/Mic.png', import.meta.url).href,
  'MovieLabel.tsx': new URL('../../assets/tilesets/MovieLabel.png', import.meta.url).href,
  'MusicLabel.tsx': new URL('../../assets/tilesets/MusicLabel.png', import.meta.url).href,
  'Speaker.tsx': new URL('../../assets/tilesets/Speaker.png', import.meta.url).href,
  'StudyLAbel.tsx': new URL('../../assets/tilesets/StudyLAbel.png', import.meta.url).href,
  'Table.tsx': new URL('../../assets/tilesets/Table.png', import.meta.url).href,
  'VideoLAbel.tsx': new URL('../../assets/tilesets/VideoLAbel.png', import.meta.url).href,
  'courtyard.tsx': new URL('../../assets/tilesets/courtyard.png', import.meta.url).href,
};

const FEATURE_ZONE_DEFINITIONS = {
  'watch movie': {
    id: 'watch-movie',
    feature: 'watch',
    hintText: 'Press X to Watch Together',
    backendZone: 'lounge',
  },
  study: {
    id: 'study',
    feature: 'study',
    hintText: 'Press X to Open Study Tools',
    backendZone: 'office',
  },
  'sitting area': {
    id: 'sitting-area',
    feature: 'garden-call',
    hintText: 'Press X to Start Garden Video Call',
    backendZone: 'garden',
  },
  games: {
    id: 'games',
    feature: 'games',
    hintText: 'Press X to Play Together',
    backendZone: null,
  },
  music: {
    id: 'music',
    feature: 'music',
    hintText: 'Press X to Listen Together',
    backendZone: null,
  },
};

const SPAWN_ZONE_DEFINITIONS = {
  'boy bed': { id: 'boy-bed', gender: 'male' },
  'girl bed': { id: 'girl-bed', gender: 'female' },
};

function normalizeSpawnGender(gender = 'male') {
  const value = String(gender || '').trim().toLowerCase();
  return value === 'female' || value === 'girl' ? 'female' : 'male';
}

function getSpawnTileCandidatesFromBounds(tileBounds) {
  if (!tileBounds) return [];

  const candidates = [];
  const seen = new Set();
  const addCandidate = (x, y) => {
    const key = `${x},${y}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ x, y });
  };

  const centerX = Math.floor((tileBounds.x1 + tileBounds.x2) / 2);
  [
    [centerX, tileBounds.y2 + 1],
    [centerX - 1, tileBounds.y2 + 1],
    [centerX + 1, tileBounds.y2 + 1],
    [centerX, tileBounds.y2 + 2],
    [tileBounds.x1, tileBounds.y2 + 1],
    [tileBounds.x2, tileBounds.y2 + 1],
  ].forEach(([x, y]) => addCandidate(x, y));

  for (let radius = 0; radius <= 3; radius++) {
    for (let y = tileBounds.y1 - radius; y <= tileBounds.y2 + radius + 1; y++) {
      for (let x = tileBounds.x1 - radius; x <= tileBounds.x2 + radius; x++) {
        addCandidate(x, y);
      }
    }
  }

  return candidates;
}

function getLayerRows(mapData, layerName) {
  return mapData.layers.find((layer) => layer.name === layerName)?.rows || null;
}

function resolveTilesetByGid(mapData, gid) {
  if (!gid || gid <= 0) return null;
  return mapData.tilesets.find((tileset) => tileset.firstgid <= gid && gid <= tileset.lastgid) || null;
}

function buildTogetherBlockedMap(mapData) {
  const blocked = Array(mapData.height).fill(null).map(() => Array(mapData.width).fill(false));
  const explicitWalkableTiles = [
    [25, 24],
    [21, 28],
    [25, 28],
    [42, 38],
  ];

  const collectBlocked = (layerName, shouldBlock) => {
    const rows = getLayerRows(mapData, layerName);
    if (!rows) return;

    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        const tileIndex = rows[y]?.[x] ?? 0;
        if (tileIndex <= 0) continue;
        if (shouldBlock && !shouldBlock(tileIndex)) continue;
        blocked[y][x] = true;
      }
    }
  };

  collectBlocked('walls');

  const isFloorOrLabel = (id) =>
    (id >= 1 && id <= 1024) ||
    (id >= 9401 && id <= 11448) ||
    (id >= 18510);
  const isMovieRoomTile = (id) =>
    (id >= 12243 && id <= 12270) ||
    (id >= 18416 && id <= 18428);
  const getTilesetName = (id) => resolveTilesetByGid(mapData, id)?.name ?? null;
  const isTableTile = (id) => /table/i.test(getTilesetName(id) || '');
  const isLegacyOpenTilesetObject = (id) => getTilesetName(id) === 'open_tileset.old';

  const solidSet = new Set();
  const solidTileIds = new Map();
  const objectsRows = getLayerRows(mapData, 'objects');
  if (objectsRows) {
    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        const tileIndex = objectsRows[y]?.[x] ?? 0;
        if (tileIndex > 0 && !isFloorOrLabel(tileIndex) && resolveTilesetByGid(mapData, tileIndex)) {
          const key = `${x},${y}`;
          solidSet.add(key);
          solidTileIds.set(key, tileIndex);
        }
      }
    }
  }

  for (const key of solidSet) {
    const [x, y] = key.split(',').map(Number);
    const tileIndex = solidTileIds.get(key) ?? 0;
    if (
      isMovieRoomTile(tileIndex) ||
      isTableTile(tileIndex) ||
      isLegacyOpenTilesetObject(tileIndex)
    ) {
      blocked[y][x] = true;
      continue;
    }

    const belowKey = `${x},${y + 1}`;
    if (!solidSet.has(belowKey)) {
      blocked[y][x] = true;
      continue;
    }

    const belowTileIndex = solidTileIds.get(belowKey) ?? 0;
    if (
      getTilesetName(tileIndex) !== getTilesetName(belowTileIndex) ||
      belowTileIndex <= tileIndex
    ) {
      blocked[y][x] = true;
    }
  }

  collectBlocked('Trunk');
  collectBlocked('tree', (id) => !(id >= 1 && id <= 2048) && !(id >= 2561 && id <= 9400));

  TOGETHER_LAYOUT.interactions.forEach((item) => {
    item.interactionZone.forEach((zoneKey) => {
      const [x, y] = zoneKey.split(',').map(Number);
      if (blocked[y]?.[x] != null) blocked[y][x] = false;
    });
    const [snapX, snapY] = item.snapPosition;
    if (blocked[snapY]?.[snapX] != null) blocked[snapY][snapX] = false;
  });

  explicitWalkableTiles.forEach(([x, y]) => {
    if (blocked[y]?.[x] != null) blocked[y][x] = false;
  });

  return blocked;
}

export function isTogetherTileWalkable(x, y) {
  const mapData = getTogetherMapData();
  if (x < 0 || x >= mapData.width || y < 0 || y >= mapData.height) return false;

  if (!mapData._blockedCache) {
    mapData._blockedCache = buildTogetherBlockedMap(mapData);
  }

  return !mapData._blockedCache[y]?.[x];
}

export function getTogetherSpawnTile(gender = 'male', canUseTile = null) {
  const normalizedGender = normalizeSpawnGender(gender);
  const spawnZone = (getTogetherMapData().spawnZones || []).find(
    (zone) => zone.gender === normalizedGender
  );
  const candidates = getSpawnTileCandidatesFromBounds(spawnZone?.tileBounds);
  const validator = typeof canUseTile === 'function' ? canUseTile : isTogetherTileWalkable;
  const tile = candidates.find((candidate) => validator(candidate.x, candidate.y));

  return tile || TOGETHER_LAYOUT.spawn;
}

export function getTogetherSpawnPoint(gender = 'male', tileSize = 32, canUseTile = null) {
  const spawnTile = getTogetherSpawnTile(gender, canUseTile);
  return {
    x: spawnTile.x * tileSize + tileSize / 2,
    y: spawnTile.y * tileSize + tileSize / 2,
    tile: spawnTile,
  };
}

export function isTogetherLegacyOutdoorSpawnPoint(position, tileSize = 32) {
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    return false;
  }

  return (
    Math.floor(position.x / tileSize) === TOGETHER_LAYOUT.spawn.x &&
    Math.floor(position.y / tileSize) === TOGETHER_LAYOUT.spawn.y
  );
}

// Map: 65×51 tiles, 32×32 px each.
// Indoor area: x=13–43, y=8–40. Outdoor: x=0–12.
// Object positions from TMX objectgroup "Room":
//   BOY BED  tile(14,9)  3×3   GIRL BED  tile(29,9) 3×3
//   Games    tile(14,26) 3×3   Music     tile(22,27) 3×2
//   Sitting  tile(32,22) 4×2   Watch     tile(17,34) 5×2   Study tile(34,32) 7×3
export const TOGETHER_LAYOUT = {
  // Fallback spawn (outdoor, always walkable)
  spawn: { x: 6, y: 20 },
  zones: [
    // Upper indoor — bedrooms
    { id: 'bedroom', x: 13, y: 8,  width: 18, height: 9,  label: "Boy's Bedroom",  color: 0xec4899 },
    { id: 'bedroom', x: 31, y: 8,  width: 13, height: 9,  label: "Girl's Bedroom", color: 0xf472b6 },
    // Mid indoor — activity rooms
    { id: 'games',   x: 13, y: 17, width: 9,  height: 13, label: 'Games Room',     color: 0x6366f1 },
    { id: 'music',   x: 22, y: 17, width: 10, height: 13, label: 'Music Room',     color: 0x8b5cf6 },
    { id: 'garden',  x: 32, y: 17, width: 12, height: 13, label: 'Garden',         color: 0x22c55e },
    // Lower indoor — movie + study
    { id: 'lounge',  x: 13, y: 30, width: 19, height: 10, label: 'Movie Room',     color: 0xa855f7 },
    { id: 'office',  x: 32, y: 30, width: 12, height: 10, label: 'Study Room',     color: 0x14b8a6 },
  ],
  interactions: [],
};

function getBasename(filePath) {
  return filePath.split('/').pop().split('\\').pop();
}

function normalizeObjectName(name = '') {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseObjectAttributes(text) {
  return Object.fromEntries(
    [...text.matchAll(/(\w+)="([^"]*)"/g)].map((match) => [match[1], match[2]])
  );
}

function getTileBounds(object, tileWidth, tileHeight) {
  const x1 = Math.floor(object.x / tileWidth);
  const y1 = Math.floor(object.y / tileHeight);
  const x2 = Math.ceil((object.x + object.width) / tileWidth) - 1;
  const y2 = Math.ceil((object.y + object.height) / tileHeight) - 1;

  return { x1, y1, x2, y2 };
}

function resolveGitConflicts(text) {
  if (!text.includes('<<<<<<<')) {
    return text;
  }

  const lines = text.split(/\r?\n/);
  const resolved = [];
  let mode = 'normal';

  for (const line of lines) {
    if (line.startsWith('<<<<<<< ')) {
      mode = 'head';
      continue;
    }

    if (line.startsWith('=======')) {
      if (mode === 'head') {
        mode = 'other';
      }
      continue;
    }

    if (line.startsWith('>>>>>>> ')) {
      mode = 'normal';
      continue;
    }

    if (mode === 'normal' || mode === 'head') {
      resolved.push(line);
    }
  }

  return resolved.join('\n');
}

function parseCsvRows(csv, width, height, layerName) {
  const parsedRows = csv
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value !== '')
        .map((value) => {
          const num = Number(value);
          return Number.isFinite(num) ? num : 0;
        })
    );

  if (parsedRows.length !== height) {}

  const normalizedRows = parsedRows.slice(0, height);
  while (normalizedRows.length < height) {
    normalizedRows.push(Array(width).fill(0));
  }

  return normalizedRows.map((row, index) => {
    if (row.length !== width) {}

    if (row.length > width) {
      return row.slice(0, width);
    }

    if (row.length < width) {
      return [...row, ...Array(width - row.length).fill(0)];
    }

    return row;
  });
}

function parseTmx(xml) {
  const normalizedXml = resolveGitConflicts(xml);
  const mapMatch = normalizedXml.match(/<map[^>]*width="(\d+)"[^>]*height="(\d+)"[^>]*tilewidth="(\d+)"[^>]*tileheight="(\d+)"/);
  if (!mapMatch) throw new Error('Failed to parse map dimensions from together-final.tmx');

  const tilesets = [...normalizedXml.matchAll(/<tileset firstgid="(\d+)" source="([^"]+)"\/>/g)].map((match) => {
    const source = match[2];
    const sourceBase = getBasename(source);
    const imageUrl = TILESET_IMAGE_BY_SOURCE[sourceBase];
    return {
      firstgid: Number(match[1]),
      source,
      sourceBase,
      imageUrl,
      key: `tileset-${sourceBase.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
      name: sourceBase.replace(/\.tsx$/i, ''),
      tileWidth: Number(mapMatch[3]),
      tileHeight: Number(mapMatch[4]),
    };
  });

  for (let index = 0; index < tilesets.length; index++) {
    const next = tilesets[index + 1];
    tilesets[index].lastgid = (next?.firstgid ?? Number.MAX_SAFE_INTEGER) - 1;
  }

  const layers = [...normalizedXml.matchAll(/<layer[^>]*name="([^"]+)"[^>]*width="(\d+)"[^>]*height="(\d+)"[^>]*>[\s\S]*?<data encoding="csv">([\s\S]*?)<\/data>[\s\S]*?<\/layer>/g)].map((match) => {
    const width = Number(match[2]);
    const height = Number(match[3]);
    const name = match[1];
    return {
      name,
      width,
      height,
      rows: parseCsvRows(match[4], width, height, name),
    };
  });

  const objectGroups = [...normalizedXml.matchAll(/<objectgroup[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/objectgroup>/g)].map((match) => {
    const groupName = match[1];
    const objects = [...match[2].matchAll(/<object\b([^>]*)\/>/g)].map((objectMatch) => {
      const attrs = parseObjectAttributes(objectMatch[1]);
      return {
        id: Number(attrs.id),
        name: attrs.name || '',
        x: Number(attrs.x || 0),
        y: Number(attrs.y || 0),
        width: Number(attrs.width || 0),
        height: Number(attrs.height || 0),
      };
    });

    return {
      name: groupName,
      objects,
    };
  });

  const featureZones = objectGroups.flatMap((group) =>
    group.objects
      .map((object) => {
        const definition = FEATURE_ZONE_DEFINITIONS[normalizeObjectName(object.name)];
        if (!definition) return null;

        return {
          ...definition,
          name: object.name,
          objectId: object.id,
          groupName: group.name,
          tileBounds: getTileBounds(object, Number(mapMatch[3]), Number(mapMatch[4])),
        };
      })
      .filter(Boolean)
  );

  const spawnZones = objectGroups.flatMap((group) =>
    group.objects
      .map((object) => {
        const definition = SPAWN_ZONE_DEFINITIONS[normalizeObjectName(object.name)];
        if (!definition) return null;

        return {
          ...definition,
          name: object.name,
          objectId: object.id,
          groupName: group.name,
          tileBounds: getTileBounds(object, Number(mapMatch[3]), Number(mapMatch[4])),
        };
      })
      .filter(Boolean)
  );

  return {
    width: Number(mapMatch[1]),
    height: Number(mapMatch[2]),
    tileWidth: Number(mapMatch[3]),
    tileHeight: Number(mapMatch[4]),
    layers,
    tilesets,
    objectGroups,
    featureZones,
    spawnZones,
  };
}

export function getTogetherMapData() {
  if (!getTogetherMapData._cache) {
    getTogetherMapData._cache = parseTmx(togetherFinalTmx);
  }
  return getTogetherMapData._cache;
}
