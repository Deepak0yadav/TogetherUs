import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  checkPublicRoomEligibility,
  getMyPublicProfile,
  listPublicEvents,
  joinPublicEventWaitlist,
  joinPublicEventLive,
  leavePublicEvent,
  getMyPublicEventParticipation,
} from '../api/client';
import { useAuthStore } from '../store/authStore';
import {
  PixelButton,
  PixelPanel,
} from '../components/PixelUIComponents';
import PublicProfileStepper from '../components/PublicProfileStepper';
import FloatingHearts from '../components/FloatingHearts';

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRemaining(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0)
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getEventTimerMeta(event, nowMs = Date.now()) {
  const now = nowMs;
  const scheduledAt = event?.scheduled_at
    ? new Date(event.scheduled_at).getTime()
    : null;
  const durationMins = Number(event?.duration_minutes ?? 60);
  const liveAt = event?.live_at ? new Date(event.live_at).getTime() : null;

  if (event?.status === "live") {
    const start = liveAt || scheduledAt || now;
    const remaining = Math.max(
      0,
      Math.floor((start + durationMins * 60 * 1000 - now) / 1000),
    );
    return { label: "Live ends in", value: formatRemaining(remaining) };
  }

  if (event?.status === "scheduled" && scheduledAt) {
    const remaining = Math.max(0, Math.floor((scheduledAt - now) / 1000));
    return { label: "Starts in", value: formatRemaining(remaining) };
  }

  return null;
}

function cloneSlotMap(slotMap = {}) {
  return {
    male: Number(slotMap?.male ?? 0),
    female: Number(slotMap?.female ?? 0),
    other: Number(slotMap?.other ?? 0),
  };
}

function normalizeParticipantGender(participant) {
  const raw = String(
    participant?.gender_at_join ??
      participant?.gender ??
      participant?.slot_gender ??
      "",
  ).toLowerCase();

  if (raw === "male" || raw === "female") return raw;
  return "other";
}

function applyParticipantToEvent(event, participant, previousStatus = null) {
  if (!event || !participant) return event;

  const nextStatus = participant.status ?? null;
  const genderKey = normalizeParticipantGender(participant);
  const countedStatuses = new Set(["waitlisted", "confirmed", "joined_live"]);
  const nextRegistered = cloneSlotMap(
    event.registered_slots ?? event.used_slots,
  );

  if (previousStatus && countedStatuses.has(previousStatus)) {
    nextRegistered[genderKey] = Math.max(0, nextRegistered[genderKey] - 1);
  }

  if (nextStatus && countedStatuses.has(nextStatus)) {
    nextRegistered[genderKey] += 1;
  }

  const maxSlots = {
    male: Number(event.max_male_slots ?? 0),
    female: Number(event.max_female_slots ?? 0),
    other: Number(event.max_other_slots ?? 0),
  };

  const nextAvailable = {
    male: Math.max(0, maxSlots.male - nextRegistered.male),
    female: Math.max(0, maxSlots.female - nextRegistered.female),
    other: Math.max(0, maxSlots.other - nextRegistered.other),
  };

  return {
    ...event,
    registered_slots: nextRegistered,
    available_slots: nextAvailable,
    waitlist_count: Math.max(
      0,
      Number(event.waitlist_count ?? 0) +
        (nextStatus === "waitlisted" ? 1 : 0) -
        (previousStatus === "waitlisted" ? 1 : 0),
    ),
  };
}

function getEventTheme(event) {
  const themes = [
    {
      from: "#FCD34D",
      to: "#F59E0B",
      accent: "#1F2937",
      chip: "#FDE68A",
      glow: "rgba(255, 209, 43, 0.38)",
    },
    {
      from: "#86EFAC",
      to: "#22C55E",
      accent: "#052E16",
      chip: "#DCFCE7",
      glow: "rgba(74, 222, 128, 0.34)",
    },
    {
      from: "#7DD3FC",
      to: "#0EA5E9",
      accent: "#082F49",
      chip: "#E0F2FE",
      glow: "rgba(59, 130, 246, 0.34)",
    },
    {
      from: "#F9A8D4",
      to: "#EC4899",
      accent: "#500724",
      chip: "#FCE7F3",
      glow: "rgba(236, 72, 153, 0.32)",
    },
  ];
  const seed = String(event?.id || event?.title || "");
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash += seed.charCodeAt(i);
  return themes[hash % themes.length];
}

