import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  checkPublicRoomEligibility,
  getMyPublicProfile,
  listPublicEvents,
  joinPublicEventWaitlist,
} from '../api/client';
import {
  PixelButton,
  PixelPanel,
  PixelBadge,
} from '../components/PixelUIComponents';
import PublicProfileStepper from '../components/PublicProfileStepper';
import FloatingHearts from '../components/FloatingHearts';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function SlotRow({ label, used = 0, max = 0 }) {
  const available = Math.max(0, max - used);
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const full = available === 0;
  return (
    <div className="flex items-center gap-2">
      <span className="font-pixel text-[7px] sm:text-[8px] uppercase w-10 sm:w-12 flex-shrink-0 text-ink/60">
        {label}
      </span>
      <div className="flex-1 h-1.5 sm:h-2 bg-ink/10 border border-ink/20 overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${full ? 'bg-alert' : 'bg-ink'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`font-pixel text-[7px] sm:text-[8px] w-10 text-right flex-shrink-0 ${full ? 'text-alert' : 'text-ink/60'}`}>
        {full ? 'FULL' : `${available} left`}
      </span>
    </div>
  );
}

function EventCard({ event, onJoin, joining }) {
  const isLive = event.status === 'live';
  const used = event.used_slots ?? {};
  const myJoining = joining === event.id;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="bg-cloud border-4 border-ink shadow-neo"
    >
      {/* Card top bar */}
      <div className={`border-b-4 border-ink px-3 sm:px-4 py-2 sm:py-3 flex items-start justify-between gap-2 ${isLive ? 'bg-grass/20' : 'bg-sunny/40'}`}>
        <div className="min-w-0 flex-1">
          <h3 className="font-pixel text-[9px] sm:text-[10px] md:text-[11px] text-ink leading-snug line-clamp-2">
            {event.title}
          </h3>
          <p className="font-sans text-[10px] sm:text-xs text-ink/60 mt-0.5">
            {formatDate(event.scheduled_at)}
          </p>
          {event.description && (
            <p className="font-sans text-[10px] sm:text-xs text-ink/50 mt-1 line-clamp-2">
              {event.description}
            </p>
          )}
        </div>
        <PixelBadge variant={isLive ? 'success' : 'default'} className="flex-shrink-0">
          {isLive ? '● LIVE' : 'SOON'}
        </PixelBadge>
      </div>

      {/* Slots */}
      <div className="px-3 sm:px-4 py-2 sm:py-3 border-b-4 border-ink/20 grid gap-1.5 sm:gap-2">
        <SlotRow label="Male"   used={used.male   ?? 0} max={event.max_male_slots   ?? 0} />
        <SlotRow label="Female" used={used.female ?? 0} max={event.max_female_slots ?? 0} />
        <SlotRow label="Other"  used={used.other  ?? 0} max={event.max_other_slots  ?? 0} />
      </div>

      {/* Actions */}
      <div className="px-3 sm:px-4 py-2 sm:py-3 flex items-center gap-2">
        <PixelButton
          variant="secondary"
          className="text-[8px] sm:text-[9px] px-2.5 sm:px-4 py-1.5 sm:py-2"
          onClick={() => onJoin(event, 'view')}
          disabled={myJoining}
        >
          View
        </PixelButton>
        {isLive ? (
          <PixelButton
            variant="action"
            className="flex-1 text-[8px] sm:text-[9px] py-1.5 sm:py-2"
            onClick={() => onJoin(event, 'live')}
            disabled={myJoining}
          >
            {myJoining ? 'Opening...' : '→ Join Live'}
          </PixelButton>
        ) : (
          <PixelButton
            variant="primary"
            className="flex-1 text-[8px] sm:text-[9px] py-1.5 sm:py-2"
            onClick={() => onJoin(event, 'waitlist')}
            disabled={myJoining}
          >
            {myJoining ? 'Adding...' : '+ Waitlist'}
          </PixelButton>
        )}
      </div>
    </motion.div>
  );
}

