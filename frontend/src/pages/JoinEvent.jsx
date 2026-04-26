import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getPublicEventSnapshot, joinEvent } from '../api/client';
import { PixelButton, PixelPanel, PixelBadge } from '../components/PixelUIComponents';
import FloatingHearts from '../components/FloatingHearts';
import { useAuthStore } from '../store/authStore';

function formatDate(iso) {
  if (!iso) return 'Event time will be announced soon.';
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function JoinEvent() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const backTarget = user ? '/public-space' : '/';

  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [event, setEvent] = useState(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function loadEvent() {
    if (!eventId) {
      setLoading(false);
      setError('Missing event id.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const snapshot = await getPublicEventSnapshot(eventId);
      setEvent(snapshot?.event ?? null);
    } catch (err) {
      setEvent(null);
      setError(err?.message || 'Failed to load event.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvent();
  }, [eventId]);

  async function attemptJoin() {
    if (!eventId) return;

    if (!user) {
      navigate('/login', {
        replace: true,
        state: { from: `${location.pathname}${location.search}${location.hash}` },
      });
      return;
    }

    setJoining(true);
    setStatus('');
    setError('');
    try {
      const result = await joinEvent(eventId);
      setStatus(result?.status || 'confirmed');
    } catch (err) {
      setStatus('');
      if (err?.status === 401) {
        navigate('/login', {
          replace: true,
          state: { from: `${location.pathname}${location.search}${location.hash}` },
        });
        return;
      }
      setError(err?.message || 'Failed to join event.');
    } finally {
      setJoining(false);
    }
  }

  const isConfirmed = status === 'confirmed';
  const isFull = /full/i.test(error);
  const needsLogin = !user && !isConfirmed;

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
              <p className="font-sans text-sm text-ink/70">Loading event...</p>
            </>
          ) : (
            <>
              {event ? (
                <div className="mb-4">
                  <h1 className="font-pixel text-sm sm:text-base text-ink leading-relaxed mb-2">
                    {event.title}
                  </h1>
                  {event.description ? (
                    <p className="font-sans text-sm text-ink/75 mb-2">{event.description}</p>
                  ) : null}
                  <p className="font-sans text-xs text-ink/55">{formatDate(event.scheduled_at)}</p>
                </div>
              ) : null}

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

              {needsLogin && !error && !isConfirmed && (
                <p className="font-sans text-sm text-ink/75">
                  You can view this event without logging in. Sign in only when you are ready to register.
                </p>
              )}

              <div className="flex flex-wrap justify-center gap-2 mt-5">
                <PixelButton variant="secondary" onClick={() => navigate(backTarget)}>
                  Back to Events
                </PixelButton>

                {!isConfirmed && (
                  <PixelButton variant="primary" onClick={attemptJoin} disabled={joining}>
                    {joining ? 'Registering...' : needsLogin ? 'Login to Register' : 'Register for Event'}
                  </PixelButton>
                )}

                {isConfirmed && (
                  <PixelButton variant="action" onClick={() => navigate(backTarget)}>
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
