import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuthStore } from '../store/authStore';
import { SOCKET_ORIGIN } from '../lib/runtimeConfig';
import { getTrialRoomState } from '../api/client';
import { getProfileAvatarSrc, getProfileInitial } from '../lib/profileAvatar';
import GardenVideoCall from '../components/GardenVideoCall';
import ChatPanel from '../components/ChatPanel';
import { MessageSquare, X } from 'lucide-react';

const TRIAL_DURATION_MS = 30 * 60 * 1000;
const STAY_LONGER_THRESHOLD_MS = 2 * 60 * 1000;

const ICEBREAKERS = {
  Music: ['lo-fi beats playlist', 'share a song that defines you right now'],
  Movies: ['what movie would you show someone to explain your personality?', 'pick a movie to watch together'],
  Gaming: ['name a game you want to play co-op', 'what was the first game that hooked you?'],
  Books: ['last book that genuinely moved you?', 'if you could live in a fictional world, which one?'],
  default: ['what\'s one thing that made you smile today?', 'if you could teleport anywhere right now, where?'],
};

function getIcebreaker(interests = []) {
  for (const interest of interests) {
    if (ICEBREAKERS[interest]) {
      const prompts = ICEBREAKERS[interest];
      return prompts[Math.floor(Math.random() * prompts.length)];
    }
  }
  const defaults = ICEBREAKERS.default;
  return defaults[Math.floor(Math.random() * defaults.length)];
}

