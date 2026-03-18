const fs = require('fs');

const xml = fs.readFileSync('frontend/assets/maps/together-final.tmx', 'utf8');
const layerRe = /<layer[^>]*name="([^"]+)"[^>]*width="(\d+)"[^>]*height="(\d+)"[^>]*>[\s\S]*?<data encoding="csv">([\s\S]*?)<\/data>[\s\S]*?<\/layer>/g;

let match;
while ((match = layerRe.exec(xml))) {
  const name = match[1];
  const width = Number(match[2]);
  const values = match[4].trim().split(/[\s,]+/).filter(Boolean).map(Number);

  const sofa = [];
  const noticeBoard = [];

  for (let i = 0; i < values.length; i++) {
    const gid = values[i];
    const x = i % width;
    const y = Math.floor(i / width);

    if (gid >= 12261 && gid <= 12270) sofa.push([x, y, gid]);
    if (gid >= 18436 && gid <= 18437) noticeBoard.push([x, y, gid]);
  }

  if (sofa.length || noticeBoard.length) {
    console.log(`LAYER ${name} sofa=${sofa.length} notice=${noticeBoard.length}`);
    console.log('SOFA', JSON.stringify(sofa));
    console.log('NOTICE', JSON.stringify(noticeBoard));
  }
}
