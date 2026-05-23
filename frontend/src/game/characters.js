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

// Module-level set of keys currently being loaded across all scene instances.
// Persists across scene restarts, preventing "Texture key already in use" when
// the READY event fires while a preload is still in flight.
const _spritesInFlightByTextureManager = new WeakMap();

function getSpritesInFlight(scene) {
  let set = _spritesInFlightByTextureManager.get(scene.textures);
  if (!set) {
    set = new Set();
    _spritesInFlightByTextureManager.set(scene.textures, set);
  }
  return set;
}

function isLoaderBusy(scene) {
  return typeof scene.load?.isLoading === 'function'
    ? scene.load.isLoading()
    : true;
}

export function preloadCharacterSprites(scene) {
  const inFlight = getSpritesInFlight(scene);
  // Called from preload() which always runs after a loader reset on restart —
  // clear stale in-flight keys so cancelled loads don't block new ones.

  const sheets = [
    { key: SHEET_KEYS.male,   url: boySpriteSheetUrl },
    { key: SHEET_KEYS.female, url: girlSpriteSheetUrl },
    { key: SHEET_KEYS.boy2,   url: boy2SpriteSheetUrl },
    { key: SHEET_KEYS.girl2,  url: girl2SpriteSheetUrl },
  ];
  sheets.forEach(({ key, url }) => {
    if (scene.textures.exists(key)) return;
    if (inFlight.has(key)) {
      if (isLoaderBusy(scene)) return;
      inFlight.delete(key);
    }
    inFlight.add(key);
    const cleanup = () => inFlight.delete(key);
    scene.load.once(`filecomplete-spritesheet-${key}`, cleanup);
    scene.load.once('complete', cleanup);
    scene.load.spritesheet(key, url, { frameWidth: FRAME_SIZE, frameHeight: FRAME_SIZE });
  });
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
