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

    // The two bedrooms and the shared hallway have different floor tile IDs.
    const boards = {
      6455: ["#dba590", "#e2af99", "#e6b19e"],
      727: ["#e9b8a1", "#edc1ab", "#e4b39f"],
      10637: ["#b77664", "#bd7e6c", "#c18470"],
    };
    floor.forEach((row, y) => row.forEach((tile, x) => {
      const palette = boards[tile];
      if (!palette || walls[y][x]) return;
      const left = x * size, top = y * size;
      for (let i = 0; i < 2; i++) {
        const line = y * 2 + i;
        const offset = line % 3;
        const py = top + i * 16;
        rect(left, py, size, 16, palette[(Math.floor((x + offset) / 3) + line) % 3]);
        rect(left, py, size, 1, "#8c484348");
        rect(left, py + 1, size, 1, "#fff3d82b");
        if ((x + offset) % 3 === 0) rect(left, py, 1, 16, "#874c4640");
        rect(left + (7 * x + line) % 14, py + 5 + x % 7, 15, 1, "#69322912");
      }
      if (walls[y - 1]?.[x]) rect(left, top, 32, 5, "#63253f26");
    }));

    const isBeam = (id) => id === 1214 || id === 188 || id === 2593;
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
    rug(23, 18, 220, 70, "#843c53");
    texture.refresh();
  }
  scene.add.image(0, 0, key).setOrigin(0).setDepth(51);
}
