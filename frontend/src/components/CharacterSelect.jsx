import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PixelButton, PixelInput, PixelLabel, PixelPanel } from './PixelUIComponents';

export default function CharacterSelect({ onSelect }) {
  const [gender, setGender] = useState('male');
  const [name, setName] = useState('');

  function handleConfirm() {
    onSelect({ gender, palette: 'amber', name });
  }

  return (
    <div className="relative min-h-[100dvh] overflow-y-auto overflow-x-hidden md:h-screen md:overflow-hidden bg-sky font-pixel text-ink flex flex-col items-center select-none">
      
      {/* ── Pixel Dot Background ── */}
      <div 
        className="absolute inset-0 z-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(0,0,0,0.4) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
      />

      {/* ── Island Background (Full screen fit, maintain aspect ratio) ── */}
      <motion.div 
        className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none"
        animate={{ y: [0, -15, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <div className="relative w-full aspect-[4/5] md:aspect-auto md:h-full max-w-[1000px] flex items-center justify-center mt-[-15vh] md:mt-0">
          <img 
            src="/final_island.png" 
            alt="Floating Island"
            className="w-full h-full object-cover object-bottom md:object-cover pixelated drop-shadow-[0_20px_40px_rgba(0,0,0,0.5)]" 
            style={{ opacity: 0.85 }}
          />

          {/* ── Single Character Anchored to the Island ── */}
          <div className="absolute bottom-[20%] md:bottom-[18%] left-1/2 -translate-x-1/2 z-20 pointer-events-none">
            <div className="flex flex-col items-center">
              <div className="relative flex justify-center items-end h-[80px] md:h-[120px]">
                <AnimatePresence mode="popLayout">
                  <motion.img 
                    key={gender}
                    src={gender === 'male' ? '/boy_character.png' : '/girl_character.png'}
                    alt={name || 'Adventurer'}
                    initial={{ scale: 0.5, opacity: 0, y: -20 }}
                    animate={{ scale: 1, opacity: 1, y: [0, -8, 0] }}
                    exit={{ scale: 0.5, opacity: 0, y: 20 }}
                    transition={{
                      y: { duration: 3, repeat: Infinity, ease: 'easeInOut' },
                      scale: { type: 'spring', stiffness: 300, damping: 20 },
                      opacity: { duration: 0.2 },
                    }}
                    style={{
                      filter: `drop-shadow(0 0 20px ${gender === 'male' ? 'rgba(59,130,246,0.8)' : 'rgba(236,72,153,0.8)'})`
                    }}
                    className="w-auto h-full pixelated origin-bottom scale-110"
                  />
                </AnimatePresence>
              </div>
              {/* Name tag — pixel RPG style */}
              <div className="mt-4 px-3 py-1 bg-ink text-sunny border-2 border-cloud font-pixel text-[8px] md:text-[10px] whitespace-nowrap uppercase shadow-neo-sm">
                {name.trim() || 'ADVENTURER'}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── Foreground UI Layer ── */}
      <div className="relative z-30 w-full h-full max-w-4xl mx-auto flex flex-col px-4 md:px-8 py-6 pointer-events-none">
        
        {/* TOP HEADING: Pixel Banner */}
        <div className="w-full flex justify-center mb-6 pointer-events-auto">
          <PixelPanel className="px-4 py-2 md:px-8 md:py-3 bg-sunny">
            <h1 className="font-pixel text-sm md:text-xl text-ink tracking-widest">
              CHARACTER SELECTION
            </h1>
          </PixelPanel>
        </div>

        {/* MIDDLE SECTION: Left Panel */}
        <div className="flex-1 w-full flex flex-col justify-end md:justify-start items-center md:items-start mt-2 md:mt-8 pointer-events-auto">
          
          {/* LEFT PANEL: UI Card */}
          <PixelPanel className="w-full max-w-sm md:max-w-none md:w-[260px] p-5 md:p-6 mb-6 md:mb-0">
            
            <div className="mb-6">
              <PixelLabel>Display Name</PixelLabel>
              <PixelInput
                type="text" 
                placeholder="Adventurer" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="text-center"
              />
            </div>

            <div>
              <PixelLabel>Gender</PixelLabel>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => setGender('male')}
                  className={`py-2 md:py-3 font-pixel text-[10px] tracking-widest uppercase font-bold border-4 cursor-pointer transition-none
                    ${gender === 'male' 
                      ? 'bg-action text-cloud border-ink shadow-neo-sm' 
                      : 'bg-cloud text-ink/40 border-ink/30 hover:bg-sky/30 hover:text-ink'
                    }`}
                >
                  GUY
                </button>
                <button 
                  onClick={() => setGender('female')}
                  className={`py-2 md:py-3 font-pixel text-[10px] tracking-widest uppercase font-bold border-4 cursor-pointer transition-none
                    ${gender === 'female' 
                      ? 'bg-alert text-cloud border-ink shadow-neo-sm' 
                      : 'bg-cloud text-ink/40 border-ink/30 hover:bg-sky/30 hover:text-ink'
                    }`}
                >
                  GIRL
                </button>
              </div>
            </div>

          </PixelPanel>

        </div>

        {/* BOTTOM CENTER: Enter CTA Button */}
        <div className="w-full flex justify-center mt-auto pb-4 pointer-events-auto">
          <PixelButton 
            onClick={handleConfirm}
            variant="primary"
            className="px-6 py-3 md:px-8 md:py-4 text-[10px] md:text-sm"
          >
            ENTER APARTMENT
          </PixelButton>
        </div>

      </div>
    </div>
  );
}
