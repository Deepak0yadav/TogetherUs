import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PixelButton } from '../components/PixelUIComponents';
import PixelNavBar from '../components/PixelNavBar';
import FloatingHearts from '../components/FloatingHearts';

export default function EventsHub() {
  const navigate = useNavigate();
  const [error, setError] = useState('');

  return (
    <div className="relative h-[100dvh] overflow-hidden bg-sky">
      <PixelNavBar />
      <FloatingHearts count={6} />

      <div className="absolute left-3 top-[58px] z-20 sm:left-8 sm:top-16">
        <PixelButton
          variant="secondary"
          onClick={() => navigate('/home')}
          className="px-3 py-2 text-[8px] sm:px-5 sm:py-3 sm:text-xs"
        >
          Back
        </PixelButton>
      </div>

      <div className="relative z-10 flex h-[100dvh] flex-col items-center justify-start px-3 pb-3 pt-[106px] sm:justify-center sm:px-8 sm:pt-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-lg"
        >
          <div className="border-4 border-ink bg-cloud px-4 py-4 shadow-neo sm:px-10 sm:py-12">
            <p className="mb-1.5 font-pixel text-[8px] uppercase tracking-widest text-ink/50 sm:mb-2 sm:text-[10px]">
              Public Space
            </p>
            <h1 className="font-pixel text-[18px] leading-tight text-ink sm:text-2xl sm:leading-snug">
              Where do you want to go?
            </h1>
            <p className="mt-1.5 font-sans text-[11px] leading-snug text-ink/55 sm:mt-2 sm:text-sm sm:leading-relaxed">
              Jump into the Lobby, explore live Events, or tweak your public profile.
            </p>

            <div className="mt-4 grid gap-2 sm:mt-8 sm:gap-3">
              <button
                type="button"
                onClick={() => navigate('/lobby')}
                className="w-full translate-x-[3px] translate-y-[3px] cursor-pointer border-4 border-ink bg-ink px-3 py-2.5 text-left text-cloud shadow-none transition-all duration-100 hover:translate-x-0 hover:translate-y-0 hover:shadow-neo sm:px-5 sm:py-4"
              >
                <p className="font-pixel text-[11px] uppercase sm:text-sm">Enter Lobby</p>
                <p className="mt-1 font-sans text-[10px] leading-snug text-cloud/60 sm:text-[12px]">
                  Browse avatars, click to view profiles, and send trial room invites.
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('/events')}
                className="w-full cursor-pointer border-4 border-ink bg-cloud px-3 py-2.5 text-left text-ink shadow-neo transition-all duration-100 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none sm:px-5 sm:py-4"
              >
                <p className="font-pixel text-[11px] uppercase sm:text-sm">Live Events</p>
                <p className="mt-1 font-sans text-[10px] leading-snug text-ink/50 sm:text-[12px]">
                  Join scheduled group sessions and upcoming social events.
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="w-full cursor-pointer border-4 border-ink bg-[#FFD12B] px-3 py-2.5 text-left text-ink shadow-neo transition-all duration-100 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none sm:px-5 sm:py-4"
              >
                <p className="font-pixel text-[11px] uppercase sm:text-sm">My Public Profile</p>
                <p className="mt-1 font-sans text-[10px] leading-snug text-ink/60 sm:text-[12px]">
                  Preview and update how your TogetherUs card looks.
                </p>
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {error && (
        <div className="relative z-10 flex min-h-[100dvh] items-center justify-center px-4">
          <div className="border-4 border-alert bg-alert/10 px-5 py-4 max-w-sm text-center">
            <p className="font-pixel text-[9px] uppercase text-alert mb-3">{error}</p>
            <PixelButton variant="secondary" onClick={() => setError('')}>
              Dismiss
            </PixelButton>
          </div>
        </div>
      )}
    </div>
  );
}
