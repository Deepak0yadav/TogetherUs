import { useEffect, useState, useRef } from 'react';

const DEFAULT_DURATION = 25 * 60;
const TIMER_MUSIC_SRC = '/audio/together-us-music.mp3';
const TIMES_UP_SOUND_SRC = '/audio/together-us-times-up-sound.mp3';
const PRESETS = [
  { label: '15 min', value: 15 * 60 },
  { label: '25 min', value: 25 * 60 },
  { label: '45 min', value: 45 * 60 },
  { label: '60 min', value: 60 * 60 },
];

const overlayStyle = {
  position: 'fixed', top: 48, left: 0, right: 0, bottom: 0,
  zIndex: 500, display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)',
};

const panelStyle = {
  background: '#16162a', borderRadius: 16, padding: 32, width: 380, textAlign: 'center',
  boxShadow: '0 12px 60px rgba(0,0,0,0.7)', border: '1px solid rgba(20,184,166,0.3)',
};

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function TimerRing({ remaining, total }) {
  const radius = 90;
  const circumference = 2 * Math.PI * radius;
  const progress = total > 0 ? remaining / total : 1;
  const offset = circumference * (1 - progress);

  return (
    <svg width={220} height={220} style={{ margin: '16px auto', display: 'block' }}>
      <circle cx={110} cy={110} r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={8} />
      <circle
        cx={110} cy={110} r={radius} fill="none"
        stroke="url(#focusGrad)" strokeWidth={8} strokeLinecap="round"
        strokeDasharray={circumference} strokeDashoffset={offset}
        transform="rotate(-90 110 110)"
        style={{ transition: 'stroke-dashoffset 0.4s ease' }}
      />
      <defs>
        <linearGradient id="focusGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#14b8a6" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <text x={110} y={105} textAnchor="middle" fill="#e8e8f0" fontSize={36} fontWeight={700} fontFamily="monospace">
        {formatTime(remaining)}
      </text>
      <text x={110} y={130} textAnchor="middle" fill="#6b7280" fontSize={12}>
        {total > 0 ? `of ${Math.round(total / 60)} min` : 'ready'}
      </text>
    </svg>
  );
}

