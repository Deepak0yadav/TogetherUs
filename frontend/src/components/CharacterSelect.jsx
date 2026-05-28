import { useState, useEffect, useCallback } from 'react';
import { CHARACTERS, getCharactersByGender } from '../game/characters.config';
import boySpriteSheet from '../../assets/characters/character_boy.png';
import boy2SpriteSheet from '../../assets/characters/character_boy2.png';
import girlSpriteSheet from '../../assets/characters/character_girl.png';
import girl2SpriteSheet from '../../assets/characters/character_girl2.png';
import boy3SpriteSheet from '../../assets/characters/character_boy3.png';
import boy4SpriteSheet from '../../assets/characters/character_boy4.png';
import girl3SpriteSheet from '../../assets/characters/character_girl3.png';
import girl4SpriteSheet from '../../assets/characters/character_girl4.png';

const SPRITE_SRCS = {
  'character-sheet-boy':   boySpriteSheet,
  'character-sheet-boy2':  boy2SpriteSheet,
  'character-sheet-boy3':  boy3SpriteSheet,
  'character-sheet-boy4':  boy4SpriteSheet,
  'character-sheet-girl':  girlSpriteSheet,
  'character-sheet-girl2': girl2SpriteSheet,
  'character-sheet-girl3': girl3SpriteSheet,
  'character-sheet-girl4': girl4SpriteSheet,
};

const FRAME_SIZE = 64;
const SCALE = 3;
const SHEET_COLS = 13;
const WALK_DOWN_ROW = 2;
// Walk-down animation: standing (col 0), step 1 (col 1), step 2 (col 2)
const WALK_COLS = [0, 1, 2];
const FRAME_MS = 220;

function buildSpriteStyle(sheetKey, col, scale = 3) {
  const src = SPRITE_SRCS[sheetKey];
  const w = FRAME_SIZE * scale;
  const h = FRAME_SIZE * scale;
  return {
    width: w,
    height: h,
    backgroundImage: `url(${src})`,
    backgroundSize: `${SHEET_COLS * FRAME_SIZE * scale}px auto`,
    backgroundPosition: `${-(col * FRAME_SIZE * scale)}px ${-(WALK_DOWN_ROW * FRAME_SIZE * scale)}px`,
    backgroundRepeat: 'no-repeat',
    imageRendering: 'pixelated',
    flexShrink: 0,
  };
}

// Selects the filtered character list based on the gender prop.
// Falls back to all characters if the filter produces an empty list.
function useFilteredChars(gender) {
  if (gender === 'male' || gender === 'female') {
    const filtered = getCharactersByGender(gender);
    if (filtered.length > 0) return filtered;
  }
  return CHARACTERS;
}

function findInitialIndex(chars, initialCharacterId) {
  if (!initialCharacterId) return 0;
  const i = chars.findIndex((c) => c.id === initialCharacterId);
  return i >= 0 ? i : 0;
}

// ── Inner content — shared between full-page and modal renderings ──────────
function CharacterSelectInner({
  chars,
  index,
  walkFrame,
  name,
  transitioning,
  onPrev,
  onNext,
  onDotClick,
  onNameChange,
  onConfirm,
  isModal,
  onClose,
}) {
  const char = chars[index];
  const canConfirm = name.trim().length > 0;

  // Responsive scale detection for the character sprite
  const [scale, setScale] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640) ? 2 : 3);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      setScale(window.innerWidth < 640 ? 2 : 3);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const spriteStyle = buildSpriteStyle(char.sheetKey, WALK_COLS[walkFrame], scale);

  return (
    <div className="relative flex flex-col items-center w-full select-none font-pixel px-4 no-scrollbar">
      <style>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}</style>

      {/* Close button (modal only) */}
      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-0 right-0 w-8 h-8 sm:w-9 sm:h-9 border-4 border-ink bg-cloud text-ink flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm z-20 font-pixel text-xs cursor-pointer"
        >
          ✕
        </button>
      )}

      {/* Title */}
      <div className="mt-2 sm:mt-4 mb-3 sm:mb-6 border-4 border-ink bg-sunny px-4 py-1.5 sm:px-5 sm:py-2 shadow-neo">
        <h1 className="font-pixel text-xs sm:text-sm md:text-base lg:text-lg text-ink tracking-widest uppercase leading-none">
          Choose Your Character
        </h1>
      </div>

      {/* ── Platform stage ── */}
      <div className="flex items-center gap-3 sm:gap-6 md:gap-10 mb-3 sm:mb-5">
        {/* Left arrow */}
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous character"
          disabled={chars.length <= 1}
          className="w-10 h-10 sm:w-14 sm:h-14 border-4 border-ink bg-cloud shadow-neo font-pixel text-lg sm:text-2xl text-ink
                     flex items-center justify-center leading-none cursor-pointer
                     hover:bg-sunny hover:-translate-y-1 hover:shadow-neo-lg
                     active:translate-y-0.5 active:shadow-neo-sm transition-none
                     disabled:opacity-30 disabled:pointer-events-none
                     hover:[box-shadow:0_0_0_3px_#FFD700,4px_4px_0_0_#000]"
          style={{ fontFamily: 'monospace' }}
        >
          ◀
        </button>

        {/* Character container */}
        <div className="flex flex-col items-center justify-center min-h-[128px] sm:min-h-[192px]">
          {/* Sprite */}
          <div
            style={{
              ...spriteStyle,
              opacity: transitioning ? 0 : 1,
              transition: 'opacity 80ms linear',
            }}
          />
        </div>

        {/* Right arrow */}
        <button
          type="button"
          onClick={onNext}
          aria-label="Next character"
          disabled={chars.length <= 1}
          className="w-10 h-10 sm:w-14 sm:h-14 border-4 border-ink bg-cloud shadow-neo font-pixel text-lg sm:text-2xl text-ink
                     flex items-center justify-center leading-none cursor-pointer
                     hover:bg-sunny hover:-translate-y-1 hover:shadow-neo-lg
                     active:translate-y-0.5 active:shadow-neo-sm transition-none
                     disabled:opacity-30 disabled:pointer-events-none
                     hover:[box-shadow:0_0_0_3px_#FFD700,4px_4px_0_0_#000]"
          style={{ fontFamily: 'monospace' }}
        >
          ▶
        </button>
      </div>

      {/* Dot indicators */}
      {chars.length > 1 && (
        <div className="flex gap-1.5 mb-4 sm:mb-6">
          {chars.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onDotClick(i)}
              className={`w-2 h-2 sm:w-2.5 sm:h-2.5 border-2 border-ink transition-none cursor-pointer
                ${i === index ? 'bg-sunny' : 'bg-cloud hover:bg-sky/40'}`}
              aria-label={`Select character ${i + 1}`}
            />
          ))}
        </div>
      )}

      {/* Display name input */}
      <div className="w-full max-w-[180px] sm:max-w-[240px] mb-2 sm:mb-7">
        <label className="block font-pixel text-[7px] sm:text-[8px] text-ink/60 uppercase tracking-widest mb-1 sm:mb-2">
          Display Name
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Adventurer"
          maxLength={24}
          className="w-full border-4 border-ink bg-cloud px-3 py-1.5 sm:py-3 font-pixel text-xs sm:text-sm text-ink
                     focus:outline-none focus:border-sunny placeholder:text-ink/30 text-center
                     uppercase tracking-wider"
        />
      </div>

      {/* Confirm button */}
      <button
        type="button"
        onClick={onConfirm}
        disabled={!canConfirm}
        className="border-4 border-ink shadow-neo bg-sunny text-ink font-pixel text-[10px] sm:text-sm uppercase
                   tracking-widest px-4 py-1.5 sm:px-8 sm:py-3 mb-2 sm:mb-6 cursor-pointer
                   hover:-translate-y-1 hover:shadow-neo-lg
                   active:translate-y-0.5 active:shadow-none transition-none
                   disabled:opacity-40 disabled:pointer-events-none"
      >
        {isModal ? 'Save Character' : 'Start Your Journey'}
      </button>
    </div>
  );
}

