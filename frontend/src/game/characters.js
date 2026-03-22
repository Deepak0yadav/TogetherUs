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

export function getCharacterSheetKey(gender = 'male') {
  return getSheetKey(gender);
}

export function getCharacterFrame(direction = 'down', emote = null, isWalking = false, walkFrame = 0) {
  if (emote === 'sitting') {
    return getSittingFrame(direction);
  }
  if (isWalking) {
    return getWalkingFrame(direction, walkFrame);
  }
  return getStandingFrame(direction);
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
  const sheetKey = getCharacterSheetKey(gender);
  const sprite = scene.add.sprite(x, y, sheetKey, getStandingFrame(direction));
  sprite.setOrigin(0.5, 1);
  sprite.setScale(SPRITE_SCALE);
  sprite.setFrame(getCharacterFrame(direction, emote, isWalking, walkFrame));

  return sprite;
}

export const AVATAR_WIDTH = FRAME_SIZE * SPRITE_SCALE;
export const AVATAR_PIXEL_SIZE = FRAME_SIZE * SPRITE_SCALE;
export const CHARACTER_PALETTES = ['default'];
export const GENDERS = ['male', 'female'];