export default function PublicRoom() {
  const navigate = useNavigate();

  const [checking, setChecking]           = useState(true);
  const [eligible, setEligible]           = useState(false);
  const [showStepper, setShowStepper]     = useState(false);
  const [initialProfile, setInitialProfile] = useState(null);

  const [events, setEvents]               = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [joining, setJoining]             = useState(null);
  const [error, setError]                 = useState('');
  const [feedback, setFeedback]           = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { eligible: ok } = await checkPublicRoomEligibility();
        setEligible(ok);
        if (!ok) {
          try {
            const { profile } = await getMyPublicProfile();
            setInitialProfile(profile);
          } catch {
            setInitialProfile(null);
          }
          setShowStepper(true);
        }
      } catch {
        setError('Could not verify your profile. Please refresh and try again.');
      } finally {
        setChecking(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (eligible) loadEvents();
  }, [eligible]);

  async function loadEvents() {
    setLoadingEvents(true);
    setError('');
    try {
      const [liveRes, upcomingRes] = await Promise.all([
        listPublicEvents({ status: 'live', limit: 10 }),
        listPublicEvents({ status: 'scheduled', limit: 20 }),
      ]);
      setEvents([...(liveRes.events ?? []), ...(upcomingRes.events ?? [])]);
    } catch {
      setError('Failed to load events. Please try refreshing.');
    } finally {
      setLoadingEvents(false);
    }
  }

  async function handleJoin(event, mode) {
    setError('');
    setFeedback('');
    if (mode === 'view' || mode === 'live') {
      navigate(`/public-room/events/${event.id}`);
      return;
    }
    setJoining(event.id);
    try {
      const res = await joinPublicEventWaitlist(event.id);
      setFeedback(
        res.created
          ? `You're on the waitlist for "${event.title}". We'll email you when a seat opens!`
          : `You're already registered for "${event.title}".`
      );
    } catch (err) {
      if (err.response?.code === 'PROFILE_INCOMPLETE') {
        setShowStepper(true);
      } else {
        setError(err.message || 'Action failed. Please try again.');
      }
    } finally {
      setJoining(null);
    }
  }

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
      <FloatingHearts count={8} />

      {/* Profile stepper modal */}
      <AnimatePresence>
        {showStepper && (
          <PublicProfileStepper
            key="stepper"
            initialProfile={initialProfile}
            onComplete={handleProfileComplete}
          />
        )}
      </AnimatePresence>

      {/* Page content — starts below fixed nav */}
      <div className="relative z-10 pt-12 sm:pt-14 md:pt-16 pb-10 sm:pb-14 px-4 sm:px-6 md:px-8">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-xl mx-auto"
        >
          {/* Page header */}
          <div className="mb-5 sm:mb-6">
            <h1 className="font-pixel text-sm sm:text-base md:text-lg text-ink leading-snug">
              Public Room
            </h1>
            <p className="font-sans text-xs sm:text-sm text-ink/60 mt-1.5">
              Join live group events and meet new people.
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-4 font-sans">
              {error}
            </div>
          )}

          {/* Success feedback */}
          {feedback && (
            <div className="bg-grass/20 border-4 border-ink text-ink px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-4 font-sans">
              {feedback}
            </div>
          )}

          {eligible && (
            <>
              {/* Toolbar */}
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <span className="font-pixel text-[8px] sm:text-[9px] uppercase tracking-widest text-ink/50">
                  {events.length} Event{events.length !== 1 ? 's' : ''}
                </span>
                <PixelButton
                  variant="secondary"
                  className="text-[8px] sm:text-[9px] px-2.5 sm:px-3 py-1 sm:py-1.5"
                  onClick={loadEvents}
                  disabled={loadingEvents}
                >
                  {loadingEvents ? '...' : 'Refresh'}
                </PixelButton>
              </div>

              {/* Events list */}
              {loadingEvents ? (
                <div className="flex justify-center py-16 sm:py-20">
                  <div className="w-8 h-8 border-4 border-ink/20 border-t-ink animate-spin" />
                </div>
              ) : events.length === 0 ? (
                <PixelPanel className="text-center py-10 sm:py-14 px-4">
                  <p className="font-pixel text-[9px] sm:text-[10px] text-ink/50 mb-2">
                    No events scheduled yet.
                  </p>
                  <p className="font-sans text-xs sm:text-sm text-ink/40">
                    Check back soon — events are added regularly!
                  </p>
                </PixelPanel>
              ) : (
                <div className="grid gap-3 sm:gap-4">
                  {events.map((ev) => (
                    <EventCard
                      key={ev.id}
                      event={ev}
                      onJoin={handleJoin}
                      joining={joining}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {/* Mobile hint */}
          {!eligible && !showStepper && (
            <div className="md:hidden mt-6 flex justify-center">
              <div className="bg-alert border-4 border-ink shadow-neo px-3 py-2">
                <p className="m-0 font-pixel text-center text-[8px] leading-relaxed text-ink uppercase">
                  Complete your profile to continue
                </p>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
