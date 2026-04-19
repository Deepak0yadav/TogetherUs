import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { joinEvent } from '../api/client';
import { PixelButton, PixelPanel, PixelBadge } from '../components/PixelUIComponents';
import FloatingHearts from '../components/FloatingHearts';

export default function JoinEvent() {
  const { eventId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function attemptJoin() {
    if (!eventId) {
      setLoading(false);
      setError('Missing event id.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await joinEvent(eventId);
      setStatus(result?.status || 'confirmed');
    } catch (err) {
      setStatus('');
      setError(err?.message || 'Failed to join event.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    attemptJoin();
  }, [eventId]);

  const isConfirmed = status === 'confirmed';
  const isFull = /full/i.test(error);

  return (
    <div className="min-h-[100dvh] bg-sky relative overflow-hidden flex items-center justify-center px-4">
      <FloatingHearts count={6} />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 w-full max-w-md"
      >
        <PixelPanel className="p-5 sm:p-6 text-center">
          <p className="font-pixel text-[9px] uppercase tracking-widest text-ink/50 mb-2">
            Event Join
          </p>

          {loading ? (
            <>
              <div className="w-8 h-8 border-4 border-ink/20 border-t-ink animate-spin mx-auto mb-3" />
              <p className="font-sans text-sm text-ink/70">Reserving your seat...</p>
            </>
          ) : (
            <>
              {isConfirmed && (
                <>
                  <PixelBadge variant="success" className="mb-3">Confirmed</PixelBadge>
                  <p className="font-sans text-sm text-ink">
                    You have successfully joined the event.
                  </p>
                </>
              )}

              {!isConfirmed && error && (
                <>
                  <PixelBadge variant={isFull ? 'alert' : 'default'} className="mb-3">
                    {isFull ? 'Event Full' : 'Join Failed'}
                  </PixelBadge>
                  <p className="font-sans text-sm text-ink/80">{error}</p>
                </>
              )}

              <div className="flex flex-wrap justify-center gap-2 mt-5">
                <PixelButton variant="secondary" onClick={() => navigate('/public-space')}>
                  Back to Events
                </PixelButton>
                {!isConfirmed && (
                  <PixelButton variant="primary" onClick={attemptJoin}>
                    Try Again
                  </PixelButton>
                )}
                {isConfirmed && (
                  <PixelButton variant="action" onClick={() => navigate('/public-space')}>
                    Open Events
                  </PixelButton>
                )}
              </div>
            </>
          )}
        </PixelPanel>
      </motion.div>
    </div>
  );
}