export default function FocusMode({ socket, roomId, onClose }) {
  const [remaining, setRemaining] = useState(DEFAULT_DURATION);
  const [total, setTotal] = useState(DEFAULT_DURATION);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState(DEFAULT_DURATION);
  const [customMinutes, setCustomMinutes] = useState('25');
  const [soundReady, setSoundReady] = useState(false);
  const [soundBlockedHint, setSoundBlockedHint] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicAvailable, setMusicAvailable] = useState(true);
  const [timesUpSoundAvailable, setTimesUpSoundAvailable] = useState(true);
  const completedTimer = useRef(null);
  const audioCtxRef = useRef(null);
  const musicAudioRef = useRef(null);
  const timesUpAudioRef = useRef(null);

  async function ensureAudioReady() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new Ctx();
    }

    if (audioCtxRef.current.state === 'suspended') {
      try {
        await audioCtxRef.current.resume();
      } catch {
        setSoundReady(false);
        return false;
      }
    }

    const ready = audioCtxRef.current.state === 'running';
    setSoundReady(ready);
    if (ready) setSoundBlockedHint(false);
    return ready;
  }

  function ensureTimesUpAudio() {
    if (timesUpAudioRef.current) return timesUpAudioRef.current;
    const audio = new Audio(TIMES_UP_SOUND_SRC);
    audio.preload = 'auto';
    audio.addEventListener('canplaythrough', () => setTimesUpSoundAvailable(true));
    audio.addEventListener('error', () => setTimesUpSoundAvailable(false));
    timesUpAudioRef.current = audio;
    return audio;
  }

  function stopTimesUpSound(reset = false) {
    const audio = timesUpAudioRef.current;
    if (!audio) return;
    audio.pause();
    if (reset) audio.currentTime = 0;
  }

  async function playCompletionRingtone() {
    const ready = await ensureAudioReady();
    if (!ready) {
      setSoundBlockedHint(true);
      return;
    }

    const audio = ensureTimesUpAudio();
    try {
      stopTimesUpSound(true);
      await audio.play();
      setTimesUpSoundAvailable(true);
      setSoundBlockedHint(false);
    } catch {
      setSoundBlockedHint(true);
    }
  }

  function ensureMusicAudio() {
    if (musicAudioRef.current) return musicAudioRef.current;
    const audio = new Audio(TIMER_MUSIC_SRC);
    audio.loop = true;
    audio.volume = 0.25;
    audio.preload = 'auto';
    audio.addEventListener('canplaythrough', () => setMusicAvailable(true));
    audio.addEventListener('error', () => setMusicAvailable(false));
    musicAudioRef.current = audio;
    return audio;
  }

  async function startBackgroundMusic() {
    if (!musicEnabled) return;
    const ready = await ensureAudioReady();
    if (!ready) {
      setSoundBlockedHint(true);
      return;
    }

    const audio = ensureMusicAudio();
    try {
      audio.currentTime = audio.currentTime || 0;
      await audio.play();
      setMusicAvailable(true);
    } catch {
      setSoundBlockedHint(true);
    }
  }

  function stopBackgroundMusic(reset = false) {
    const audio = musicAudioRef.current;
    if (!audio) return;
    audio.pause();
    if (reset) audio.currentTime = 0;
  }

  useEffect(() => {
    const unlock = () => { ensureAudioReady(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock);

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
      stopBackgroundMusic(true);
      musicAudioRef.current = null;
      if (timesUpAudioRef.current) {
        stopTimesUpSound(true);
        timesUpAudioRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (started && running && musicEnabled) {
      startBackgroundMusic();
      return;
    }
    stopBackgroundMusic(false);
  }, [started, running, musicEnabled]);

  useEffect(() => {
    if (!socket) return;
    socket.emit('focus:sync', null, (state) => {
      if (state && state.remaining > 0) {
        setRemaining(state.remaining);
        setTotal(state.total);
        setRunning(state.running);
        setStarted(true);
      }
    });
  }, [socket]);

  useEffect(() => {
    if (!socket) return;
    const onStart = ({ remaining: r, total: t }) => {
      setRemaining(r); setTotal(t); setRunning(true); setStarted(true); setCompleted(false);
    };
    const onTick = ({ remaining: r }) => setRemaining(r);
    const onPause = ({ remaining: r }) => { setRemaining(r); setRunning(false); };
    const onResume = ({ remaining: r }) => { setRemaining(r); setRunning(true); };
    const onCancel = () => {
      setRunning(false);
      setStarted(false);
      setRemaining(selectedDuration);
      setTotal(selectedDuration);
      stopBackgroundMusic(true);
      stopTimesUpSound(true);
    };
    const onComplete = () => {
      setRunning(false); setStarted(false); setRemaining(0); setCompleted(true);
      stopBackgroundMusic(true);
      playCompletionRingtone();
      completedTimer.current = setTimeout(() => {
        stopTimesUpSound(true);
        setCompleted(false);
      }, 5000);
    };

    socket.on('focus:start', onStart);
    socket.on('focus:tick', onTick);
    socket.on('focus:pause', onPause);
    socket.on('focus:resume', onResume);
    socket.on('focus:cancel', onCancel);
    socket.on('focus:complete', onComplete);
    return () => {
      socket.off('focus:start', onStart);
      socket.off('focus:tick', onTick);
      socket.off('focus:pause', onPause);
      socket.off('focus:resume', onResume);
      socket.off('focus:cancel', onCancel);
      socket.off('focus:complete', onComplete);
      if (completedTimer.current) clearTimeout(completedTimer.current);
    };
  }, [socket, selectedDuration]);

  function handleStart() {
    socket?.emit('focus:start', { duration: selectedDuration });
  }
  function handlePause() { socket?.emit('focus:pause'); }
  function handleResume() { socket?.emit('focus:resume'); }
  function handleCancel() { socket?.emit('focus:cancel'); }

  function applyCustomDuration() {
    const parsed = Number(customMinutes);
    if (!Number.isFinite(parsed)) return;
    const minutes = Math.min(Math.max(Math.floor(parsed), 1), 120);
    const seconds = minutes * 60;
    setCustomMinutes(String(minutes));
    setSelectedDuration(seconds);
    setRemaining(seconds);
    setTotal(seconds);
  }

  const btnBase = {
    border: 'none', borderRadius: 10, padding: '10px 24px', fontWeight: 600,
    cursor: 'pointer', fontSize: 14, transition: 'all 0.2s',
  };

  return (
    <div style={overlayStyle} onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div style={panelStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <h3 style={{ color: '#e8e8f0', fontSize: 18, fontWeight: 700, margin: 0 }}>
            Focus Together
          </h3>
          <button onClick={onClose} style={{
            background: 'rgba(255,255,255,0.08)', border: 'none', color: '#9ca3af',
            borderRadius: 8, width: 32, height: 32, cursor: 'pointer', fontSize: 16,
          }}>✕</button>
        </div>

        {!soundReady && (
          <div style={{ marginBottom: 12 }}>
            <button
              onClick={() => ensureAudioReady()}
              style={{
                ...btnBase,
                padding: '8px 12px',
                fontSize: 12,
                background: 'rgba(56,189,248,0.16)',
                color: '#67e8f9',
                border: '1px solid rgba(56,189,248,0.4)',
              }}
            >
              Enable Timer Sound
            </button>
          </div>
        )}

        {soundBlockedHint && (
          <div style={{
            marginBottom: 12,
            borderRadius: 8,
            padding: '8px 10px',
            fontSize: 12,
            color: '#fbbf24',
            border: '1px solid rgba(245,158,11,0.35)',
            background: 'rgba(245,158,11,0.1)',
          }}>
            Sound was blocked by browser. Click Enable Timer Sound once.
          </div>
        )}

        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'center' }}>
          <button
            onClick={() => {
              setMusicEnabled((prev) => {
                const next = !prev;
                if (!next) stopBackgroundMusic(false);
                if (next && started && running) startBackgroundMusic();
                return next;
              });
            }}
            style={{
              ...btnBase,
              padding: '8px 12px',
              fontSize: 12,
              background: musicEnabled ? 'rgba(20,184,166,0.18)' : 'rgba(255,255,255,0.08)',
              color: musicEnabled ? '#5eead4' : '#9ca3af',
              border: `1px solid ${musicEnabled ? 'rgba(20,184,166,0.35)' : 'rgba(255,255,255,0.2)'}`,
            }}
          >
            {musicEnabled ? 'Timer Music: On' : 'Timer Music: Off'}
          </button>
        </div>

        {!musicAvailable && (
          <div style={{
            marginBottom: 12,
            borderRadius: 8,
            padding: '8px 10px',
            fontSize: 12,
            color: '#fca5a5',
            border: '1px solid rgba(239,68,68,0.35)',
            background: 'rgba(239,68,68,0.1)',
          }}>
            Music file not found. Add your file at: {TIMER_MUSIC_SRC}
          </div>
        )}

        {!timesUpSoundAvailable && (
          <div style={{
            marginBottom: 12,
            borderRadius: 8,
            padding: '8px 10px',
            fontSize: 12,
            color: '#fca5a5',
            border: '1px solid rgba(239,68,68,0.35)',
            background: 'rgba(239,68,68,0.1)',
          }}>
            Timer end sound file not found. Add your file at: {TIMES_UP_SOUND_SRC}
          </div>
        )}

        {completed && (
          <div style={{
            background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.4)',
            color: '#4ade80', borderRadius: 10, padding: '12px 16px', fontSize: 14,
            fontWeight: 600, marginBottom: 16, animation: 'pulse 1.5s ease infinite',
          }}>
            Session complete! Great work together.
          </div>
        )}

        <TimerRing remaining={started ? remaining : selectedDuration} total={started ? total : selectedDuration} />

        {!started && !completed && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 10 }}>
              {PRESETS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => {
                    setCustomMinutes(String(Math.round(p.value / 60)));
                    setSelectedDuration(p.value);
                    setRemaining(p.value);
                    setTotal(p.value);
                  }}
                  style={{
                    ...btnBase,
                    padding: '6px 14px',
                    fontSize: 12,
                    background: selectedDuration === p.value ? 'rgba(20,184,166,0.25)' : 'rgba(255,255,255,0.06)',
                    color: selectedDuration === p.value ? '#14b8a6' : '#9ca3af',
                    border: `1px solid ${selectedDuration === p.value ? 'rgba(20,184,166,0.4)' : 'rgba(255,255,255,0.1)'}`,
                  }}
                >{p.label}</button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }}>
              <input
                type="number"
                min={1}
                max={120}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                onBlur={applyCustomDuration}
                style={{
                  width: 96,
                  borderRadius: 8,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(255,255,255,0.06)',
                  color: '#e8e8f0',
                  padding: '8px 10px',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              <span style={{ color: '#9ca3af', fontSize: 12 }}>minutes</span>
              <button
                onClick={applyCustomDuration}
                style={{
                  ...btnBase,
                  padding: '8px 12px',
                  fontSize: 12,
                  background: 'rgba(20,184,166,0.18)',
                  color: '#5eead4',
                  border: '1px solid rgba(20,184,166,0.35)',
                }}
              >
                Set Custom
              </button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          {!started && !completed && (
            <button onClick={handleStart} style={{ ...btnBase, background: '#14b8a6', color: '#fff' }}>
              Start Focus
            </button>
          )}
          {started && running && (
            <button onClick={handlePause} style={{ ...btnBase, background: 'rgba(255,255,255,0.1)', color: '#e8e8f0' }}>
              Pause
            </button>
          )}
          {started && !running && (
            <button onClick={handleResume} style={{ ...btnBase, background: '#14b8a6', color: '#fff' }}>
              Resume
            </button>
          )}
          {started && (
            <button onClick={handleCancel} style={{ ...btnBase, background: 'rgba(239,68,68,0.15)', color: '#f87171' }}>
              Cancel
            </button>
          )}
        </div>

        <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.7; } }`}</style>
      </div>
    </div>
  );
}
