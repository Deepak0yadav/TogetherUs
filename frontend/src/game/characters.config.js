// Single source of truth for all playable characters.
// To add a new character in the future:
//   1. Drop the spritesheet in frontend/assets/characters/
//   2. Add one new object to the CHARACTERS array below
//   3. Register the new sheetKey + URL in characters.js → SHEET_KEYS / sheets array
// Nothing else needs to change — the selection UI, Phaser loader, animation system,
// settings panel, and DB all pick it up automatically.

export const CHARACTERS = [
  {
    id: 'boy_1',
    gender: 'male',
    name: 'Alex',
    sheetKey: 'character-sheet-boy',
  },
  {
    id: 'boy_2',
    gender: 'male',
    name: 'Raj',
    sheetKey: 'character-sheet-boy2',
  },
  {
    id: 'boy_3',
    gender: 'male',
    name: 'Arjun',
    sheetKey: 'character-sheet-boy3',
  },
  {
    id: 'boy_4',
    gender: 'male',
    name: 'Kabir',
    sheetKey: 'character-sheet-boy4',
  },
  {
    id: 'girl_1',
    gender: 'female',
    name: 'Priya',
    sheetKey: 'character-sheet-girl',
  },
  {
    id: 'girl_2',
    gender: 'female',
    name: 'Aisha',
    sheetKey: 'character-sheet-girl2',
  },
  {
    id: 'girl_3',
    gender: 'female',
    name: 'Anaya',
    sheetKey: 'character-sheet-girl3',
  },
  {
    id: 'girl_4',
    gender: 'female',
    name: 'Meera',
    sheetKey: 'character-sheet-girl4',
  },
];

/** Returns all characters for a given gender string ('male' | 'female' | …). */
export const getCharactersByGender = (gender) =>
  CHARACTERS.filter((c) => c.gender === gender);

/** Returns a character by its ID, or null if not found. */
export const getCharacterById = (id) =>
  CHARACTERS.find((c) => c.id === id) || null;

/**
 * Derives the best default character ID for a gender string.
 * Used to auto-assign existing users who have gender but no selectedCharacterId.
 */
export const getDefaultCharacterIdForGender = (gender) => {
  const g = typeof gender === 'string' ? gender.toLowerCase() : '';
  const chars = getCharactersByGender(g === 'female' ? 'female' : 'male');
  return chars.length > 0 ? chars[0].id : 'boy_1';
};

/**
 * Returns all genders present in the character list (in insertion order, deduped).
 * Drives the section headers on the selection screen.
 */
export const getDistinctGenders = () =>
  [...new Set(CHARACTERS.map((c) => c.gender))];
