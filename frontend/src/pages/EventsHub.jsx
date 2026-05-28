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
    <div className="min-h-[100dvh] bg-sky relative overflow-x-hidden">
      <PixelNavBar />
      <FloatingHearts count={6} />

      <div className="absolute left-4 sm:left-8 top-14 sm:top-16 z-20">
        <PixelButton variant="secondary" onClick={() => navigate('/home')}>
          Back
        </PixelButton>
      </div>

      <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center px-4 sm:px-8 pt-8 sm:pt-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-lg"
        >
          <div className="border-4 border-ink bg-cloud shadow-neo px-6 sm:px-10 py-8 sm:py-12">
            <p className="font-pixel text-[9px] sm:text-[10px] uppercase tracking-widest text-ink/50 mb-2">
              Public Space
            </p>
            <h1 className="font-pixel text-xl sm:text-2xl text-ink leading-snug">
              Where do you want to go?
            </h1>
            <p className="font-sans text-sm text-ink/55 mt-2 leading-relaxed">
              Jump into the Lobby, explore live Events, or tweak your public profile.
            </p>

            <div className="mt-8 grid gap-3">
              <button
                type="button"
                onClick={() => navigate('/lobby/directory')}
                className="w-full border-4 border-ink bg-ink text-cloud px-5 py-4 text-left shadow-none translate-x-[3px] translate-y-[3px] hover:translate-x-0 hover:translate-y-0 hover:shadow-neo transition-all duration-100 cursor-pointer"
              >
                <p className="font-pixel text-sm uppercase">Enter Lobby</p>
                <p className="font-sans text-[12px] text-cloud/60 mt-1 leading-snug">
                  Browse avatars, click to view profiles, and send trial room invites.
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('/events')}
                className="w-full border-4 border-ink bg-cloud text-ink px-5 py-4 text-left shadow-neo hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all duration-100 cursor-pointer"
              >
                <p className="font-pixel text-sm uppercase">Live Events</p>
                <p className="font-sans text-[12px] text-ink/50 mt-1 leading-snug">
                  Join scheduled group sessions and upcoming social events.
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="w-full border-4 border-ink bg-[#FFD12B] text-ink px-5 py-4 text-left shadow-neo hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all duration-100 cursor-pointer"
              >
                <p className="font-pixel text-sm uppercase">My Public Profile</p>
                <p className="font-sans text-[12px] text-ink/60 mt-1 leading-snug">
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