function getEventVisual(event) {
  return "/live_event_poster.png";
}

function SlotRow({ label, used = 0, max = 0 }) {
  const available = Math.max(0, max - used);
  const full = available === 0;
  return (
    <div className="grid grid-cols-[72px_1fr_auto] items-center gap-3 sm:grid-cols-[88px_1fr_auto] sm:gap-4">
      <div className="min-w-0">
        <p className="font-pixel text-[10px] sm:text-xs uppercase text-ink">
          {label}
        </p>
      </div>
      <div className="min-w-0">
        <p className="font-sans text-sm sm:text-base text-ink/70">
          {used} / {max} registered
        </p>
      </div>
      <div className="text-right">
        <p
          className={`font-pixel text-[11px] sm:text-sm ${full ? "text-alert" : "text-ink"}`}>
          {available}
        </p>
        <p className="font-sans text-[11px] sm:text-xs text-ink/55">
          {full ? "full" : "left"}
        </p>
      </div>
    </div>
  );
}

function EventCard({ event, participationStatus, onAction, acting, isGuest }) {
  const isLive = event.status === 'live';
  const isEnded = event.status === 'ended' || event.status === 'cancelled';
  const used = event.registered_slots ?? event.used_slots ?? {};
  const myActing = acting === event.id;
  const occupiedCount =
    (used.male ?? 0) + (used.female ?? 0) + (used.other ?? 0);
  const joinedCount = Number(
    event.joined_count ?? Number(event.waitlist_count ?? 0) + occupiedCount,
  );
  const timerMeta = getEventTimerMeta(event, nowMs);

  const canWaitlist = event.status === "scheduled" && !participationStatus;
  const canJoinLive =
    isLive &&
    !["joined_live", "left_live", "no_show"].includes(
      participationStatus ?? "",
    );
  const canLeave = participationStatus === "joined_live";
  const theme = getEventTheme(event);
  const eventVisual = getEventVisual(event);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="w-full overflow-hidden bg-cloud border-4 border-ink shadow-neo max-w-[980px] mx-auto">
      <div
        className="relative border-b-4 border-ink overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${theme.from}, ${theme.to})`,
        }}>
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            background:
              "repeating-linear-gradient(45deg, rgba(255,255,255,0.35) 0px, rgba(255,255,255,0.35) 8px, transparent 8px, transparent 16px)",
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ boxShadow: `inset 0 0 0 2px ${theme.glow}` }}
        />

        <div className="relative h-[200px] sm:h-[230px] md:h-[260px] overflow-hidden">
          <img
            src={eventVisual}
            alt={`${event.title} event visual`}
            className="block h-full w-full object-cover object-center"
          />
          <div className="absolute inset-x-0 top-0 flex justify-end p-3">
            {timerMeta ? (
              <span className="font-pixel text-[9px] sm:text-[10px] uppercase border-2 border-cloud bg-cloud/90 px-2 py-1 text-ink">
                {timerMeta.label}: {timerMeta.value}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div
        className="px-4 sm:px-5 py-3 h-[98px] sm:h-[108px] flex flex-col justify-between"
        style={{ color: theme.accent }}>
        <h3 className="font-pixel text-[14px] sm:text-base md:text-[1.25rem] leading-snug line-clamp-2">
          {event.title}
        </h3>

        <div className="mt-2 flex flex-wrap gap-2">
          <span className="font-pixel text-[10px] sm:text-xs uppercase border-2 border-ink px-2 py-1 bg-cloud text-ink">
            {formatDate(event.scheduled_at)}
          </span>
          <span className="font-pixel text-[10px] sm:text-xs uppercase border-2 border-ink px-2 py-1 bg-cloud text-ink">
            {event.duration_minutes ?? 60} min
          </span>
        </div>
      </div>

      <div className="px-4 sm:px-5 py-3 h-[168px] sm:h-[176px]">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="font-pixel text-[10px] sm:text-xs uppercase text-ink/60">
            Registered by slot
          </span>
        </div>

        <div className="grid gap-3">
          <SlotRow
            label="Male"
            used={used.male ?? 0}
            max={event.max_male_slots ?? 0}
          />
          <SlotRow
            label="Female"
            used={used.female ?? 0}
            max={event.max_female_slots ?? 0}
          />
          <SlotRow
            label="Other"
            used={used.other ?? 0}
            max={event.max_other_slots ?? 0}
          />
        </div>
      </div>

      <div className="px-4 sm:px-5 py-3 min-h-[64px] flex items-center gap-3">
        {canJoinLive ? (
          <PixelButton
            variant="action"
            className="flex-1 text-xs sm:text-sm py-2.5 sm:py-3"
            onClick={() => onAction(event, "live")}
            disabled={myActing}>
            {myActing ? "Joining..." : "Join Event"}
          </PixelButton>
        ) : canLeave ? (
          <PixelButton
            variant="danger"
            className="flex-1 text-xs sm:text-sm py-2.5 sm:py-3"
            onClick={() => onAction(event, "leave")}
            disabled={myActing}>
            {myActing ? "Leaving..." : "Leave Event"}
          </PixelButton>
        ) : canWaitlist ? (
          <PixelButton
            variant="primary"
            className="flex-1 text-xs sm:text-sm py-2.5 sm:py-3"
            onClick={() => onAction(event, 'waitlist')}
            disabled={myActing}
          >
            {myActing ? 'Joining...' : isGuest ? 'Register' : '+ Join'}
          </PixelButton>
        ) : (
          <p className="font-pixel text-[10px] sm:text-xs uppercase text-ink/50">
            {isEnded ? "Event ended" : "Registered"}
          </p>
        )}
      </div>
    </motion.div>
  );
}

