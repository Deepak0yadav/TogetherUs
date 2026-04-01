import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";

const DEFAULT_DURATION = 25 * 60;
const TIMER_MUSIC_SRC = "/audio/together-us-music.mp3";
const TIMES_UP_SOUND_SRC = "/audio/together-us-times-up-sound.mp3";
const PRESETS = [
  { label: "15 min", value: 15 * 60 },
  { label: "25 min", value: 25 * 60 },
  { label: "45 min", value: 45 * 60 },
  { label: "60 min", value: 60 * 60 },
];

const overlayStyle = {
  position: "fixed",
  top: 48,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 50,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "rgba(0,0,0,0.75)",
  backdropFilter: "blur(6px)",
};

const panelStyle = {
  width: "min(380px, calc(100vw - 24px))",
  textAlign: "center",
  maxHeight: "calc(100vh - 160px)",
  overflowY: "auto",
};

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function TimerRing({ remaining, total }) {
  const radius = 90;
  const circumference = 2 * Math.PI * radius;
  const progress = total > 0 ? remaining / total : 1;
  const offset = circumference * (1 - progress);

  return (
    <svg
      width={220}
      height={220}
      style={{ margin: "16px auto", display: "block" }}>
      <circle
        cx={110}
        cy={110}
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={8}
      />
      <circle
        cx={110}
        cy={110}
        r={radius}
        fill="none"
        stroke="#000000"
        strokeWidth={8}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 110 110)"
        style={{ transition: "stroke-dashoffset 0.4s ease" }}
      />
      <text
        x={110}
        y={105}
        textAnchor="middle"
        fill="#000000"
        fontSize={36}
        fontWeight={700}
        fontFamily="monospace">
        {formatTime(remaining)}
      </text>
      <text
        x={110}
        y={130}
        textAnchor="middle"
        fill="#6b7280"
        fontSize={12}>
        {total > 0 ? `of ${Math.round(total / 60)} min` : "ready"}
      </text>
    </svg>
  );
}

