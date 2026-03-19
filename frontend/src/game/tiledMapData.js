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
};

export const TOGETHER_LAYOUT = {
  spawn: { x: 46, y: 29 },
  interiorBounds: { x1: 40, y1: 21, x2: 79, y2: 69 },
  zones: [
    { id: 'bedroom', x: 41, y: 23, width: 14, height: 10, label: 'BF Bedroom', color: 0xec4899 },
    { id: 'bedroom', x: 55, y: 23, width: 18, height: 10, label: 'GF Bedroom', color: 0xf472b6 },
    { id: 'kitchen', x: 40, y: 31, width: 13, height: 14, label: 'Kitchen', color: 0xf59e0b },
    { id: 'garden', x: 56, y: 40, width: 15, height: 16, label: 'Garden', color: 0x22c55e },
    { id: 'lounge', x: 41, y: 58, width: 16, height: 11, label: 'Movie Room', color: 0x8b5cf6 },
    { id: 'office', x: 58, y: 58, width: 16, height: 11, label: 'Study Room', color: 0x14b8a6 },
  ],
  interactions: [
    {
      id: 'bed-left',
      interactionType: 'sleep',
      hintText: 'Press X to Sleep',
      interactionZone: ['42,27', '43,27'],
      snapPosition: [42, 26],
    },
    {
      id: 'bed-right',
      interactionType: 'sleep',
      hintText: 'Press X to Sleep',
      interactionZone: ['69,27', '70,27'],
      snapPosition: [69, 26],
    },
    {
      id: 'movie-sofa-left',
      interactionType: 'sit',
      hintText: 'Press X to Sit',
      interactionZone: ['46,63'],
      snapPosition: [46, 62],
    },
    {
      id: 'movie-sofa-right',
      interactionType: 'sit',
      hintText: 'Press X to Sit',
      interactionZone: ['49,63'],
      snapPosition: [49, 62],
    },
    {
      id: 'office-chair-left',
      interactionType: 'sit',
      hintText: 'Press X to Sit',
      interactionZone: ['63,64'],
      snapPosition: [63, 63],
    },
    {
      id: 'office-chair-right',
      interactionType: 'sit',
      hintText: 'Press X to Sit',
      interactionZone: ['69,63'],
      snapPosition: [69, 62],
    },
    {
      id: 'garden-chair-left',
      interactionType: 'sit',
      hintText: 'Press X to Sit',
      interactionZone: ['59,49'],
      snapPosition: [59, 48],
    },
    {
      id: 'garden-chair-right',
      interactionType: 'sit',
      hintText: 'Press X to Sit',
      interactionZone: ['63,49'],
      snapPosition: [63, 48],
    },
  ],
};

function getBasename(filePath) {
  return filePath.split('/').pop().split('\\').pop();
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

  if (parsedRows.length !== height) {
    console.warn(`[TMX] Layer "${layerName}" row count mismatch: expected ${height}, got ${parsedRows.length}. Auto-normalizing.`);
  }

  const normalizedRows = parsedRows.slice(0, height);
  while (normalizedRows.length < height) {
    normalizedRows.push(Array(width).fill(0));
  }

  return normalizedRows.map((row, index) => {
    if (row.length !== width) {
      console.warn(`[TMX] Layer "${layerName}" column count mismatch at row ${index}: expected ${width}, got ${row.length}. Auto-normalizing.`);
    }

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

  return {
    width: Number(mapMatch[1]),
    height: Number(mapMatch[2]),
    tileWidth: Number(mapMatch[3]),
    tileHeight: Number(mapMatch[4]),
    layers,
    tilesets,
  };
}

const parsedMap = parseTmx(togetherFinalTmx);

export function getTogetherMapData() {
  return parsedMap;
}
