import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const TIMEOUT_SECONDS = 30;

export default function LobbyInvitePopup({ invite, onAccept, onDecline }) {
  const [secondsLeft, setSecondsLeft] = useState(TIMEOUT_SECONDS);

  useEffect(() => {
    if (!invite) return;
    setSecondsLeft(TIMEOUT_SECONDS);

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          onDecline?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [invite?.roomId]);

  if (!invite) return null;

  const { fromProfile } = invite;
  const photo = fromProfile?.avatar_url;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -80, x: '-50%' }}
        animate={{ opacity: 1, y: 0, x: '-50%' }}
        exit={{ opacity: 0, y: -80, x: '-50%' }}
        className="fixed top-6 left-1/2 z-[100] w-full max-w-sm"
        style={{ transform: 'translateX(-50%)' }}
      >
        <div
          className="mx-4 rounded-2xl shadow-2xl overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #1a1a2e, #2d1b69)',
            border: '1px solid rgba(255,107,157,0.35)',
          }}
        >
          {/* Timer bar */}
          <div className="h-1 bg-white/10">
            <motion.div
              className="h-full"
              style={{ background: 'linear-gradient(90deg, #ff6b9d, #9b59b6)' }}
              initial={{ width: '100%' }}
              animate={{ width: `${(secondsLeft / TIMEOUT_SECONDS) * 100}%` }}
              transition={{ duration: 1, ease: 'linear' }}
            />
          </div>

          <div className="p-4">
            <p className="text-white/50 text-xs uppercase tracking-widest mb-3">
              Room invite · {secondsLeft}s
            </p>

            <div className="flex items-center gap-3 mb-4">
              {/* Photo or fallback */}
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-gradient-to-br from-pink-500 to-purple-600 shrink-0">
                {photo ? (
                  <img src={photo} alt={fromProfile?.display_name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-2xl">🧑</div>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-white font-bold text-base leading-tight truncate">
                  {fromProfile?.display_name || 'Someone'}
                </p>
                {fromProfile?.bio && (
                  <p className="text-white/50 text-xs mt-0.5 line-clamp-2 italic">
                    "{fromProfile.bio}"
                  </p>
                )}
              </div>
            </div>

            {/* Interests preview */}
            {fromProfile?.interests?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-4">
                {fromProfile.interests.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="text-[10px] px-2 py-0.5 rounded-full text-white/60"
                    style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <p className="text-white/60 text-xs mb-4 text-center">
              Wants to spend 30 minutes with you
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onDecline}
                className="py-2.5 rounded-xl text-sm font-medium text-white/50"
                style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)' }}
              >
                Not now
              </button>
              <button
                onClick={onAccept}
                className="py-2.5 rounded-xl text-sm font-bold text-white"
                style={{ background: 'linear-gradient(135deg, #ff6b9d, #9b59b6)' }}
              >
                Accept ✨
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
