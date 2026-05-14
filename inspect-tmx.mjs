import { readFileSync } from 'fs';
const xml = readFileSync('frontend/assets/maps/LobbyMap.tmx', 'utf8');
const re = /<tileset firstgid="(\d+)" source="([^"]+)"\/>/g;
const tilesets = [];
let m;
while ((m = re.exec(xml)) !== null) {
  const src = m[2].replace(/^.*[/]/, '').replace(/^.*[\\]/, '');
  tilesets.push({ firstgid: Number(m[1]), source: src });
}
for (let i = 0; i < tilesets.length; i++) {
  tilesets[i].lastgid = (tilesets[i+1] ? tilesets[i+1].firstgid : 999999) - 1;
}

const MAPPED = new Set(['terrain_atlas.tsx','garden.tsx','floors.tsx','blonde-wood.tsx',
  'Speaker.tsx','Guitar.tsx','guitar1.tsx','open_tileset.old.tsx','Lamp.tsx','base_out_atlas.tsx',
  'movie_room_decor1.tsx','Notice Board.tsx','StudyTable2.tsx','house_inside.tsx','Whiteboard.tsx',
  'Canva1.tsx','Canva2.tsx','Canva3.tsx','Table1.tsx','Table2.tsx','LeaderBoard.tsx',
  'First.tsx','Third.tsx','Second.tsx','Fountain.tsx']);
const unmapped = tilesets.filter(t => !MAPPED.has(t.source));
console.log('Unmapped tilesets:', unmapped.map(t => `${t.source} (${t.firstgid}-${t.lastgid})`).join(', '));

const checkLayers = ['Object','OBJECT TOP','trunk','tree','Ground','Floor','wall'];
const allLayers = [...xml.matchAll(/<layer[^>]*name="([^"]+)"[^>]*>[\s\S]*?<data encoding="csv">([\s\S]*?)<\/data>/g)];
for (const lm of allLayers) {
  const name = lm[1];
  if (!checkLayers.includes(name)) continue;
  const gids = lm[2].split(/[\s,]+/).map(Number).filter(n => n > 0);
  const byTs = new Map();
  for (const g of gids) {
    const ts = tilesets.find(t => g >= t.firstgid && g <= t.lastgid);
    const key = ts ? ts.source : 'UNKNOWN';
    byTs.set(key, (byTs.get(key) || 0) + 1);
  }
  const unmappedCount = [...byTs.entries()]
    .filter(([k]) => unmapped.some(u => u.source === k))
    .reduce((s, [, v]) => s + v, 0);
  console.log(`\nLayer "${name}": ${gids.length} tiles, ${unmappedCount} from unmapped tilesets`);
  if (name === 'Object') {
    [...byTs.entries()].forEach(([k, v]) => console.log(`  ${k}: ${v} tiles`));
  }
}
