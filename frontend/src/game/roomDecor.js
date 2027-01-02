// Static visual layer for together-final.tmx. Furniture, collision tiles,
// interaction areas and player depth remain owned by RoomScene.
export function addRoomDecor(scene) {
  const key = "together-room-finishes";
  const size = scene.tileSize;
  const floor = scene.layerData.get("floor")?.rows;
  const walls = scene.layerData.get("walls")?.rows;
  if (!floor || !walls || size !== 32) return;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, scene.mapWidth * size, scene.mapHeight * size);
    const ctx = texture.getContext();
    const rect = (x, y, width, height, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
    };

    // The hallway and the outdoor deck share a continuous run of cedar boards.
    const boards = {
      6455: ["#dba590", "#e2af99", "#e6b19e"],
      727: ["#e9b8a1", "#edc1ab", "#e4b39f"],
      10637: ["#be8069", "#c48970", "#c88e74", "#c1846e", "#cd9278"],
    };
    floor.forEach((row, y) => row.forEach((tile, x) => {
      const palette = boards[tile];
      if (!palette || walls[y][x]) return;
      const left = x * size, top = y * size;
      for (let i = 0; i < 2; i++) {
        const line = y * 2 + i;
        // Stagger joints in world coordinates so the door doesn't break the grain.
        const offset = [0, 2, 1, 3][line % 4];
        const board = Math.floor((x + offset) / 4);
        const py = top + i * 16;
        const grain = (line * 37 + x * 17) % 23;
        rect(left, py, size, 16, palette[(board * 7 + line * 11) % palette.length]);
        rect(left, py, size, 1, "#69393655");
        rect(left, py + 1, size, 1, "#ffe7b74a");
        rect(left + grain, py + 4 + grain % 7, 9, 1, "#6b383218");
        rect(left + grain % 9, py + 12 - grain % 6, 18, 1, "#ffeac81a");
        if ((x + offset) % 4 === 0) {
          rect(left, py, 1, 16, "#733a3745");
          rect(left + 1, py + 1, 1, 14, "#fff1c32a");
        }
      }
      if (walls[y - 1]?.[x]) {
        rect(left, top, size, 8, "#522d4016");
        rect(left, top, size, 4, "#522d4022");
      }
      if (walls[y][x - 1]) rect(left, top, 4, size, "#522d4026");
      if (walls[y][x + 1]) rect(left + size - 3, top, 3, size, "#522d401a");
    }));

    // Include the side walls, lower hallway and games/music divider variants.
    const beamTiles = new Set([188, 190, 1149, 1213, 1214, 2593, 2684]);
    const isBeam = (id) => beamTiles.has(id);
    walls.forEach((row, y) => row.forEach((id, x) => {
      const left = x * size, top = y * size;
      if (isBeam(id)) {
        rect(left, top, 32, 32, "#522d40");
        if (!isBeam(walls[y - 1]?.[x])) {
          rect(left, top, 32, 4, "#a46465");
          rect(left, top + 5, 32, 2, "#804656");
        }
        if (!isBeam(walls[y + 1]?.[x])) rect(left, top + 27, 32, 5, "#3b2232");
        if (!isBeam(row[x + 1])) rect(left + 28, top, 4, 32, "#432336");
        if (!isBeam(row[x - 1])) rect(left, top, 3, 32, "#824a56");
      }
      if ([9504, 5008, 12276, 1248].includes(id)) {
        rect(left, top, 32, 32, id === 9504 || id === 12276 ? "#bb6874" : "#ca7e82");
        for (let i = 0; i < 32; i += 8) rect(left + i, top, 2, 32, "#ffbda426");
        if (walls[y + 1]?.[x] !== id) {
          rect(left, top + 23, 32, 9, "#784655");
          rect(left, top + 23, 32, 2, "#eda789");
        }
      }
    }));

    // Scalloped strands of lights and handwoven rugs, under the sprite layer.
    function lights(start, end, row) {
      for (let x = start * size; x < end * size; x++) {
        const dx = x - start * size;
        const y = row * size - 15 + Math.round(17 * Math.abs(Math.sin(dx * Math.PI / 96)));
        rect(x, y, 1, 2, "#392031");
        if (dx % 24 !== 12) continue;
        rect(x - 1, y, 3, 7, "#43263c");
        const glow = ctx.createRadialGradient(x, y + 8, 1, x, y + 8, 22);
        glow.addColorStop(0, "#ffce80b0");
        glow.addColorStop(1, "#ffbb6900");
        rect(x - 22, y - 14, 44, 44, glow);
        rect(x - 2, y + 5, 5, 6, "#ffdf8d");
        rect(x - 1, y + 6, 3, 4, "#fff8d6");
      }
    }
    function rug(x, y, w, h, color) {
      const left = x * size, top = y * size;
      rect(left + 2, top + 4, w, h, "#6c373935");
      rect(left, top, w, h, color);
      for (let i = 4; i < w; i += 6) {
        rect(left + i, top - 4, 2, h + 8, "#ffecd1aa");
      }
      rect(left, top, w, h, color);
      for (const inset of [3, 8]) {
        ctx.strokeStyle = "#f9d9ba";
        ctx.lineWidth = 2;
        ctx.strokeRect(left + inset, top + inset, w - inset * 2, h - inset * 2);
      }
      for (let dx = 20; dx < w - 12; dx += 20) {
        for (let dy = 20; dy < h - 12; dy += 20) {
          rect(left + dx - 1, top + dy - 3, 2, 6, "#ffdcb688");
          rect(left + dx - 3, top + dy - 1, 6, 2, "#ffdcb688");
        }
      }
    }
    lights(14, 23, 8);
    lights(24, 33, 8);
    lights(14, 26, 31);
    lights(32, 43, 31);
    rug(16, 11.75, 160, 94, "#874056");
    rug(25.5, 11.75, 160, 94, "#a5485f");
    texture.refresh();
  }
  scene.add.image(0, 0, key).setOrigin(0).setDepth(51);
}