// ── Public component ───────────────────────────────────────────────────────
/**
 * Props:
 *   onSelect({ selectedCharacterId, gender, palette, name }) — called on confirm
 *   onClose — if provided, shown as a close button (use for modal mode)
 *   gender — 'male' | 'female' | null  (filters which characters are shown)
 *   initialCharacterId — pre-select this character ID on open
 *   initialName — pre-fill the display name input
 *   isModal — when true, renders as a centred overlay panel instead of full screen
 */
export default function CharacterSelect({
  onSelect,
  onClose,
  gender,
  initialCharacterId,
  initialName = '',
  isModal = false,
}) {
  const chars = useFilteredChars(gender);
  const [index, setIndex] = useState(() => findInitialIndex(chars, initialCharacterId));
  const [name, setName] = useState(initialName);
  const [walkFrame, setWalkFrame] = useState(0);
  const [transitioning, setTransitioning] = useState(false);

  // Re-sync index if initialCharacterId or gender changes after mount
  useEffect(() => {
    setIndex(findInitialIndex(chars, initialCharacterId));
  }, [initialCharacterId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Walk animation — cycle frames while mounted
  useEffect(() => {
    const id = setInterval(() => setWalkFrame((f) => (f + 1) % WALK_COLS.length), FRAME_MS);
    return () => clearInterval(id);
  }, []);

  // Reset to standing frame on character switch
  useEffect(() => { setWalkFrame(0); }, [index]);

  const goTo = useCallback((nextIndex) => {
    setTransitioning(true);
    setTimeout(() => {
      setIndex(nextIndex);
      setTransitioning(false);
    }, 80);
  }, []);

  const goPrev = useCallback(() => {
    goTo((index - 1 + chars.length) % chars.length);
  }, [index, chars.length, goTo]);

  const goNext = useCallback(() => {
    goTo((index + 1) % chars.length);
  }, [index, chars.length, goTo]);

  function handleConfirm() {
    const trimmed = name.trim();
    if (!trimmed) return;
    const char = chars[index];
    onSelect({
      selectedCharacterId: char.id,
      gender: char.gender,
      palette: 'amber',
      name: trimmed,
    });
  }

  const innerProps = {
    chars,
    index,
    walkFrame,
    name,
    transitioning,
    onPrev: goPrev,
    onNext: goNext,
    onDotClick: goTo,
    onNameChange: setName,
    onConfirm: handleConfirm,
    isModal,
    onClose,
  };

  if (isModal) {
    return (
      <div className="fixed inset-0 z-[200] bg-ink/70 flex items-center justify-center p-4">
        <div
          className="relative border-4 border-ink shadow-neo-lg overflow-y-auto overflow-x-hidden max-h-[90vh] w-full max-w-sm no-scrollbar"
          style={{
            backgroundImage: 'url(/daytime-pedestal.jpeg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundColor: '#4CA8FF',
          }}
        >
          <CharacterSelectInner {...innerProps} />
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-[100dvh] overflow-y-auto overflow-x-hidden flex flex-col items-center justify-center no-scrollbar"
      style={{
        backgroundImage: 'url(/daytime-pedestal.jpeg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center center',
        backgroundRepeat: 'no-repeat',
        backgroundColor: '#4CA8FF',
      }}
    >
      <CharacterSelectInner {...innerProps} />
    </div>
  );
}
