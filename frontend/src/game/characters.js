import boySpriteSheetUrl from '../../assets/characters/character_boy.png';
import girlSpriteSheetUrl from '../../assets/characters/character_girl.png';

const FRAME_SIZE = 64;
const FRAME_COLUMNS = 13;
const SPRITE_SCALE = 0.75;

const SHEET_KEYS = {
  male: 'character-sheet-boy',
  female: 'character-sheet-girl',
};

const WALK_ROWS = {
  up: 0,
  left: 1,
  down: 2,
  right: 3,
};

function getSheetKey(gender = 'male') {
  return gender === 'female' ? SHEET_KEYS.female : SHEET_KEYS.male;
}

function getFrameIndex(row, column = 0) {
  return row * FRAME_COLUMNS + column;
}

function getStandingFrame(direction = 'down') {
  return getFrameIndex(WALK_ROWS[direction] ?? WALK_ROWS.down, 0);
}

function getWalkingFrame(direction = 'down', walkFrame = 0) {
  const row = WALK_ROWS[direction] ?? WALK_ROWS.down;
  return getFrameIndex(row, walkFrame === 0 ? 1 : 2);
}

function getSittingFrame(direction = 'down') {
  return getStandingFrame(direction);
}

function buildSleepingFallback(scene, x, y) {
  const g = scene.add.graphics();
  g.x = x - 24;
  g.y = y - 16;
  g.fillStyle(0x1e3a5f, 1);
  g.fillRoundedRect(10, 8, 40, 16, 6);
  g.fillStyle(0xf5c5a3, 1);
  g.fillCircle(10, 16, 7);
  g.fillStyle(0x1c1917, 1);
  g.fillRect(2, 12, 12, 4);
  return g;
}

export function preloadCharacterSprites(scene) {
  if (!scene.textures.exists(SHEET_KEYS.male)) {
    scene.load.spritesheet(SHEET_KEYS.male, boySpriteSheetUrl, {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
  if (!scene.textures.exists(SHEET_KEYS.female)) {
    scene.load.spritesheet(SHEET_KEYS.female, girlSpriteSheetUrl, {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
}

export function drawPixelCharacter(
  scene,
  x,
  y,
  paletteKey = 'default',
  direction = 'down',
  gender = 'male',
  walkFrame = 0,
  emote = null,
  isWalking = false
) {
  if (emote === 'sleeping') {
    return buildSleepingFallback(scene, x, y);
  }

  const sheetKey = getSheetKey(gender);
  console.log('[characters] drawPixelCharacter', { gender, sheetKey, textureExists: scene.textures.exists(sheetKey) });
  const sprite = scene.add.sprite(x, y, sheetKey, getStandingFrame(direction));
  sprite.setOrigin(0.5, 1);
  sprite.setScale(SPRITE_SCALE);

  if (emote === 'sitting') {
    sprite.setFrame(getSittingFrame(direction));
  } else if (isWalking) {
    sprite.setFrame(getWalkingFrame(direction, walkFrame));
  } else {
    sprite.setFrame(getStandingFrame(direction));
  }

  return sprite;
}

export const AVATAR_WIDTH = FRAME_SIZE * SPRITE_SCALE;
export const AVATAR_PIXEL_SIZE = FRAME_SIZE * SPRITE_SCALE;
export const AVATAR_SLEEP_WIDTH = 56;
export const AVATAR_SLEEP_HEIGHT = 24;
export const CHARACTER_PALETTES = ['default'];
export const GENDERS = ['male', 'female'];
