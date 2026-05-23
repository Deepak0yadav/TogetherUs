import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Music2, Pause, Play } from 'lucide-react';

const FADE_IN_DURATION_MS = 420;
const VINYL_ANIMATION_SECONDS = 2.4;
const WAVE_BAR_DELAYS = [0, 0.08, 0.16, 0.24, 0.32];

function toSafeText(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

export default function ProfileAnthemMiniPlayer({
  track,
  onChange,
  onRemove,
  onError,
  autoPlaySeed = 0,
  showActions = true,
  showWave = true,
  className = '',
}) {
  const audioRef = useRef(null);
  const fadeFrameRef = useRef(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const title = useMemo(() => toSafeText(track?.title, 'Selected Anthem'), [track?.title]);
  const artist = useMemo(() => toSafeText(track?.artist, 'Unknown artist'), [track?.artist]);
  const artwork = useMemo(() => toSafeText(track?.artwork, ''), [track?.artwork]);
  const previewUrl = useMemo(() => toSafeText(track?.previewUrl, ''), [track?.previewUrl]);
  const canPlay = Boolean(previewUrl);

  function stopFadeAnimation() {
    if (fadeFrameRef.current) {
      cancelAnimationFrame(fadeFrameRef.current);
      fadeFrameRef.current = 0;
    }
  }

  function pausePlayback({ reset = false } = {}) {
    const audio = audioRef.current;
    stopFadeAnimation();
    if (!audio) return;
    audio.pause();
    audio.volume = 1;
    if (reset) audio.currentTime = 0;
    setIsPlaying(false);
  }

  async function playWithFadeIn() {
    const audio = audioRef.current;
    if (!audio || !canPlay) return;
    stopFadeAnimation();
    audio.muted = false;
    audio.volume = 0;
    try {
      await audio.play();
      setIsPlaying(true);
      const startTime = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - startTime) / FADE_IN_DURATION_MS);
        audio.volume = progress;
        if (progress < 1) {
          fadeFrameRef.current = requestAnimationFrame(tick);
          return;
        }
        fadeFrameRef.current = 0;
      };
      fadeFrameRef.current = requestAnimationFrame(tick);
    } catch {
      audio.volume = 1;
      setIsPlaying(false);
      onError?.('Could not play anthem preview right now.');
    }
  }

  function handleTogglePlayback() {
    if (!canPlay) {
      onError?.('This anthem preview is unavailable right now.');
      return;
    }
    if (isPlaying) {
      pausePlayback();
      return;
    }
    playWithFadeIn();
  }

  useEffect(() => {
    pausePlayback({ reset: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewUrl]);

  useEffect(() => {
    if (!canPlay || !autoPlaySeed) return;
    playWithFadeIn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlaySeed, canPlay]);

  useEffect(() => {
    const handlePageHide = () => pausePlayback();
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      pausePlayback({ reset: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`mt-1 grid w-full min-w-0 max-w-full gap-2 overflow-hidden border-4 border-black bg-[#FFF9E6] p-3 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] ${className}`}>
      <div className="flex min-w-0 items-center gap-3">
        {artwork ? (
          <div
            className={`relative h-16 w-16 shrink-0 rounded-full border-4 border-black bg-black p-1 ${
              isPlaying && canPlay ? 'animate-spin' : ''
            }`}
            style={{ animationDuration: `${VINYL_ANIMATION_SECONDS}s` }}
          >
            <div className="h-full w-full overflow-hidden rounded-full border-4 border-black bg-[#FFE8A3]">
              <img
                src={artwork}
                alt=""
                className="h-full w-full object-cover"
              />
            </div>
            <div className="pointer-events-none absolute inset-[22px] rounded-full border-4 border-black bg-[#FFF9E6]" />
          </div>
        ) : (
          <div
            className={`relative h-16 w-16 shrink-0 rounded-full border-4 border-black bg-[#FFD12B] ${
              isPlaying && canPlay ? 'animate-spin' : ''
            }`}
            style={{ animationDuration: `${VINYL_ANIMATION_SECONDS}s` }}
          >
            <div className="absolute inset-[5px] rounded-full border-4 border-black bg-[#FFE8A3]" />
            <div className="absolute inset-[22px] rounded-full border-4 border-black bg-[#FFF9E6]" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Music2 size={12} className="text-black" />
            </div>
          </div>
        )}
        <div className="min-w-0 flex-1 overflow-hidden">
          <p className="truncate font-pixel text-[8px] uppercase text-black">{title}</p>
          <p className="truncate font-sans text-[11px] text-black/70">{artist}</p>
          <p className="font-pixel text-[7px] uppercase text-black/60">iTunes 30-sec hook preview</p>
        </div>
        <button
          type="button"
          onClick={handleTogglePlayback}
          disabled={!canPlay}
          className={`flex h-10 w-10 shrink-0 items-center justify-center border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-colors ${
            canPlay
              ? 'bg-white hover:bg-[#fff3c4]'
              : 'cursor-not-allowed bg-black/10 text-black/40'
          }`}
          aria-label={!canPlay ? 'Anthem preview unavailable' : (isPlaying ? 'Pause anthem preview' : 'Play anthem preview')}
        >
          {isPlaying ? <Pause size={14} className="text-black" /> : <Play size={14} className="text-black" />}
        </button>
      </div>

      {showWave ? (
        <div className="grid gap-1 border-4 border-black bg-white px-2 py-2">
          <div className="relative h-14 overflow-hidden border-2 border-black bg-[#FFF9E6]">
            <div className="absolute inset-x-2 bottom-1 flex h-11 items-end gap-1.5">
              {WAVE_BAR_DELAYS.map((delay, index) => (
                <motion.span
                  key={`wave-${index}`}
                  className="block h-10 w-2 border-2 border-black bg-[#FFD12B]"
                  style={{ transformOrigin: 'bottom center' }}
                  animate={
                    isPlaying && canPlay
                      ? { scaleY: [0.3, 1, 0.55, 0.9, 0.35] }
                      : { scaleY: 0.3 }
                  }
                  transition={
                    isPlaying && canPlay
                      ? { duration: 0.85, ease: 'easeInOut', repeat: Infinity, delay }
                      : { duration: 0.15, ease: 'easeOut' }
                  }
                />
              ))}
            </div>
          </div>
          <p className="font-pixel text-[7px] uppercase text-black/60">
            {!canPlay ? 'Preview unavailable' : (isPlaying ? 'Preview Playing' : 'Preview Paused')}
          </p>
        </div>
      ) : (
        <div className="border-4 border-black bg-white px-2 py-1.5">
          <p className="font-pixel text-[7px] uppercase text-black/60">
            {!canPlay ? 'Preview unavailable' : (isPlaying ? 'Preview Playing' : 'Preview Paused')}
          </p>
        </div>
      )}

      {showActions && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              pausePlayback({ reset: true });
              onChange?.();
            }}
            className="border-4 border-black bg-white px-3 py-1.5 font-pixel text-[8px] uppercase text-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-colors hover:bg-[#fff3c4]"
          >
            Change
          </button>
          <button
            type="button"
            onClick={() => {
              pausePlayback({ reset: true });
              onRemove?.();
            }}
            className="border-4 border-black bg-white px-3 py-1.5 font-pixel text-[8px] uppercase text-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] transition-colors hover:bg-[#fff3c4]"
          >
            Remove
          </button>
        </div>
      )}

      <audio
        ref={audioRef}
        src={previewUrl}
        className="hidden"
        preload="none"
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
      />
    </div>
  );
}