function formatTime(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60).toString().padStart(2, '0');
  const s = (totalSec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function TrialRoom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);

  const socketRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [partnerProfile, setPartnerProfile] = useState(null);
  const [partnerUserId, setPartnerUserId] = useState(null);
  const [myProfile, setMyProfile] = useState(null);

  const [remainingMs, setRemainingMs] = useState(TRIAL_DURATION_MS);
  const [startedAt, setStartedAt] = useState(null);
  const timerRef = useRef(null);

  const [chatOpen, setChatOpen] = useState(false);
  const [partnerLeft, setPartnerLeft] = useState(false);
  const [connected, setConnected] = useState(false);

  // Stay longer state
  const [iStayLonger, setIStayLonger] = useState(false);
  const [partnerWantsStay, setPartnerWantsStay] = useState(false);
  const [bothConnected, setBothConnected] = useState(false);

  const [icebreaker, setIcebreaker] = useState('');
  const [icebreakerDismissed, setIcebreakerDismissed] = useState(false);

  // Create socket once
  useEffect(() => {
    if (!token) return;
    const socket = io(SOCKET_ORIGIN || window.location.origin, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket'],
    });
    socketRef.current = socket;
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('trial:partner_joined', ({ profile }) => {
      setBothConnected(true);
      if (profile) setPartnerProfile(profile);
    });

    socket.on('trial:partner_left', () => {
      setPartnerLeft(true);
      if (timerRef.current) clearInterval(timerRef.current);
    });

    socket.on('trial:partner_wants_to_stay', () => {
      setPartnerWantsStay(true);
    });

    socket.on('trial:connected', ({ roomId: newRoomId }) => {
      if (timerRef.current) clearInterval(timerRef.current);
      navigate(`/home?newRoom=${newRoomId}&chapter=1`, { replace: true });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token]);

  // Load room state from REST, then emit trial:join
  useEffect(() => {
    if (!socketRef.current || !token) return;

    getTrialRoomState(roomId)
      .then((data) => {
        const room = data.room;
        if (!room) { setError('Room not found.'); return; }

        const partnerUserId = room.fromUserId === user?.id ? room.toUserId : room.fromUserId;
        if (room.partnerProfile || data.partnerProfile) setPartnerProfile(room.partnerProfile || data.partnerProfile);
        if (room.myProfile || data.myProfile) setMyProfile(room.myProfile || data.myProfile);

        const sharedInterests = room.fromProfile?.interests || [];
        setIcebreaker(getIcebreaker(sharedInterests));

        // Emit join via socket
        socketRef.current.emit('trial:join', { roomId }, (res) => {
          if (res?.error) { setError(res.error); setLoading(false); return; }

          const sa = res.startedAt || Date.now();
          setStartedAt(sa);
          const rem = res.remainingMs ?? TRIAL_DURATION_MS;
          setRemainingMs(rem);

          if (res.partnerProfile) setPartnerProfile(res.partnerProfile);
          if (res.myProfile) setMyProfile(res.myProfile);

          // Derive partner userId from room data for ChatPanel E2EE
          const room2 = res.room || {};
          const puid = room2.fromUserId === user?.id ? room2.toUserId : room2.fromUserId;
          if (puid) setPartnerUserId(puid);

          // Start countdown
          timerRef.current = setInterval(() => {
            setRemainingMs((prev) => {
              const next = Math.max(0, prev - 1000);
              if (next === 0) {
                clearInterval(timerRef.current);
                setPartnerLeft(true);
              }
              return next;
            });
          }, 1000);

          setLoading(false);
        });
      })
      .catch((err) => {
        setError(err.message || 'Could not load trial room.');
        setLoading(false);
      });

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [roomId, token]);

  const handleStayLonger = useCallback(() => {
    setIStayLonger(true);
    socketRef.current?.emit('trial:stay_longer', { roomId }, () => {});
  }, [roomId]);

  const handleLeave = useCallback(() => {
    socketRef.current?.emit('trial:leave', { roomId });
    navigate(-1);
  }, [roomId, navigate]);

  const showStayLongerBtn = remainingMs <= STAY_LONGER_THRESHOLD_MS && remainingMs > 0 && !iStayLonger;
  const isLowTime = remainingMs <= STAY_LONGER_THRESHOLD_MS;

  if (loading) {
    return (
      <div className="w-screen h-screen bg-[#1a1a2e] flex flex-col items-center justify-center gap-4">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-pink-400 animate-spin" />
        <p className="text-white/40 text-sm font-mono">Entering the garden...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-screen h-screen bg-[#1a1a2e] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-white/60 text-sm">{error}</p>
        <button onClick={() => navigate(-1)} className="text-pink-400 text-sm underline">Go back</button>
      </div>
    );
  }

  // Partner left screen
  if (partnerLeft) {
    return (
      <div className="w-screen h-screen bg-[#1a1a2e] flex flex-col items-center justify-center gap-6 p-8 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <p className="text-5xl">🍂</p>
          <h2 className="text-white/80 text-xl font-semibold">They wandered off</h2>
          <p className="text-white/40 text-sm max-w-xs">
            The garden is quiet again. Maybe next time the timing will be right.
          </p>
          <button
            onClick={() => navigate('/lobby')}
            className="mt-4 px-6 py-2.5 rounded-xl text-sm font-medium text-white"
            style={{ background: 'linear-gradient(135deg, #ff6b9d, #9b59b6)' }}
          >
            Back to Lobby
          </button>
        </motion.div>
      </div>
    );
  }

  const partnerAvatarSrc = getProfileAvatarSrc(partnerProfile);

  return (
    <div className="w-screen h-screen bg-[#0a1628] flex flex-col overflow-hidden relative">

      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2.5 shrink-0 z-20"
           style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(8px)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {/* Partner info */}
        <div className="flex items-center gap-2.5">
          {partnerAvatarSrc ? (
            <img src={partnerAvatarSrc} alt="" className="w-8 h-8 rounded-full object-cover" />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111] font-pixel text-[8px] uppercase text-white">
              {getProfileInitial(partnerProfile)}
            </div>
          )}
          <div>
            <p className="text-white text-sm font-semibold leading-none">
              {partnerProfile?.display_name || 'Your match'}
            </p>
            {partnerProfile?.city_region && (
              <p className="text-white/40 text-xs mt-0.5">{partnerProfile.city_region}</p>
            )}
          </div>
          {partnerWantsStay && !iStayLonger && (
            <span className="text-xs text-pink-400 font-medium ml-1 animate-pulse">wants to stay ✨</span>
          )}
        </div>

        {/* Timer */}
        <div className={`font-mono text-base font-bold tabular-nums transition-colors ${isLowTime ? 'text-pink-400' : 'text-white/70'}`}>
          {formatTime(remainingMs)}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setChatOpen((o) => !o)}
            className="p-2 rounded-lg text-white/50 hover:text-white transition-colors"
            style={{ background: chatOpen ? 'rgba(255,255,255,0.12)' : 'transparent' }}
          >
            <MessageSquare size={18} />
          </button>
          <button
            onClick={handleLeave}
            className="p-2 rounded-lg text-white/50 hover:text-red-400 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Main area: video + optional chat */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        <div className={`relative flex-1 min-w-0 transition-all duration-300 ${chatOpen ? 'mr-0' : ''}`}>
          {socketRef.current && (
            <GardenVideoCall
              socket={socketRef.current}
              roomId={`trial:${roomId}`}
              onClose={handleLeave}
              myName={myProfile?.display_name || user?.name || 'You'}
              partnerName={partnerProfile?.display_name || 'Partner'}
            />
          )}
        </div>

        <AnimatePresence>
          {chatOpen && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 320, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="shrink-0 overflow-hidden border-l border-white/10"
              style={{ background: '#0f1520' }}
            >
              <ChatPanel
                socket={socketRef.current}
                roomId={`trial:${roomId}`}
                userName={user?.name || 'You'}
                peerUserId={partnerUserId}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Icebreaker banner */}
      <AnimatePresence>
        {!icebreakerDismissed && icebreaker && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 max-w-sm w-[90%]"
          >
            <div
              className="relative rounded-xl px-4 py-3 shadow-xl"
              style={{ background: 'rgba(26,26,46,0.95)', border: '1px solid rgba(255,107,157,0.25)' }}
            >
              <button
                onClick={() => setIcebreakerDismissed(true)}
                className="absolute top-2 right-2 text-white/30 hover:text-white/60"
              >
                <X size={12} />
              </button>
              <p className="text-pink-400 text-[10px] uppercase tracking-widest mb-1">Icebreaker ✨</p>
              <p className="text-white/80 text-sm">{icebreaker}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stay longer button */}
      <AnimatePresence>
        {showStayLongerBtn && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30"
          >
            <button
              onClick={handleStayLonger}
              className="px-8 py-3 rounded-2xl text-white font-bold text-base shadow-2xl"
              style={{ background: 'linear-gradient(135deg, #ff6b9d, #9b59b6)', boxShadow: '0 0 30px rgba(255,107,157,0.4)' }}
            >
              Stay Longer? ✨
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Waiting for partner to stay */}
      <AnimatePresence>
        {iStayLonger && !partnerWantsStay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 text-center"
          >
            <p className="text-white/50 text-sm">Waiting for them to decide...</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
