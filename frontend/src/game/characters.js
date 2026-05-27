import boySpriteSheetUrl from '../../assets/characters/character_boy.png';
import girlSpriteSheetUrl from '../../assets/characters/character_girl.png';
import boy2SpriteSheetUrl from '../../assets/characters/character_boy2.png';
import girl2SpriteSheetUrl from '../../assets/characters/character_girl2.png';
import boy3SpriteSheetUrl from '../../assets/characters/character_boy3.png';
import boy4SpriteSheetUrl from '../../assets/characters/character_boy4.png';
import girl3SpriteSheetUrl from '../../assets/characters/character_girl3.png';
import girl4SpriteSheetUrl from '../../assets/characters/character_girl4.png';

const FRAME_SIZE = 64;
const FRAME_COLUMNS = 13;
const SPRITE_SCALE = 0.75;

const SHEET_KEYS = {
  male: 'character-sheet-boy',
  female: 'character-sheet-girl',
  boy2: 'character-sheet-boy2',
  girl2: 'character-sheet-girl2',
  boy3: 'character-sheet-boy3',
  boy4: 'character-sheet-boy4',
  girl3: 'character-sheet-girl3',
  girl4: 'character-sheet-girl4',
};

const WALK_ROWS = {
  up: 0,
  left: 1,
  down: 2,
  right: 3,
};

// Maps a value that is either a character ID (e.g. 'boy_2') or a legacy
// gender string ('male' / 'female') to the correct Phaser texture key.
// Keeping this in one place means callers don't need to branch.
function getSheetKey(genderOrCharacterId = 'male') {
  switch (genderOrCharacterId) {
    case 'boy_1':   return SHEET_KEYS.male;
    case 'boy_2':   return SHEET_KEYS.boy2;
    case 'boy_3':   return SHEET_KEYS.boy3;
    case 'boy_4':   return SHEET_KEYS.boy4;
    case 'girl_1':  return SHEET_KEYS.female;
    case 'girl_2':  return SHEET_KEYS.girl2;
    case 'girl_3':  return SHEET_KEYS.girl3;
    case 'girl_4':  return SHEET_KEYS.girl4;
    case 'female':  return SHEET_KEYS.female;
    default:        return SHEET_KEYS.male;
  }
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
    { key: SHEET_KEYS.boy3,   url: boy3SpriteSheetUrl },
    { key: SHEET_KEYS.boy4,   url: boy4SpriteSheetUrl },
    { key: SHEET_KEYS.girl3,  url: girl3SpriteSheetUrl },
    { key: SHEET_KEYS.girl4,  url: girl4SpriteSheetUrl },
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

// Returns the Phaser texture key for a lobby avatar.
// Accepts both new character IDs ('boy_1', 'boy_2', 'girl_1', 'girl_2') and
// legacy avatarIds ('boy2', 'girl2') so old sessions keep working.
export function getLobbyCharacterSheetKey(avatarId) {
  return getSheetKey(avatarId);
}

// Convenience alias: map a character ID directly to its sheet key.
export function getCharacterSheetKeyById(characterId) {
  return getSheetKey(characterId);
}

export function drawPixelCharacter(
  scene,
  x,
  y,
  paletteKey = 'default',
  direction = 'down',
  genderOrCharacterId = 'male',
  walkFrame = 0,
  emote = null,
  isWalking = false
) {
  const sheetKey = getSheetKey(genderOrCharacterId);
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