export default function PublicRoom() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const location = useLocation();
  const [checking, setChecking]           = useState(true);
  const [eligible, setEligible]           = useState(false);
  const [showStepper, setShowStepper]     = useState(false);
  const [initialProfile, setInitialProfile] = useState(null);

  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [acting, setActing] = useState(null);
  const [participations, setParticipations] = useState({});
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const loadingEventsRef = useRef(false);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    (async () => {
      if (!user) {
        setChecking(false);
        return;
      }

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
        setError(
          "Could not verify your profile. Please refresh and try again.",
        );
      } finally {
        setChecking(false);
      }
    })();
  }, [user]);

  const loadEvents = useCallback(async ({ silent = false } = {}) => {
    if (loadingEventsRef.current) return;
    loadingEventsRef.current = true;
    if (!silent) {
      setLoadingEvents(true);
      setError("");
    }
    try {
      const [liveRes, upcomingRes] = await Promise.all([
        listPublicEvents({ status: "live", limit: 10 }),
        listPublicEvents({ status: "scheduled", limit: 20 }),
      ]);
      const mergedEvents = [
        ...(liveRes.events ?? []),
        ...(upcomingRes.events ?? []),
      ];
      setEvents(mergedEvents);

      if (user) {
        const participationPairs = await Promise.all(
          mergedEvents.map(async (event) => {
            try {
              const res = await getMyPublicEventParticipation(event.id);
              return [event.id, res?.participant?.status ?? null];
            } catch {
              return [event.id, null];
            }
          })
        );
        setParticipations(Object.fromEntries(participationPairs));
      } else {
        setParticipations({});
      }
    } catch {
      if (!silent) {
        setError("Failed to load events. Please try refreshing.");
      }
    } finally {
      loadingEventsRef.current = false;
      if (!silent) setLoadingEvents(false);
    }
  }, [user]);

  useEffect(() => {
    if (user && !eligible) return;

    loadEvents();

    const intervalId = setInterval(() => {
      loadEvents({ silent: true });
    }, 4000);

    const onFocus = () => loadEvents({ silent: true });
    window.addEventListener("focus", onFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
    };
  }, [eligible, loadEvents, user]);

  async function handleAction(event, mode) {
    if (!user) {
      navigate('/login', {
        replace: true,
        state: { from: `${location.pathname}${location.search}${location.hash}` },
      });
      return;
    }

    setError('');
    setFeedback('');
    setActing(event.id);
    const previousStatus = participations[event.id] ?? null;
    try {
      if (mode === "waitlist") {
        const res = await joinPublicEventWaitlist(event.id);
        setFeedback(
          res.created
            ? `You're registered for "${event.title}".`
            : `You're already registered for "${event.title}".`,
        );

        if (res?.participant) {
          setParticipations((prev) => ({
            ...prev,
            [event.id]: res.participant.status ?? prev[event.id] ?? null,
          }));
          setEvents((prev) =>
            prev.map((ev) =>
              ev.id === event.id
                ? applyParticipantToEvent(ev, res.participant, previousStatus)
                : ev,
            ),
          );
        }
      } else if (mode === "live") {
        const res = await joinPublicEventLive(event.id);
        setFeedback(`You joined "${event.title}" live.`);

        if (res?.participant) {
          setParticipations((prev) => ({
            ...prev,
            [event.id]: res.participant.status ?? prev[event.id] ?? null,
          }));
          setEvents((prev) =>
            prev.map((ev) =>
              ev.id === event.id
                ? applyParticipantToEvent(ev, res.participant, previousStatus)
                : ev,
            ),
          );
        }
      } else if (mode === "leave") {
        const res = await leavePublicEvent(event.id);
        setFeedback(`You left "${event.title}".`);

        if (res?.participant) {
          setParticipations((prev) => ({
            ...prev,
            [event.id]: res.participant.status ?? prev[event.id] ?? null,
          }));
          setEvents((prev) =>
            prev.map((ev) =>
              ev.id === event.id
                ? applyParticipantToEvent(ev, res.participant, previousStatus)
                : ev,
            ),
          );
        }
      }

      const participationRes = await getMyPublicEventParticipation(event.id);
      setParticipations((prev) => ({
        ...prev,
        [event.id]: participationRes?.participant?.status ?? null,
      }));
      await loadEvents({ silent: true });
    } catch (err) {
      if (err.response?.code === "PROFILE_INCOMPLETE") {
        setShowStepper(true);
      } else {
        setError(err.message || "Action failed. Please try again.");
      }
    } finally {
      setActing(null);
    }
  }

  function handleProfileComplete() {
    setShowStepper(false);
    setEligible(true);
  }

  const canBrowseEvents = !user || eligible;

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
      <div className="relative z-10 pt-14 sm:pt-16 md:pt-20 pb-12 sm:pb-16 px-4 sm:px-8 md:px-10">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-6xl mx-auto">
          {/* Page header */}
          <div className="mb-7 sm:mb-8">
            <h1 className="font-pixel text-2xl sm:text-3xl md:text-4xl text-ink leading-snug">
              Events
            </h1>
            <p className="font-pixel text-[10px] sm:text-xs text-ink/70 mt-2 leading-relaxed">
              Explore live and upcoming events. Register to join instantly.
            </p>
            <p className="font-sans text-sm sm:text-base text-ink/65 mt-2 max-w-3xl">
              Our live events are carefully curated, time-bound experiences with
              limited access to ensure meaningful participation. Reserve your
              seat in advance, join at launch, and engage in structured,
              real-time sessions with like-minded participants. Whether you are
              here to connect, discover new communities, or enjoy high-quality
              social experiences, each event is designed to deliver clear value
              in every minute.
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-4 font-sans">
              {error}
            </div>
          )}

          {!user && (
            <div className="bg-cloud border-4 border-ink text-ink px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-4 font-sans">
              Browse events freely. You will only be asked to log in when you register for one.
            </div>
          )}

          {/* Success feedback */}
          {feedback && (
            <div className="bg-grass/20 border-4 border-ink text-ink px-3 py-2 text-[11px] sm:px-4 sm:py-3 sm:text-sm mb-4 font-sans">
              {feedback}
            </div>
          )}

          {canBrowseEvents && (
            <>
              {/* Toolbar */}
              <div className="flex items-center mb-5 sm:mb-6">
                <span className="font-pixel text-[10px] sm:text-xs uppercase tracking-widest text-ink/60">
                  {events.length} Event{events.length !== 1 ? "s" : ""}
                </span>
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
                  <p className="font-pixel text-[8px] sm:text-[9px] text-ink/40 leading-relaxed">
                    Check back soon — events are added regularly!
                  </p>
                </PixelPanel>
              ) : (
                <div className="grid gap-5 sm:gap-6">
                  {events.map((ev) => (
                    <EventCard
                      key={ev.id}
                      event={ev}
                      participationStatus={participations[ev.id] ?? null}
                      onAction={handleAction}
                      acting={acting}
                      isGuest={!user}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {/* Mobile hint */}
          {user && !eligible && !showStepper && (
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