export default function FocusMode({
  socket,
  roomId,
  onClose,
  isFullscreen = false,
}) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [remaining, setRemaining] = useState(DEFAULT_DURATION);
  const [total, setTotal] = useState(DEFAULT_DURATION);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState(DEFAULT_DURATION);
  const [customMinutes, setCustomMinutes] = useState("25");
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

    if (audioCtxRef.current.state === "suspended") {
      try {
        await audioCtxRef.current.resume();
      } catch {
        setSoundReady(false);
        return false;
      }
    }

    const ready = audioCtxRef.current.state === "running";
    setSoundReady(ready);
    if (ready) setSoundBlockedHint(false);
    return ready;
  }

  function ensureTimesUpAudio() {
    if (timesUpAudioRef.current) return timesUpAudioRef.current;
    const audio = new Audio(TIMES_UP_SOUND_SRC);
    audio.preload = "auto";
    audio.addEventListener("canplaythrough", () =>
      setTimesUpSoundAvailable(true),
    );
    audio.addEventListener("error", () => setTimesUpSoundAvailable(false));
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
    audio.preload = "auto";
    audio.addEventListener("canplaythrough", () => setMusicAvailable(true));
    audio.addEventListener("error", () => setMusicAvailable(false));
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
    const unlock = () => {
      ensureAudioReady();
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchstart", unlock);

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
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
    socket.emit("focus:sync", null, (state) => {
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
      setRemaining(r);
      setTotal(t);
      setRunning(true);
      setStarted(true);
      setCompleted(false);
    };
    const onTick = ({ remaining: r }) => setRemaining(r);
    const onPause = ({ remaining: r }) => {
      setRemaining(r);
      setRunning(false);
    };
    const onResume = ({ remaining: r }) => {
      setRemaining(r);
      setRunning(true);
    };
    const onCancel = () => {
      setRunning(false);
      setStarted(false);
      setRemaining(selectedDuration);
      setTotal(selectedDuration);
      stopBackgroundMusic(true);
      stopTimesUpSound(true);
    };
    const onComplete = () => {
      setRunning(false);
      setStarted(false);
      setRemaining(0);
      setCompleted(true);
      stopBackgroundMusic(true);
      playCompletionRingtone();
      completedTimer.current = setTimeout(() => {
        stopTimesUpSound(true);
        setCompleted(false);
      }, 5000);
    };

    socket.on("focus:start", onStart);
    socket.on("focus:tick", onTick);
    socket.on("focus:pause", onPause);
    socket.on("focus:resume", onResume);
    socket.on("focus:cancel", onCancel);
    socket.on("focus:complete", onComplete);
    return () => {
      socket.off("focus:start", onStart);
      socket.off("focus:tick", onTick);
      socket.off("focus:pause", onPause);
      socket.off("focus:resume", onResume);
      socket.off("focus:cancel", onCancel);
      socket.off("focus:complete", onComplete);
      if (completedTimer.current) clearTimeout(completedTimer.current);
    };
  }, [socket, selectedDuration]);

  function handleStart() {
    socket?.emit("focus:start", { duration: selectedDuration });
  }
  function handlePause() {
    socket?.emit("focus:pause");
  }
  function handleResume() {
    socket?.emit("focus:resume");
  }
  function handleCancel() {
    socket?.emit("focus:cancel");
  }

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
    border: "none",
    borderRadius: 10,
    padding: "10px 24px",
    fontWeight: 600,
    cursor: "pointer",
    fontSize: 14,
    transition: "all 0.2s",
  };

  return (
    <div
      style={{ ...overlayStyle, top: isFullscreen ? 0 : 48 }}
      onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div
        className="feature-mobile-compact bg-cloud border-4 border-ink shadow-neo-lg px-6 pt-4 pb-6"
        style={panelStyle}>
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-pixel text-sm text-ink m-0">Focus Together</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsHelpOpen(true)}
              className="bg-cloud border-4 border-ink shadow-neo w-8 h-8 font-pixel text-ink text-[10px] cursor-pointer flex items-center justify-center hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
              aria-label="Open focus help"
              title="How to use focus timer">
              ?
            </button>
            <button
              onClick={onClose}
              className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
              ✕
            </button>
          </div>
        </div>

        {!soundReady && (
          <div className="mb-3">
            <button
              onClick={() => ensureAudioReady()}
              className="font-pixel text-[8px] uppercase border-2 border-ink bg-sky/30 text-ink px-3 py-2 cursor-pointer hover:bg-action hover:text-cloud transition-none">
              Enable Timer Sound
            </button>
          </div>
        )}

        {soundBlockedHint && (
          <div className="mb-3 border-2 border-ink bg-sunny/20 text-ink px-3 py-2 font-sans text-xs">
            Sound was blocked by browser. Click Enable Timer Sound once.
          </div>
        )}

        <div className="mb-3 flex justify-center">
          <button
            onClick={() => {
              setMusicEnabled((prev) => {
                const next = !prev;
                if (!next) stopBackgroundMusic(false);
                if (next && started && running) startBackgroundMusic();
                return next;
              });
            }}
            className={`font-pixel text-[8px] uppercase border-2 border-ink px-3 py-2 cursor-pointer transition-none ${
              musicEnabled
                ? "bg-action text-cloud shadow-neo-sm"
                : "bg-cloud text-ink/50"
            }`}>
            {musicEnabled ? "Timer Music: On" : "Timer Music: Off"}
          </button>
        </div>

        {!musicAvailable && (
          <div className="mb-3 border-2 border-alert bg-alert/10 text-alert font-sans text-xs px-3 py-2">
            Music file not found. Add your file at: {TIMER_MUSIC_SRC}
          </div>
        )}

        {!timesUpSoundAvailable && (
          <div className="mb-3 border-2 border-alert bg-alert/10 text-alert font-sans text-xs px-3 py-2">
            Timer end sound file not found. Add your file at:{" "}
            {TIMES_UP_SOUND_SRC}
          </div>
        )}

        {completed && (
          <div
            className="bg-grass/15 border-4 border-ink text-grass px-4 py-3 font-pixel text-[10px] mb-4"
            style={{ animation: "pulse 1.5s ease infinite" }}>
            Session complete! Great work together.
          </div>
        )}

        <TimerRing
          remaining={started ? remaining : selectedDuration}
          total={started ? total : selectedDuration}
        />

        {!started && !completed && (
          <div className="mb-5">
            <div className="flex gap-2 justify-center mb-3">
              {PRESETS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => {
                    setCustomMinutes(String(Math.round(p.value / 60)));
                    setSelectedDuration(p.value);
                    setRemaining(p.value);
                    setTotal(p.value);
                  }}
                  className={`font-pixel text-[8px] uppercase border-2 border-ink px-3 py-1 cursor-pointer transition-none ${
                    selectedDuration === p.value
                      ? "bg-sunny text-ink shadow-neo-sm"
                      : "bg-cloud text-ink/40 hover:bg-sky/20"
                  }`}>
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2 justify-center items-center">
              <input
                type="number"
                min={1}
                max={120}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                onBlur={applyCustomDuration}
                className="w-24 border-2 border-ink bg-cloud text-ink px-2 py-2 text-sm outline-none font-sans text-center"
              />
              <span className="text-ink/50 text-xs font-sans">minutes</span>
              <button
                onClick={applyCustomDuration}
                className="font-pixel text-[8px] uppercase border-2 border-ink bg-action text-cloud px-3 py-2 cursor-pointer hover:-translate-y-0.5 transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5">
                Set Custom
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-3 justify-center">
          {!started && !completed && (
            <button
              onClick={handleStart}
              className="font-pixel text-[10px] uppercase border-4 border-ink bg-action text-cloud px-6 py-3 cursor-pointer shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-none">
              Start Focus
            </button>
          )}
          {started && running && (
            <button
              onClick={handlePause}
              className="font-pixel text-[10px] uppercase border-4 border-ink bg-cloud text-ink px-6 py-3 cursor-pointer shadow-neo-sm hover:bg-sky/20 active:translate-y-0.5 active:shadow-none transition-none">
              Pause
            </button>
          )}
          {started && !running && (
            <button
              onClick={handleResume}
              className="font-pixel text-[10px] uppercase border-4 border-ink bg-action text-cloud px-6 py-3 cursor-pointer shadow-neo hover:-translate-y-1 active:translate-y-1 active:translate-x-1 active:shadow-none transition-none">
              Resume
            </button>
          )}
          {started && (
            <button
              onClick={handleCancel}
              className="font-pixel text-[10px] uppercase border-4 border-ink bg-alert/15 text-alert px-6 py-3 cursor-pointer shadow-neo-sm hover:bg-alert hover:text-cloud active:translate-y-0.5 active:shadow-none transition-none">
              Cancel
            </button>
          )}
        </div>

        <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.7; } }`}</style>
      </div>

      {isHelpOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(e) =>
              e.target === e.currentTarget && setIsHelpOpen(false)
            }>
            <div className="mobile-modal-panel max-w-2xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden md:max-h-[calc(100vh-120px)] md:overflow-y-auto">
              <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                <h3 className="font-pixel text-ink text-xs">How to use</h3>
                <button
                  onClick={() => setIsHelpOpen(false)}
                  className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  aria-label="Close focus help">
                  X
                </button>
              </div>

              <div className="px-4 py-4 space-y-3 bg-cloud font-sans text-ink text-sm leading-relaxed">
                <p>
                  1. If prompted, click <strong>Enable Timer Sound</strong> once
                  to allow browser audio.
                </p>
                <p>
                  2. Optional: toggle <strong>Timer Music: On</strong> /{" "}
                  <strong>Timer Music: Off</strong>.
                </p>
                <p>
                  3. Pick a preset (<strong>15 min</strong>,{" "}
                  <strong>25 min</strong>, <strong>45 min</strong>,{" "}
                  <strong>60 min</strong>) or enter your own value in the{" "}
                  <strong>minutes</strong> field and press{" "}
                  <strong>Set Custom</strong>.
                </p>
                <p>
                  4. Click <strong>Start Focus</strong> to begin the shared
                  timer.
                </p>
                <p>
                  5. During a session, use <strong>Pause</strong>,{" "}
                  <strong>Resume</strong>, or <strong>Cancel</strong>.
                </p>
                <p>
                  6. At completion, you will see{" "}
                  <strong>Session complete! Great work together.</strong>
                </p>
                <p>
                  7. If audio is blocked, follow the hint:{" "}
                  <strong>
                    Sound was blocked by browser. Click Enable Timer Sound once.
                  </strong>
                </p>
              </div>

              <div className="px-4 pb-4 pt-1 bg-cloud flex justify-end">
                <button
                  onClick={() => setIsHelpOpen(false)}
                  className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all">
                  Got it!
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
