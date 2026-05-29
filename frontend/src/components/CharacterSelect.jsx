import { useState, useEffect, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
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
  const spriteStyle = buildSpriteStyle(char.sheetKey, WALK_COLS[walkFrame]);

  return (
    <div className="relative flex flex-col items-center w-full select-none font-pixel px-4">
      {/* Close button (modal only) - positioned in top-right corner */}
      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute w-9 h-9 border-4 border-ink bg-cloud text-ink flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm font-pixel text-xs cursor-pointer"
          style={{
            position: 'absolute',
            top: '8px',
            right: '8px',
            zIndex: 10,
          }}
        >
          <X size={14} />
        </button>
      )}

      {/* Title */}
      <div className="mt-4 mb-8 px-5 py-2 text-center">
        <h1 
          className="font-pixel text-xl md:text-2xl text-white tracking-widest uppercase leading-none drop-shadow-md"
          style={{ textShadow: '3px 3px 0 #111, -1px -1px 0 #111, 1px -1px 0 #111, -1px 1px 0 #111, 1px 1px 0 #111' }}
        >
          Choose Your Character
        </h1>
      </div>

      {/* ── Platform stage with arrows ── */}
      <div className="flex items-center justify-between w-full mb-5" style={{ padding: '0 8px' }}>
        {/* Left arrow */}
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous character"
          disabled={chars.length <= 1}
          className="flex-shrink-0 font-pixel text-lg cursor-pointer transition-none disabled:opacity-30 disabled:pointer-events-none"
          style={{
            background: '#1a1a1a',
            border: '2px solid #FFD700',
            color: '#FFD700',
            fontSize: '18px',
            padding: '8px 12px',
            imageRendering: 'pixelated',
          }}
          onMouseEnter={(e) => {
            if (chars.length > 1) e.currentTarget.style.boxShadow = '0 0 8px #FFD700';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <ChevronLeft size={18} />
        </button>

        {/* Character container with platform - centered */}
        <div className="flex-1 flex justify-center">
          <div className="relative flex flex-col items-center justify-end" style={{ height: '280px' }}>
            {/* Platform island image */}
            <img
              src="/daytime-pedestal.jpeg"
              alt="Platform"
              className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[200px] h-[120px] object-cover"
              style={{
                clipPath: 'ellipse(50% 40% at 50% 50%)',
                imageRendering: 'auto',
              }}
            />
            
            {/* Character sprite positioned on platform */}
            <div
              className="absolute left-1/2 -translate-x-1/2"
              style={{
                bottom: '110px', // Position feet on top of platform
                ...spriteStyle,
                opacity: transitioning ? 0 : 1,
                transition: 'opacity 80ms linear',
              }}
            />
          </div>
        </div>

        {/* Right arrow */}
        <button
          type="button"
          onClick={onNext}
          aria-label="Next character"
          disabled={chars.length <= 1}
          className="flex-shrink-0 font-pixel text-lg cursor-pointer transition-none disabled:opacity-30 disabled:pointer-events-none"
          style={{
            background: '#1a1a1a',
            border: '2px solid #FFD700',
            color: '#FFD700',
            fontSize: '18px',
            padding: '8px 12px',
            imageRendering: 'pixelated',
          }}
          onMouseEnter={(e) => {
            if (chars.length > 1) e.currentTarget.style.boxShadow = '0 0 8px #FFD700';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <ChevronRight size={18} />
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

      {/* Confirm button */}
      <button
        type="button"
        onClick={onConfirm}
        className="border-4 border-ink shadow-neo bg-sunny text-ink font-pixel text-sm uppercase
                   tracking-widest px-8 py-3 mb-6 cursor-pointer
                   hover:-translate-y-1 hover:shadow-neo-lg
                   active:translate-y-0.5 active:shadow-none transition-none"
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
    const char = chars[index];
    onSelect({
      selectedCharacterId: char.id,
      gender: char.gender,
      palette: 'amber',
      name: name.trim() || initialName || 'Player', // Use existing name, don't require input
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
          className="border-4 border-ink shadow-neo-lg overflow-hidden max-h-[90vh] w-full max-w-sm"
          style={{
            position: 'relative',
            backgroundImage: 'url(/daytime-pedestal.jpeg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundColor: '#4CA8FF',
            boxSizing: 'border-box',
          }}
        >
          <div className="overflow-y-auto max-h-[90vh]">
            <CharacterSelectInner {...innerProps} />
          </div>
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
