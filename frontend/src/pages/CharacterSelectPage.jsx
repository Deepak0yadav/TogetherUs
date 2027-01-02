import { useState, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import CharacterSelect from '../components/CharacterSelect';
import boySpriteSheet from '../../assets/characters/character_boy.png';
import girlSpriteSheet from '../../assets/characters/character_girl.png';

const FRAME_SIZE = 64;
const SHEET_COLS = 13;
const WALK_DOWN_ROW = 2;
const WALK_COLS = [0, 1, 2];

function getSpriteStyle(sheetSrc, frame) {
  const scale = 2;
  return {
    width: `${FRAME_SIZE * scale}px`,
    height: `${FRAME_SIZE * scale}px`,
    backgroundImage: `url(${sheetSrc})`,
    backgroundSize: `${SHEET_COLS * FRAME_SIZE * scale}px auto`,
    backgroundPosition: `${-(frame * FRAME_SIZE * scale)}px ${-(WALK_DOWN_ROW * FRAME_SIZE * scale)}px`,
    backgroundRepeat: 'no-repeat',
    imageRendering: 'pixelated',
  };
}

export default function CharacterSelectPage({ onSelected }) {
  const user = useAuthStore((s) => s.user);
  const [gender, setGender] = useState(user?.gender || null);
  const [step, setStep] = useState(['male', 'female'].includes(gender) ? 'character' : 'gender');
  const [walkFrame, setWalkFrame] = useState(0);

  // Walk animation cycle for preview characters
  useEffect(() => {
    if (step !== 'gender') return;
    const id = setInterval(() => setWalkFrame((f) => (f + 1) % 3), 220);
    return () => clearInterval(id);
  }, [step]);

  function handleGenderPick(g) {
    setGender(g);
    setStep('character');
  }

  if (step === 'gender') {
    return (
      <div
        className="min-h-[100dvh] flex flex-col items-center justify-center p-4"
        style={{
          backgroundImage: 'url(/daytime-pedestal.jpeg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundColor: '#4CA8FF',
        }}
      >
        <div className="border-4 border-ink shadow-neo bg-cloud/95 p-6 sm:p-8 flex flex-col items-center gap-6 max-w-sm md:max-w-md w-full">
          <h2 className="font-pixel text-xs sm:text-sm md:text-base text-ink tracking-widest uppercase text-center mt-2">
            Pick Your Style
          </h2>
          
          <div className="flex flex-row gap-3 sm:gap-6 w-full justify-center">
            {/* BOY Option */}
            <div
              onClick={() => handleGenderPick('male')}
              className="w-[46%] sm:w-[45%] min-w-0 max-w-[180px] flex flex-col items-center gap-4 p-3 sm:p-4 border-4 border-ink bg-cloud shadow-neo cursor-pointer group hover:-translate-y-1 hover:bg-sunny/5 hover:shadow-neo-lg transition-all active:translate-y-0.5 active:shadow-neo-sm"
            >
              <div className="relative flex items-center justify-center bg-sky/10 border-4 border-ink w-28 h-28 sm:w-32 sm:h-32 overflow-hidden bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-sunny/10 to-cloud group-hover:from-sunny/30 group-hover:to-sunny/5 transition-colors duration-200">
                <div
                  className="group-hover:scale-110 transition-transform duration-200 ease-out"
                  style={getSpriteStyle(boySpriteSheet, WALK_COLS[walkFrame])}
                />
              </div>
              <div className="w-full text-center border-4 border-ink bg-sunny py-2 sm:py-2.5 shadow-neo font-pixel text-[10px] uppercase tracking-widest text-ink group-hover:bg-[#FFD700] transition-colors duration-150">
                BOY
              </div>
            </div>

            {/* GIRL Option */}
            <div
              onClick={() => handleGenderPick('female')}
              className="w-[46%] sm:w-[45%] min-w-0 max-w-[180px] flex flex-col items-center gap-4 p-3 sm:p-4 border-4 border-ink bg-cloud shadow-neo cursor-pointer group hover:-translate-y-1 hover:bg-sunny/5 hover:shadow-neo-lg transition-all active:translate-y-0.5 active:shadow-neo-sm"
            >
              <div className="relative flex items-center justify-center bg-sky/10 border-4 border-ink w-28 h-28 sm:w-32 sm:h-32 overflow-hidden bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-sunny/10 to-cloud group-hover:from-sunny/30 group-hover:to-sunny/5 transition-colors duration-200">
                <div
                  className="group-hover:scale-110 transition-transform duration-200 ease-out"
                  style={getSpriteStyle(girlSpriteSheet, WALK_COLS[walkFrame])}
                />
              </div>
              <div className="w-full text-center border-4 border-ink bg-sunny py-2 sm:py-2.5 shadow-neo font-pixel text-[10px] uppercase tracking-widest text-ink group-hover:bg-[#FFD700] transition-colors duration-150">
                GIRL
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <CharacterSelect
      gender={gender}
      initialCharacterId={user?.selectedCharacterId}
      initialName={user?.name || ''}
      onSelect={onSelected}
    />
  );
}
