import { motion } from "framer-motion";
import { Music2, Disc3, Pause, Play, Radio } from "lucide-react";
import { PixelBadge, PixelPanel } from "./PixelUIComponents";

function getTrackLabel(roomState) {
  const title =
    roomState?.trackMeta?.title ||
    roomState?.trackMeta?.videoId ||
    roomState?.trackUri ||
    "Unknown track";
  const artist =
    roomState?.trackMeta?.channel ||
    roomState?.trackMeta?.artist ||
    "TogetherUs Radio";
  return { title, artist };
}

export default function LobbyMusicWidget({ roomState, visible = false }) {
  if (!visible || !roomState?.trackUri) return null;

  const { title, artist } = getTrackLabel(roomState);
  const isPlaying = Boolean(roomState?.isPlaying);

  return (
    <PixelPanel
      className="w-[min(320px,calc(100vw-24px))] overflow-hidden border-4 border-ink bg-[#f6f3e8] shadow-neo-lg"
      aria-label="Now playing music in the lobby">
      <div className="relative overflow-hidden bg-gradient-to-br from-[#18284d] via-[#1d3566] to-[#0b1326] px-4 py-4 text-cloud">
        <div
          className="absolute inset-0 opacity-20"
          aria-hidden="true">
          <div className="absolute -right-8 top-2 h-24 w-24 rounded-full border-4 border-sunny/40" />
          <div className="absolute left-2 bottom-0 h-20 w-20 rounded-full border-2 border-cloud/20" />
        </div>

        <div className="relative flex items-center gap-3">
          <div className="relative flex h-20 w-20 flex-shrink-0 items-center justify-center">
            <motion.div
              className="absolute inset-0 rounded-full border-4 border-cloud/70 bg-[radial-gradient(circle_at_center,#fff7c2_0%,#ffe07a_18%,#2a3159_20%,#12182f_47%,#0c1020_66%,#060914_100%)] shadow-[0_0_0_4px_rgba(0,0,0,0.12)]"
              animate={{ rotate: 360 }}
              transition={{
                duration: isPlaying ? 5 : 16,
                repeat: Infinity,
                ease: "linear",
              }}
            />
            <motion.div
              className="absolute h-4 w-4 rounded-full border-4 border-ink bg-sunny shadow-neo-sm"
              animate={{ scale: isPlaying ? [1, 1.08, 1] : 1 }}
              transition={{
                duration: 1.6,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            />
            <div
              className="absolute inset-x-2 top-2 h-[6px] rounded-full bg-white/20"
              aria-hidden="true"
            />
            <div
              className="absolute inset-y-2 right-2 w-[6px] rounded-full bg-white/10"
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-center gap-2">
              <PixelBadge
                variant={isPlaying ? "success" : "action"}
                className="bg-cloud text-ink">
                <span className="inline-flex items-center gap-1">
                  <Radio size={10} />
                  {isPlaying ? "Playing" : "Paused"}
                </span>
              </PixelBadge>
              <span className="font-pixel text-[9px] uppercase tracking-wider text-cloud/80">
                Music Zone
              </span>
            </div>

            <div className="mb-1 flex items-start gap-2">
              <Music2
                className="mt-0.5 h-4 w-4 flex-shrink-0 text-sunny"
                strokeWidth={2.5}
              />
              <div className="min-w-0">
                <div className="truncate font-pixel text-[12px] leading-none text-cloud">
                  {title}
                </div>
                <div className="mt-1 truncate text-[11px] text-cloud/70">
                  {artist}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[9px] uppercase tracking-wider text-cloud/60">
              <span className="h-px flex-1 bg-cloud/20" />
              <span className="inline-flex items-center gap-1">
                {isPlaying ? <Play size={10} /> : <Pause size={10} />}
                {isPlaying ? "Spinning now" : "Loaded"}
              </span>
              <span className="h-px flex-1 bg-cloud/20" />
            </div>
          </div>
        </div>

        <div className="relative mt-3 grid grid-cols-3 gap-2 text-center">
          {[
            isPlaying ? "Bass" : "Hold",
            isPlaying ? "Glow" : "Ready",
            isPlaying ? "Loop" : "Track",
          ].map((label, index) => (
            <motion.div
              key={label}
              className="rounded-sm border-2 border-cloud/15 bg-black/15 py-1 font-pixel text-[8px] uppercase text-cloud/80"
              animate={isPlaying ? { y: [0, -2, 0] } : { opacity: 1 }}
              transition={{
                duration: 0.9,
                repeat: isPlaying ? Infinity : 0,
                delay: index * 0.12,
                ease: "easeInOut",
              }}>
              {label}
            </motion.div>
          ))}
        </div>
      </div>
    </PixelPanel>
  );
}
