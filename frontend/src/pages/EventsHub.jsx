import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getMyPublicProfile,
  upsertMyPublicProfile,
} from '../api/client';
import { PixelButton, PixelPanel } from '../components/PixelUIComponents';
import FloatingHearts from '../components/FloatingHearts';

export default function EventsHub() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const ensureProfileExists = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { profile } = await getMyPublicProfile();
      if (!profile) {
        await upsertMyPublicProfile({});
      }
    } catch (err) {
      setError(err?.message || 'Could not prepare your profile. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    ensureProfileExists();
  }, [ensureProfileExists]);

  return (
    <div className="min-h-[100dvh] bg-sky relative overflow-x-hidden">
      <FloatingHearts count={6} />

      <div className="relative z-10 pt-16 sm:pt-20 pb-12 px-4 sm:px-8 md:px-10">
        <div className="max-w-3xl mx-auto">
          <PixelPanel className="p-6 sm:p-8 md:p-10">
            <p className="font-pixel text-sm sm:text-base md:text-lg text-ink leading-snug uppercase tracking-wide">
              Find a match or join the live event
            </p>

            {loading ? (
              <div className="flex items-center gap-3 mt-6">
                <div className="w-6 h-6 border-4 border-ink/20 border-t-ink animate-spin" />
                <span className="font-pixel text-[9px] sm:text-[10px] uppercase text-ink/60">
                  Preparing your profile...
                </span>
              </div>
            ) : error ? (
              <div className="mt-6">
                <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm font-sans">
                  {error}
                </div>
                <div className="mt-4">
                  <PixelButton variant="secondary" onClick={ensureProfileExists}>
                    Retry
                  </PixelButton>
                </div>
              </div>
            ) : (
              <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                <PixelButton
                  variant="action"
                  className="w-full py-3 sm:py-4 text-sm sm:text-base"
                  onClick={() => navigate('/find-match')}
                >
                  Find a Match
                </PixelButton>
                <PixelButton
                  variant="primary"
                  className="w-full py-3 sm:py-4 text-sm sm:text-base"
                  onClick={() => navigate('/public-space/list')}
                >
                  Live Events
                </PixelButton>
              </div>
            )}
          </PixelPanel>
        </div>
      </div>
    </div>
  );
}
