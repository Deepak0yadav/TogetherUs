/**
 * Generates a 60×60 apartment .tmx for Tiled Map Editor.
 * Run: node scripts/generate-apartment-tmx.js > apartment.tmx
 */

const W = 60, H = 60;
const GID = {
  empty: 0,
  grass: 1,
  wood: 2,
  carpet: 3,
  tile: 4,
  wall: 5,
  door: 6,
  // objects 10+
  sofa: 10, coffeeTable: 11, tv: 12, tvStand: 13, plant: 14, rug: 15, clock: 16, bookshelf: 17,
  bed: 18, desk: 19, chair: 20, wardrobe: 21, lamp: 22, poster: 23, fridge: 24, sink: 25,
  stove: 26, counter: 27, cabinet: 28, table: 29, toilet: 30, shower: 31, mirror: 32, towel: 33,
  vanity: 34, balconyChair: 35, balconyTable: 36,
  // above_objects (tall)
  wardrobeTall: 40, bookshelfTall: 41, cabinetTall: 42,
};
const FIRST_GID = 1;
const TILECOUNT = 64;

let layerId = 1;
function makeLayer(name, data) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    rows.push(data[y].slice(0, W).join(','));
  }
  const id = layerId++;
  return `  <layer id="${id}" name="${name}" width="${W}" height="${H}">
    <data encoding="csv">
${rows.join('\n')}
    </data>
  </layer>`;
}

function fillRect(g, x1, y1, w, h, value) {
  for (let y = y1; y < y1 + h && y < H; y++) {
    if (!g[y]) g[y] = Array(W).fill(0);
    for (let x = x1; x < x1 + w && x < W; x++) g[y][x] = value;
  }
}

function rect(g, x1, y1, w, h, value) {
  for (let y = y1; y < y1 + h && y < H; y++) {
    if (!g[y]) g[y] = Array(W).fill(0);
    for (let x = x1; x < x1 + w && x < W; x++) {
      if (y === y1 || y === y1 + h - 1 || x === x1 || x === x1 + w - 1) g[y][x] = value;
    }
  }
}

function initGrid() {
  const g = [];
  for (let y = 0; y < H; y++) g[y] = Array(W).fill(0);
  return g;
}

// Room bounds (interior, inclusive): [x1, y1, x2, y2]
const ROOMS = {
  hallway: { x1: 28, y1: 5, x2: 31, y2: 54 },
  kitchen: { x1: 5, y1: 5, x2: 17, y2: 18 },
  living: { x1: 33, y1: 5, x2: 50, y2: 22 },
  balcony: { x1: 52, y1: 5, x2: 58, y2: 12 },
  bathroom: { x1: 5, y1: 20, x2: 12, y2: 27 },
  bfBedroom: { x1: 33, y1: 33, x2: 47, y2: 52 },
  gfBedroom: { x1: 5, y1: 33, x2: 27, y2: 52 },
};
// Doors [x, y] - one per room to hallway
const DOORS = [[18, 11], [32, 13], [51, 8], [13, 23], [32, 40], [28, 40]];

function isDoor(x, y) {
  return DOORS.some(([dx, dy]) => dx === x && dy === y);
}

function inHallway(x, y) {
  const h = ROOMS.hallway;
  const inVert = x >= h.x1 && x <= h.x2 && y >= h.y1 && y <= h.y2;
  const inHoriz = y >= h.y1 && y <= h.y2 + 3 && x >= 5 && x <= 54 && y >= 28 && y <= 31;
  return inVert || inHoriz;
}

