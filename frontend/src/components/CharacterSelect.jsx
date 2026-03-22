import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function CharacterSelect({ onSelect }) {
  const [gender, setGender] = useState('male');
  const [name, setName] = useState('');

  function handleConfirm() {
    onSelect({ gender, palette: 'amber', name });
  }

  return (
    <div className="relative min-h-[100dvh] overflow-y-auto overflow-x-hidden md:h-screen md:overflow-hidden bg-[#1b112c] font-['Press_Start_2P','VT323',monospace] text-white flex flex-col items-center select-none">
      
      {/* ── Twinkling Stars Background ── */}
      <div 
        className="absolute inset-0 z-0 opacity-40 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '80px 80px',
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
            className="w-full h-full object-cover object-bottom md:object-cover drop-shadow-[0_20px_40px_rgba(0,0,0,0.8)] [image-rendering:pixelated]" 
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
                    className="w-auto h-full [image-rendering:pixelated] origin-bottom scale-110"
                  />
                </AnimatePresence>
              </div>
              <motion.div 
                className={`mt-4 px-2 py-1 text-[8px] md:text-[10px] bg-black/80 shadow-[inset_0_0_0_2px_#fff] whitespace-nowrap uppercase
                  ${gender === 'male' ? 'text-blue-400 font-bold' : 'text-pink-400 font-bold'}`}
              >
                {name.trim() || 'ADVENTURER'}
              </motion.div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* ── Foreground UI Layer ── */}
      <div className="relative z-30 w-full h-full max-w-4xl mx-auto flex flex-col px-4 md:px-8 py-6 pointer-events-none">
        
        {/* TOP HEADING: Wooden Banner Style */}
        <div className="w-full flex justify-center mb-6 pointer-events-auto">
          <div className="px-4 py-2 md:px-8 md:py-3 bg-[#5c4033] shadow-[inset_0_0_0_4px_#3e2723,0_8px_0_#271c19] border-4 border-[#8d6e63]">
            <h1 className="text-sm md:text-xl text-[#ffecb3] tracking-widest drop-shadow-[2px_2px_0_#000]">
              CHARACTER SELECTION
            </h1>
          </div>
        </div>

        {/* MIDDLE SECTION: Left Panel */}
        <div className="flex-1 w-full flex flex-col justify-end md:justify-start items-center md:items-start mt-2 md:mt-8 pointer-events-auto">
          
          {/* LEFT PANEL: UI Card */}
          <div className="w-full max-w-sm md:max-w-none md:w-[260px] bg-black/80 shadow-[inset_0_0_0_4px_#ffffff,0_12px_0_rgba(0,0,0,0.6)] p-5 md:p-6 backdrop-blur-md mb-6 md:mb-0">
            
            <div className="mb-6">
              <label className="block text-[10px] md:text-xs text-gray-300 mb-2 tracking-widest drop-shadow-md">DISPLAY NAME</label>
              <input 
                type="text" 
                placeholder="Adventurer" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-[#111] border-2 border-[#555] text-white p-2 md:p-3 text-[10px] md:text-xs text-center outline-none focus:border-white shadow-[inset_0_4px_0_rgba(0,0,0,0.6)] font-inherit transition-colors placeholder:text-gray-600"
              />
            </div>

            <div>
              <label className="block text-[10px] md:text-xs text-gray-300 mb-2 tracking-widest drop-shadow-md">GENDER</label>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={() => setGender('male')}
                  className={`py-2 md:py-3 text-[10px] tracking-widest transition-all uppercase font-bold
                    ${gender === 'male' 
                      ? 'bg-blue-600 text-white shadow-[inset_0_0_0_2px_#fff,0_0_15px_#2563eb]' 
                      : 'bg-[#222] text-gray-500 shadow-[inset_0_0_0_2px_#444] hover:bg-[#333] hover:text-gray-300'
                    }`}
                >
                  GUY
                </button>
                <button 
                  onClick={() => setGender('female')}
                  className={`py-2 md:py-3 text-[10px] tracking-widest transition-all uppercase font-bold
                    ${gender === 'female' 
                      ? 'bg-pink-600 text-white shadow-[inset_0_0_0_2px_#fff,0_0_15px_#db2777]' 
                      : 'bg-[#222] text-gray-500 shadow-[inset_0_0_0_2px_#444] hover:bg-[#333] hover:text-gray-300'
                    }`}
                >
                  GIRL
                </button>
              </div>
            </div>

          </div>

        </div>

        {/* BOTTOM CENTER: Enter CTA Button */}
        <div className="w-full flex justify-center mt-auto pb-4 pointer-events-auto">
          <button 
            onClick={handleConfirm}
            className="group relative px-6 py-3 md:px-8 md:py-4 bg-amber-500 hover:bg-amber-400 text-black text-[10px] md:text-sm font-extrabold tracking-widest uppercase shadow-[inset_0_0_0_4px_#fff,0_12px_0_#92400e] active:translate-y-[8px] active:shadow-[inset_0_0_0_4px_#fff,0_4px_0_#92400e] transition-all"
          >
            <span className="group-hover:drop-shadow-[0_0_8px_rgba(255,255,255,0.6)]">ENTER APARTMENT</span>
          </button>
        </div>

      </div>
    </div>
  );
}
