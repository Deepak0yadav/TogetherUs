import boySpriteSheetUrl from '../../assets/characters/character_boy.png';
import girlSpriteSheetUrl from '../../assets/characters/character_girl.png';
import boy2SpriteSheetUrl from '../../assets/characters/character_boy2.png';
import girl2SpriteSheetUrl from '../../assets/characters/character_girl2.png';

const FRAME_SIZE = 64;
const FRAME_COLUMNS = 13;
const SPRITE_SCALE = 0.75;

const SHEET_KEYS = {
  male: 'character-sheet-boy',
  female: 'character-sheet-girl',
  boy2: 'character-sheet-boy2',
  girl2: 'character-sheet-girl2',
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
  const queued = Array.isArray(scene.load._fileList) ? scene.load._fileList.map(f => f.key) : [];
  if (!scene.textures.exists(SHEET_KEYS.male) && !queued.includes(SHEET_KEYS.male)) {
    scene.load.spritesheet(SHEET_KEYS.male, boySpriteSheetUrl, {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
  if (!scene.textures.exists(SHEET_KEYS.female) && !queued.includes(SHEET_KEYS.female)) {
    scene.load.spritesheet(SHEET_KEYS.female, girlSpriteSheetUrl, {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
  if (!scene.textures.exists(SHEET_KEYS.boy2) && !queued.includes(SHEET_KEYS.boy2)) {
    scene.load.spritesheet(SHEET_KEYS.boy2, boy2SpriteSheetUrl, {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
  if (!scene.textures.exists(SHEET_KEYS.girl2) && !queued.includes(SHEET_KEYS.girl2)) {
    scene.load.spritesheet(SHEET_KEYS.girl2, girl2SpriteSheetUrl, {
      frameWidth: FRAME_SIZE,
      frameHeight: FRAME_SIZE,
    });
  }
}

// Returns the sheet key for lobby avatars (character_boy2 / character_girl2).
// avatarId is 'boy2' or 'girl2', as set in LobbyPage based on profile gender.
export function getLobbyCharacterSheetKey(avatarId) {
  return avatarId === 'girl2' ? SHEET_KEYS.girl2 : SHEET_KEYS.boy2;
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