function buildWallsAndDoors() {
  const walls = initGrid();
  // Kitchen
  for (let y = 5; y <= 19; y++) { walls[y][4] = isDoor(4, y) ? 0 : GID.wall; walls[y][18] = isDoor(18, y) ? 0 : GID.wall; }
  for (let x = 5; x <= 18; x++) { walls[5][x] = GID.wall; walls[19][x] = GID.wall; }
  // Living
  for (let y = 5; y <= 23; y++) { walls[y][32] = isDoor(32, y) ? 0 : GID.wall; walls[y][51] = isDoor(51, y) ? 0 : GID.wall; }
  for (let x = 33; x <= 51; x++) { walls[5][x] = GID.wall; walls[23][x] = GID.wall; }
  // Balcony
  for (let y = 5; y <= 13; y++) walls[y][51] = isDoor(51, y) ? 0 : GID.wall;
  for (let x = 52; x <= 59; x++) { walls[5][x] = GID.wall; walls[13][x] = GID.wall; }
  walls[13][52] = walls[13][53] = walls[13][54] = walls[13][55] = GID.wall;
  // Bathroom
  for (let y = 20; y <= 28; y++) { walls[y][4] = GID.wall; walls[y][13] = isDoor(13, y) ? 0 : GID.wall; }
  for (let x = 5; x <= 13; x++) { walls[20][x] = GID.wall; walls[28][x] = GID.wall; }
  // BF Bedroom
  for (let y = 33; y <= 53; y++) { walls[y][32] = isDoor(32, y) ? 0 : GID.wall; walls[y][48] = GID.wall; }
  for (let x = 33; x <= 48; x++) { walls[33][x] = GID.wall; walls[53][x] = GID.wall; }
  // GF Bedroom
  for (let y = 33; y <= 53; y++) { walls[y][4] = GID.wall; walls[y][28] = isDoor(28, y) ? 0 : GID.wall; }
  for (let x = 5; x <= 28; x++) { walls[33][x] = GID.wall; walls[53][x] = GID.wall; }
  // Outer boundary
  for (let x = 0; x < W; x++) { walls[0][x] = GID.wall; walls[H - 1][x] = GID.wall; }
  for (let y = 0; y < H; y++) { walls[y][0] = GID.wall; walls[y][W - 1] = GID.wall; }
  return walls;
}

