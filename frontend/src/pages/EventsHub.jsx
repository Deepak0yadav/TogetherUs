import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { checkPublicRoomEligibility, getMyPublicProfile } from '../api/client';
import { PixelButton } from '../components/PixelUIComponents';
import FloatingHearts from '../components/FloatingHearts';
import PublicProfileStepper from '../components/PublicProfileStepper';

export default function EventsHub() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [eligible, setEligible] = useState(false);
  const [showStepper, setShowStepper] = useState(false);
  const [initialProfile, setInitialProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { eligible: ok } = await checkPublicRoomEligibility();
        setEligible(ok);
        if (!ok) {
          try {
            const { profile } = await getMyPublicProfile();
            setInitialProfile(profile ?? null);
          } catch {
            setInitialProfile(null);
          }
          setShowStepper(true);
        }
      } catch (err) {
        setError(err?.message || 'Could not load your profile. Please refresh.');
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  function handleProfileComplete() {
    setShowStepper(false);
    setEligible(true);
  }

  if (checking) {
    return (
      <div className="min-h-[100dvh] bg-sky flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-ink/20 border-t-ink animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-sky relative overflow-x-hidden">
      <FloatingHearts count={6} />

      {/* Profile stepper — shown only when profile is incomplete */}
      <AnimatePresence>
        {showStepper && (
          <PublicProfileStepper
            key="hub-stepper"
            initialProfile={initialProfile}
            onComplete={handleProfileComplete}
          />
        )}
      </AnimatePresence>

      {/* Hub — shown only once profile is complete */}
      {eligible && (
        <div className="relative z-10 flex min-h-[100dvh] flex-col items-center justify-center px-4 sm:px-8">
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
                Join the lobby to discover and invite people, or browse upcoming live events.
              </p>

              <div className="mt-8 grid gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/lobby')}
                  className="w-full border-4 border-ink bg-ink text-cloud px-5 py-4 text-left shadow-none translate-x-[3px] translate-y-[3px] hover:translate-x-0 hover:translate-y-0 hover:shadow-neo transition-all duration-100 cursor-pointer"
                >
                  <p className="font-pixel text-sm uppercase">Enter Lobby</p>
                  <p className="font-sans text-[12px] text-cloud/60 mt-1 leading-snug">
                    Browse avatars, click to view profiles, send a 30-min trial room invite
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/public-space/list')}
                  className="w-full border-4 border-ink bg-cloud text-ink px-5 py-4 text-left shadow-neo hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-none transition-all duration-100 cursor-pointer"
                >
                  <p className="font-pixel text-sm uppercase">Live Events</p>
                  <p className="font-sans text-[12px] text-ink/50 mt-1 leading-snug">
                    Join scheduled group sessions or register for upcoming events
                  </p>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {error && (
        <div className="relative z-10 flex min-h-[100dvh] items-center justify-center px-4">
          <div className="border-4 border-alert bg-alert/10 px-5 py-4 max-w-sm text-center">
            <p className="font-pixel text-[9px] uppercase text-alert mb-3">{error}</p>
            <PixelButton variant="secondary" onClick={() => window.location.reload()}>
              Retry
            </PixelButton>
          </div>
        </div>
      )}
    </div>
  );
}
