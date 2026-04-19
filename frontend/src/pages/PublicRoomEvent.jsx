import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useEventRoom } from '../hooks/useEventRoom';
import {
  getPublicEventSnapshot,
  joinPublicEventLive,
  joinPublicEventWaitlist,
  leavePublicEvent,
  getMyPublicEventParticipation,
} from '../api/client';
import {
  PixelButton,
  PixelPanel,
  PixelBadge,
} from '../components/PixelUIComponents';
import FloatingHearts from '../components/FloatingHearts';

// ---------- Pure helpers ----------

function pad(n) { return String(Math.max(0, n)).padStart(2, '0'); }

function formatRemaining(seconds) {
  if (seconds == null || seconds < 0) return '--:--';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function phaseLabel(phase) {
  if (phase === 'prelive') return 'Starts in';
  if (phase === 'live')    return 'Time left';
  return 'Event ended';
}

function statusLabel(s) {
  const map = {
    waitlisted:  'On waitlist',
    confirmed:   'Seat confirmed',
    joined_live: 'Joined live',
    left_live:   'Left event',
    no_show:     'No show',
  };
  return map[s] ?? s;
}

// ---------- Sub-components ----------

function TimerCard({ timer, scheduledAt }) {
  const ended   = !timer || timer.phase === 'ended';
  const prelive = timer?.phase === 'prelive';
  const live    = timer?.phase === 'live';

  return (
    <PixelPanel className="text-center py-5 sm:py-7 px-4">
      <p className="font-pixel text-[8px] sm:text-[9px] uppercase tracking-widest text-ink/50 mb-2">
        {timer ? phaseLabel(timer.phase) : formatDate(scheduledAt)}
      </p>
      <p
        className={`font-pixel leading-none transition-colors ${
          ended
            ? 'text-2xl sm:text-3xl text-ink/30'
            : live
            ? 'text-3xl sm:text-4xl md:text-5xl text-ink'
            : 'text-2xl sm:text-3xl md:text-4xl text-ink/80'
        }`}
      >
        {ended ? 'ENDED' : formatRemaining(timer?.remaining_seconds)}
      </p>
      {live && (
        <p className="font-pixel text-[7px] sm:text-[8px] uppercase text-grass mt-2 tracking-widest">
          ● Live now
        </p>
      )}
      {prelive && (
        <p className="font-pixel text-[7px] sm:text-[8px] uppercase text-ink/40 mt-2 tracking-widest">
          Get ready!
        </p>
      )}
    </PixelPanel>
  );
}

function SlotCard({ label, used = 0, max = 0, available = 0 }) {
  const pct  = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const full = available <= 0;

  return (
    <div className="bg-cloud border-4 border-ink shadow-neo-sm p-2.5 sm:p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink">{label}</span>
        <span className={`font-pixel text-[7px] sm:text-[8px] ${full ? 'text-alert' : 'text-grass'}`}>
          {full ? 'FULL' : `${available}`}
        </span>
      </div>
      <div className="h-1.5 sm:h-2 bg-ink/10 border border-ink/20 overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${full ? 'bg-alert' : 'bg-action'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="font-sans text-[9px] sm:text-[10px] text-ink/40 mt-1">
        {used}/{max}
      </p>
    </div>
  );
}

function PresenceRow({ users }) {
  if (!users.length) return null;
  return (
    <PixelPanel className="p-3 sm:p-4">
      <p className="font-pixel text-[8px] sm:text-[9px] uppercase tracking-widest text-ink/50 mb-2 sm:mb-3">
        {users.length} person{users.length !== 1 ? 's' : ''} in room
      </p>
      <div className="flex flex-wrap gap-1.5 sm:gap-2">
        {users.map((u) => (
          <span
            key={u.userId}
            className="font-sans text-[10px] sm:text-xs px-2 sm:px-2.5 py-0.5 sm:py-1 bg-sunny/40 border-2 border-ink text-ink"
          >
            {u.name ?? 'Anonymous'}
          </span>
        ))}
      </div>
    </PixelPanel>
  );
}

// ---------- Main page ----------

export default function PublicRoomEvent() {
  const { eventId } = useParams();
  const navigate    = useNavigate();

  const { slots, timer, stage, presence, connected } = useEventRoom(eventId);

  const [snapshot, setSnapshot]         = useState(null);
  const [participation, setParticipation] = useState(null);
  const [loading, setLoading]           = useState(true);
  const [acting, setActing]             = useState(false);
  const [error, setError]               = useState('');
  const [feedback, setFeedback]         = useState('');

  const refresh = useCallback(async () => {
    try {
      const [snap, part] = await Promise.all([
        getPublicEventSnapshot(eventId),
        getMyPublicEventParticipation(eventId),
      ]);
      setSnapshot(snap);
      setParticipation(part.participant ?? null);
    } catch {
      setError('Could not load event details. Please go back and try again.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { refresh(); }, [refresh]);

  // Refresh REST data whenever the event stage changes via socket
  useEffect(() => {
    if (stage) refresh();
  }, [stage]);

  async function handleJoinWaitlist() {
    setError(''); setFeedback(''); setActing(true);
    try {
      const res = await joinPublicEventWaitlist(eventId);
      setParticipation(res.participant);
      setFeedback(
        res.created
          ? "You're on the waitlist! We'll email you when a seat opens."
          : "You're already registered for this event."
      );
    } catch (err) {
      setError(err.message || 'Failed to join waitlist.');
    } finally {
      setActing(false);
    }
  }

  async function handleJoinLive() {
    setError(''); setFeedback(''); setActing(true);
    try {
      const res = await joinPublicEventLive(eventId);
      setParticipation(res.participant);
      setFeedback('You are in! Enjoy the event.');
    } catch (err) {
      setError(err.message || 'No slots available right now.');
    } finally {
      setActing(false);
    }
  }

  async function handleLeave() {
    setError(''); setActing(true);
    try {
      const res = await leavePublicEvent(eventId);
      setParticipation(res.participant);
      setFeedback('You have left the event.');
    } catch (err) {
      setError(err.message || 'Failed to leave event.');
    } finally {
      setActing(false);
    }
  }

  // Derived state: prefer live socket data, fall back to REST snapshot
  const event        = snapshot?.event;
  const liveStage    = stage ?? event?.status;
  const liveSlots    = {
    available: slots?.available ?? snapshot?.available_slots,
    used:      slots?.used      ?? snapshot?.used_slots,
    registered: slots?.registered ?? snapshot?.registered_slots ?? snapshot?.used_slots,
    joined_count: slots?.joined_count ?? snapshot?.joined_count ?? 0,
  };
  const displayUsed = liveSlots.registered ?? liveSlots.used ?? {};
  const maleUsed = displayUsed?.male ?? 0;
  const femaleUsed = displayUsed?.female ?? 0;
  const otherUsed = displayUsed?.other ?? 0;
  const joinedCount = Number(liveSlots.joined_count ?? (maleUsed + femaleUsed + otherUsed));
  const pStatus      = participation?.status;

  const isScheduled  = liveStage === 'scheduled';
  const isLive       = liveStage === 'live';
  const isEnded      = liveStage === 'ended' || liveStage === 'cancelled';
  const canWaitlist  = (isScheduled || isLive) && !pStatus;
  const canJoinLive  = isLive && ['waitlisted', 'confirmed'].includes(pStatus ?? '');
  const isJoinedLive = pStatus === 'joined_live';

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-sky flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-ink/20 border-t-ink animate-spin" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-[100dvh] bg-sky flex flex-col items-center justify-center gap-4 px-4">
        <PixelPanel className="p-6 sm:p-8 text-center max-w-sm w-full">
          <p className="font-pixel text-[10px] sm:text-xs text-ink mb-4">Event not found.</p>
          <PixelButton variant="secondary" onClick={() => navigate('/public-room')}>
            ← Back to Events
          </PixelButton>
        </PixelPanel>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-sky relative overflow-x-hidden">
      <FloatingHearts count={6} />

      <div className="relative z-10 pt-12 sm:pt-14 md:pt-16 pb-10 sm:pb-14 px-4 sm:px-6 md:px-8">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-xl mx-auto"
        >
          {/* Back link */}
          <button
            onClick={() => navigate('/public-room')}
            className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink/50 hover:text-ink mb-4 sm:mb-5 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            ← All Events
          </button>

          {/* Event header */}
          <div className="bg-cloud border-4 border-ink shadow-neo mb-3 sm:mb-4">
            <div className={`border-b-4 border-ink px-3 sm:px-5 py-3 sm:py-4 flex items-start gap-3 ${isLive ? 'bg-grass/20' : isEnded ? 'bg-ink/5' : 'bg-sunny/40'}`}>
              <div className="flex-1 min-w-0">
                <h1 className="font-pixel text-[10px] sm:text-sm md:text-base text-ink leading-snug">
                  {event.title}
                </h1>
                {event.description && (
                  <p className="font-sans text-xs sm:text-sm text-ink/60 mt-1">
                    {event.description}
                  </p>
                )}
                <p className="font-sans text-[10px] sm:text-xs text-ink/50 mt-1">
                  {formatDate(event.scheduled_at)}
                  {event.duration_minutes ? ` · ${event.duration_minutes} min` : ''}
                </p>
              </div>
              <PixelBadge
                variant={isLive ? 'success' : isEnded ? 'default' : 'action'}
                className="flex-shrink-0"
              >
                {isLive ? '● LIVE' : isEnded ? 'ENDED' : 'SOON'}
              </PixelBadge>
            </div>

            {/* Live connection indicator */}
            <div className="px-3 sm:px-5 py-1.5 sm:py-2 border-b-4 border-ink/10 flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${connected ? 'bg-grass' : 'bg-alert/60'}`} />
              <span className="font-sans text-[9px] sm:text-[10px] text-ink/40">
                {connected ? 'Live updates connected' : 'Connecting to live updates…'}
              </span>
            </div>

            {/* My status */}
            {pStatus && (
              <div className="px-3 sm:px-5 py-2 sm:py-2.5 flex items-center gap-2">
                <span className="font-pixel text-[7px] sm:text-[8px] uppercase text-ink/40">Status:</span>
                <PixelBadge variant={isJoinedLive ? 'success' : 'action'}>
                  {statusLabel(pStatus)}
                </PixelBadge>
              </div>
            )}
          </div>

          {/* Timer */}
          <div className="mb-3 sm:mb-4">
            <TimerCard timer={timer} scheduledAt={event.scheduled_at} />
          </div>

          {/* Slot counters */}
          <div className="mb-3 sm:mb-4">
            <p className="font-pixel text-[8px] sm:text-[9px] uppercase tracking-widest text-ink/50 mb-2">
              Registered Slots
            </p>
            <p className="font-pixel text-[7px] sm:text-[8px] uppercase text-ink/50 mb-2">
              Joined: {joinedCount}
            </p>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <SlotCard
                label="Male"
                used={maleUsed}
                max={event.max_male_slots    ?? 0}
                available={Math.max(0, (event.max_male_slots ?? 0) - maleUsed)}
              />
              <SlotCard
                label="Female"
                used={femaleUsed}
                max={event.max_female_slots  ?? 0}
                available={Math.max(0, (event.max_female_slots ?? 0) - femaleUsed)}
              />
              <SlotCard
                label="Other"
                used={otherUsed}
                max={event.max_other_slots   ?? 0}
                available={Math.max(0, (event.max_other_slots ?? 0) - otherUsed)}
              />
            </div>
          </div>

          {/* Feedback messages */}
          <AnimatePresence>
            {error && (
              <motion.div
                key="err"
                initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-3 font-sans"
              >
                {error}
              </motion.div>
            )}
            {feedback && (
              <motion.div
                key="fb"
                initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="bg-grass/20 border-4 border-ink text-ink px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-3 font-sans"
              >
                {feedback}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 sm:gap-3 mb-4 sm:mb-5">
            {canWaitlist && (
              <PixelButton
                variant="primary"
                onClick={handleJoinWaitlist}
                disabled={acting}
                className="flex-1 sm:flex-none text-[9px] sm:text-[10px]"
              >
                {acting ? 'Adding...' : '+ Join Waitlist'}
              </PixelButton>
            )}
            {canJoinLive && (
              <PixelButton
                variant="action"
                onClick={handleJoinLive}
                disabled={acting}
                className="flex-1 sm:flex-none text-[9px] sm:text-[10px]"
              >
                {acting ? 'Joining...' : '→ Join Live Now'}
              </PixelButton>
            )}
            {isJoinedLive && (
              <PixelButton
                variant="danger"
                onClick={handleLeave}
                disabled={acting}
                className="text-[9px] sm:text-[10px]"
              >
                {acting ? 'Leaving...' : 'Leave Event'}
              </PixelButton>
            )}
            {isEnded && (
              <p className="font-sans text-xs sm:text-sm text-ink/50 self-center">
                This event has ended.
              </p>
            )}
          </div>

          {/* Live presence */}
          {isLive && <PresenceRow users={presence} />}

        </motion.div>
      </div>
    </div>
  );
}