function main() {
  const ground = initGrid();
  const floor = initGrid();
  const walls = buildWallsAndDoors();
  const objects = initGrid();
  const above = initGrid();
  const collision = initGrid();

  // Ground: grass on balcony, else 0
  fillRect(ground, 52, 5, 8, 9, GID.grass);

  // Floor: wood in rooms, tile in kitchen/bathroom
  fillRect(floor, 6, 6, 12, 13, GID.wood);
  fillRect(floor, 28, 6, 4, 49, GID.wood);
  fillRect(floor, 6, 28, 23, 4, GID.wood);
  fillRect(floor, 34, 6, 17, 17, GID.wood);
  fillRect(floor, 53, 6, 6, 7, GID.tile);
  fillRect(floor, 6, 21, 7, 7, GID.tile);
  fillRect(floor, 34, 34, 14, 19, GID.carpet);
  fillRect(floor, 6, 34, 22, 19, GID.carpet);

  // Collision: copy walls
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (walls[y][x]) collision[y][x] = 1;

  // Objects layer - furniture (multi-tile where needed)
  // Kitchen
  fillRect(objects, 6, 6, 2, 2, GID.fridge);
  fillRect(objects, 9, 6, 2, 1, GID.sink);
  fillRect(objects, 12, 6, 2, 1, GID.stove);
  fillRect(objects, 6, 9, 8, 1, GID.counter);
  fillRect(objects, 6, 11, 4, 2, GID.table);
  objects[13][8] = objects[13][9] = GID.chair;
  fillRect(collision, 6, 6, 2, 2, 1); fillRect(collision, 9, 6, 2, 1, 1); fillRect(collision, 12, 6, 2, 1, 1);
  fillRect(collision, 6, 9, 8, 1, 1); fillRect(collision, 6, 11, 4, 2, 1); collision[13][8] = collision[13][9] = 1;

  // Living room
  fillRect(objects, 34, 8, 4, 2, GID.sofa);
  fillRect(objects, 38, 10, 2, 2, GID.coffeeTable);
  fillRect(objects, 42, 7, 2, 2, GID.tvStand);
  objects[7][43] = GID.tv;
  objects[35][14] = objects[45][14] = GID.plant;
  fillRect(objects, 36, 16, 4, 2, GID.rug);
  objects[48][9] = GID.clock;
  fillRect(objects, 34, 19, 2, 2, GID.bookshelf);
  fillRect(collision, 34, 8, 4, 2, 1); fillRect(collision, 38, 10, 2, 2, 1); fillRect(collision, 42, 7, 2, 2, 1);
  collision[7][43] = 1; fillRect(collision, 34, 19, 2, 2, 1);

  // Balcony
  fillRect(objects, 53, 7, 2, 1, GID.balconyTable);
  objects[54][9] = objects[56][9] = GID.balconyChair;
  objects[53][11] = objects[56][11] = GID.plant;
  fillRect(collision, 53, 7, 2, 1, 1); collision[54][9] = collision[56][9] = 1;

  // Bathroom
  fillRect(objects, 6, 21, 2, 2, GID.shower);
  objects[9][21] = GID.toilet;
  objects[11][21] = GID.sink;
  objects[11][23] = GID.mirror;
  objects[6][25] = GID.towel;
  fillRect(collision, 6, 21, 2, 2, 1); collision[9][21] = 1; collision[11][21] = 1; collision[6][25] = 1;

  // Boyfriend bedroom
  fillRect(objects, 34, 35, 3, 2, GID.bed);
  fillRect(objects, 39, 35, 2, 1, GID.desk);
  objects[40][36] = GID.chair;
  fillRect(objects, 34, 39, 2, 2, GID.wardrobe);
  fillRect(objects, 37, 39, 1, 2, GID.bookshelf);
  objects[44][35] = GID.poster;
  fillRect(objects, 35, 50, 2, 1, GID.rug);
  objects[39][37] = GID.lamp;
  fillRect(collision, 34, 35, 3, 2, 1); fillRect(collision, 39, 35, 2, 1, 1); collision[40][36] = 1;
  fillRect(collision, 34, 39, 2, 2, 1); fillRect(collision, 37, 39, 1, 2, 1); collision[39][37] = 1;
  fillRect(above, 34, 39, 2, 2, GID.wardrobeTall);

  // Girlfriend bedroom
  fillRect(objects, 8, 35, 3, 2, GID.bed);
  fillRect(objects, 13, 35, 2, 1, GID.desk);
  objects[14][36] = GID.chair;
  fillRect(objects, 8, 39, 2, 2, GID.wardrobe);
  objects[18][36] = objects[22][36] = GID.plant;
  objects[24][35] = GID.vanity;
  fillRect(objects, 10, 50, 3, 1, GID.rug);
  objects[20][38] = GID.poster;
  fillRect(collision, 8, 35, 3, 2, 1); fillRect(collision, 13, 35, 2, 1, 1); collision[14][36] = 1;
  fillRect(collision, 8, 39, 2, 2, 1); collision[24][35] = 1;
  fillRect(above, 8, 39, 2, 2, GID.wardrobeTall);

  // Hallway plants
  objects[15][29] = objects[45][30] = GID.plant;

  const layers = [
    makeLayer('ground', ground),
    makeLayer('floor', floor),
    makeLayer('walls', walls),
    makeLayer('objects', objects),
    makeLayer('above_objects', above),
    makeLayer('collision', collision),
  ];

  const tmx = `<?xml version="1.0" encoding="UTF-8"?>
<map version="1.10" tiledversion="1.10.2" orientation="orthogonal" renderorder="right-down" width="${W}" height="${H}" tilewidth="32" tileheight="32" infinite="0" nextlayerid="7" nextobjectid="1">
 <tileset firstgid="${FIRST_GID}" name="apartment" tilewidth="32" tileheight="32" tilecount="${TILECOUNT}" columns="8">
  <image source="tileset.png" width="256" height="256"/>
 </tileset>
${layers.join('\n')}
</map>
`;
  console.log(tmx);
}

main();
