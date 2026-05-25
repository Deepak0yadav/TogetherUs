import { useCallback, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronUp,
  Disc3,
  Loader2,
  Music2,
  Pause,
  Play,
  Radio,
  Search,
  Plus,
  ListMusic,
  AlertCircle,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { API_ORIGIN } from "../lib/runtimeConfig";

const API = API_ORIGIN;
const QUEUE_MAX = 5;

// ── Small helpers ─────────────────────────────────────────────────────────────

function TrackLabel({ roomState }) {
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

function fmtVotes(n) {
  return n === 1 ? "1 vote" : `${n} votes`;
}

// ── Search sub-panel ──────────────────────────────────────────────────────────

function SearchPanel({ onAdd, queueFull, queueError, onClearError, onDisablePhaser, onEnablePhaser }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [addingId, setAddingId] = useState(null);
  const inputRef = useRef(null);

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`${API}/api/music/search?q=${encodeURIComponent(query)}`);
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      setResults(data);
    } catch (e) {
      setSearchError(e.message);
    } finally {
      setSearching(false);
    }
  }, [query]);

  const handleAdd = useCallback(
    (track) => {
      if (queueFull) return;
      setAddingId(track.videoId);
      onAdd(track);
      // Optimistically clear results so user sees feedback
      setTimeout(() => {
        setAddingId(null);
        setResults([]);
        setQuery("");
      }, 800);
    },
    [onAdd, queueFull],
  );

  return (
    <div className="grid gap-3">
      {/* Search bar */}
      <div className="flex gap-0">
        <div className="flex-1 relative">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none">
            <Search className="w-3.5 h-3.5" strokeWidth={2.5} />
          </span>
          <input
            ref={inputRef}
            type="text"
            placeholder="Search YouTube…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation(); // prevent arrow keys from moving avatar
              if (e.key === "Enter") handleSearch();
            }}
            onFocus={() => onDisablePhaser?.()}
            onBlur={() => onEnablePhaser?.()}
            className="w-full box-border bg-cloud border-4 border-ink border-r-0 rounded-none py-2 pl-9 pr-3 text-ink font-sans text-xs outline-none focus:bg-sky/10"
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="bg-sunny border-4 border-ink border-l-0 px-3 py-2 text-ink font-pixel text-[9px] uppercase flex items-center gap-1 hover:-translate-y-0.5 active:translate-y-0.5 transition-all disabled:opacity-60"
        >
          {searching ? (
            <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2.5} />
          ) : (
            <Search className="w-3 h-3" strokeWidth={2.5} />
          )}
        </button>
      </div>

      {/* Queue full / errors */}
      {(queueFull || queueError) && (
        <div className="flex items-start gap-2 bg-alert/10 border-2 border-alert px-2 py-1.5 text-alert font-sans text-[11px]">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-px" strokeWidth={2.5} />
          <span>{queueFull ? `Queue is full (max ${QUEUE_MAX} songs).` : queueError}</span>
          {queueError && (
            <button type="button" onClick={onClearError} className="ml-auto text-alert/60 hover:text-alert text-[10px]">
              ×
            </button>
          )}
        </div>
      )}

      {/* Search error */}
      {searchError && (
        <div className="text-alert font-sans text-xs text-center py-1">{searchError}</div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div className="grid gap-2 max-h-[280px] overflow-y-auto pr-0.5">
          {results.map((r) => (
            <button
              key={r.videoId}
              type="button"
              disabled={queueFull || addingId === r.videoId}
              onClick={() => handleAdd(r)}
              className="flex gap-2 bg-cloud border-4 border-ink p-2 cursor-pointer text-left w-full shadow-neo-sm hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 active:shadow-none transition-all disabled:opacity-50 disabled:pointer-events-none items-start"
            >
              <div className="relative flex-shrink-0">
                <img
                  src={r.thumbnail}
                  alt=""
                  className="block object-cover border-2 border-ink"
                  style={{ width: 80, height: 45 }}
                />
                {r.duration && (
                  <span className="absolute bottom-0.5 right-0.5 bg-ink text-cloud font-pixel text-[7px] px-1 py-px">
                    {r.duration}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <div
                  className="text-ink font-sans text-[11px] font-semibold leading-tight"
                  style={{
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {r.title}
                </div>
                <div className="text-ink/50 font-sans text-[10px] mt-0.5 truncate">{r.channel}</div>
                <div className="mt-1">
                  {addingId === r.videoId ? (
                    <span className="inline-flex items-center gap-1 bg-action/20 border-2 border-action text-action font-pixel text-[7px] px-1.5 py-0.5">
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      Adding…
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 bg-sunny border-2 border-ink text-ink font-pixel text-[7px] px-1.5 py-0.5 uppercase">
                      <Plus className="w-2.5 h-2.5" strokeWidth={2.5} />
                      Queue
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!searching && results.length === 0 && !searchError && (
        <div className="text-center py-4">
          <div className="text-ink/40 font-sans text-xs">Type a song name and press Enter</div>
        </div>
      )}
    </div>
  );
}

// ── Queue list ────────────────────────────────────────────────────────────────

function QueueList({ queue, myUserId, onUpvote }) {
  if (!queue.length) {
    return (
      <div className="text-center py-4">
        <div className="text-ink/40 font-sans text-xs">Queue is empty — add a song!</div>
      </div>
    );
  }

  // Sort for display: highest votes first, ties broken by addedAt
  const sorted = [...queue].sort((a, b) => b.votes - a.votes || a.addedAt - b.addedAt);

  return (
    <div className="grid gap-2">
      {sorted.map((item, idx) => {
        const hasVoted = Array.isArray(item.voters) && item.voters.includes(myUserId);
        return (
          <div
            key={item.id}
            className="flex gap-2 items-center bg-cloud border-4 border-ink p-2 shadow-neo-sm"
          >
            <span className="font-pixel text-[8px] text-ink/50 w-4 flex-shrink-0">#{idx + 1}</span>
            {item.thumbnail ? (
              <img
                src={item.thumbnail}
                alt=""
                className="block object-cover border-2 border-ink flex-shrink-0"
                style={{ width: 48, height: 27 }}
              />
            ) : (
              <div className="w-12 h-7 bg-ink/10 border-2 border-ink flex-shrink-0 flex items-center justify-center">
                <Music2 className="w-3 h-3 text-ink/30" strokeWidth={2} />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="text-ink font-sans text-[10px] font-semibold truncate">{item.title}</div>
              <div className="text-ink/50 font-sans text-[9px] truncate">{item.channel}</div>
            </div>
            <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
              <button
                type="button"
                disabled={hasVoted}
                onClick={() => onUpvote(item.id)}
                title={hasVoted ? "Already voted" : "Upvote"}
                className={`w-7 h-7 border-2 border-ink flex items-center justify-center transition-all ${
                  hasVoted
                    ? "bg-action/20 text-action cursor-default"
                    : "bg-cloud text-ink hover:-translate-y-0.5 hover:bg-sunny active:translate-y-0.5 cursor-pointer"
                }`}
              >
                <ChevronUp className="w-3.5 h-3.5" strokeWidth={2.5} />
              </button>
              <span className="font-pixel text-[7px] text-ink/60 text-center leading-none">
                {item.votes}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Now-playing strip ─────────────────────────────────────────────────────────

function NowPlayingStrip({ roomState, queue = [], isMuted, onMuteToggle, onClose }) {
  const isPlaying = Boolean(roomState?.isPlaying);
  const nothingActive = !isPlaying && !queue.length;
  const controlBtnClass =
    "h-7 w-7 border-2 border-cloud/40 bg-cloud/10 text-cloud grid place-items-center hover:bg-cloud/20 flex-shrink-0 transition-colors";

  const controls = (
    <div className="flex items-center gap-1 flex-shrink-0 ml-1">
      {onMuteToggle && (
        <button
          type="button"
          onClick={onMuteToggle}
          className={`${controlBtnClass} ${isMuted ? "border-alert/60 bg-alert/20" : ""}`}
          title={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
        </button>
      )}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className={controlBtnClass}
          title="Close"
        >
          <X size={11} />
        </button>
      )}
    </div>
  );

  if (!roomState?.trackUri || nothingActive) {
    return (
      <div className="flex items-center gap-2 px-3 py-2.5 bg-gradient-to-r from-[#18284d] to-[#1d3566] text-cloud/60">
        <Music2 className="w-4 h-4 flex-shrink-0" strokeWidth={2} />
        <span className="font-pixel text-[9px] uppercase flex-1">No music playing</span>
        {controls}
      </div>
    );
  }

  const { title, artist } = TrackLabel({ roomState });

  return (
    <div className="flex items-center gap-2.5 px-3 py-2.5 bg-gradient-to-r from-[#18284d] to-[#1d3566] text-cloud overflow-hidden">
      <motion.div
        className="w-8 h-8 rounded-full border-2 border-cloud/60 bg-[radial-gradient(circle_at_center,#fff7c2_0%,#ffe07a_18%,#2a3159_20%,#12182f_47%,#0c1020_66%,#060914_100%)] flex-shrink-0"
        animate={{ rotate: 360 }}
        transition={{ duration: isPlaying ? 4 : 18, repeat: Infinity, ease: "linear" }}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 mb-0.5">
          <div className={`w-1.5 h-1.5 rounded-full ${isPlaying ? "bg-green-400" : "bg-cloud/40"}`} />
          <span className="font-pixel text-[8px] uppercase text-cloud/70">
            {isPlaying ? "Playing" : "Paused"}
          </span>
        </div>
        <div className="truncate font-pixel text-[10px] text-cloud leading-none">{title}</div>
        <div className="truncate font-sans text-[10px] text-cloud/60 mt-px">{artist}</div>
      </div>
      {controls}
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

/**
 * LobbyJukeboxPanel
 *
 * Props:
 *   roomState       – current music state from useMusicSync (trackUri, trackMeta, isPlaying, …)
 *   queue           – queue array from useLobbyMusicQueue
 *   queueError      – string | null
 *   musicZoneActive – boolean: whether local user is inside the music zone
 *   myUserId        – current user id (for upvote tracking)
 *   onAddToQueue    – (song) => void
 *   onUpvote        – (itemId) => void
 *   onClearQueueError – () => void
 *   onDisablePhaser – () => void  (called when search input is focused)
 *   onEnablePhaser  – () => void  (called when search input is blurred)
 */
export default function LobbyJukeboxPanel({
  roomState,
  queue = [],
  queueError = null,
  musicZoneActive = false,
  myUserId,
  onAddToQueue,
  onUpvote,
  onClearQueueError,
  onDisablePhaser,
  onEnablePhaser,
  onClose,
  onMuteToggle,
  isMuted = false,
}) {
  const [tab, setTab] = useState("queue"); // 'queue' | 'search'
  const queueFull = queue.length >= QUEUE_MAX;

  // Auto-switch to queue tab when user leaves the zone
  // (the search tab is only relevant when inside the zone)
  const visibleTab = (!musicZoneActive && tab === "search") ? "queue" : tab;

  return (
    <div className="bg-cloud overflow-hidden w-full flex flex-col max-h-[86vh]">
      {/* Now-playing header */}
      <NowPlayingStrip
        roomState={roomState}
        queue={queue}
        isMuted={isMuted}
        onMuteToggle={onMuteToggle}
        onClose={onClose}
      />

      {/* Tab bar */}
      <div className="flex border-b-4 border-ink">
        <button
          type="button"
          onClick={() => setTab("queue")}
          className={`flex-1 py-2 font-pixel text-[9px] uppercase flex items-center justify-center gap-1.5 border-none transition-colors ${
            visibleTab === "queue" ? "bg-action text-cloud" : "bg-cloud text-ink/60 hover:bg-sky/10"
          }`}
        >
          <ListMusic className="w-3 h-3" strokeWidth={2.5} />
          Queue {queue.length > 0 && `(${queue.length}/${QUEUE_MAX})`}
        </button>

        {musicZoneActive && (
          <button
            type="button"
            onClick={() => setTab("search")}
            className={`flex-1 py-2 font-pixel text-[9px] uppercase flex items-center justify-center gap-1.5 border-none transition-colors ${
              visibleTab === "search" ? "bg-action text-cloud" : "bg-cloud text-ink/60 hover:bg-sky/10"
            }`}
          >
            <Search className="w-3 h-3" strokeWidth={2.5} />
            Add Song
          </button>
        )}
      </div>

      {/* Zone-entry hint (when not in zone and queue is empty) */}
      {!musicZoneActive && !roomState?.trackUri && queue.length === 0 && (
        <div className="px-3 py-3 border-b-4 border-ink bg-sunny/30">
          <div className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-ink/60 flex-shrink-0" strokeWidth={2} />
            <span className="font-sans text-[11px] text-ink/70">
              Step into the <strong>music zone</strong> to add songs to the shared jukebox.
            </span>
          </div>
        </div>
      )}

      {/* Zone-entry hint when in zone but queue full */}
      {musicZoneActive && queueFull && visibleTab === "search" && (
        <div className="px-3 py-2 border-b-4 border-ink bg-alert/10">
          <div className="flex items-center gap-2 text-alert">
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2.5} />
            <span className="font-sans text-[11px]">Queue is full — wait for a song to play first.</span>
          </div>
        </div>
      )}

      {/* Content — scrollable vertically, never scrollable horizontally */}
      <div className="p-3 bg-[#FFFDF7] overflow-y-auto overflow-x-hidden flex-1">
        <AnimatePresence mode="wait">
          {visibleTab === "queue" && (
            <motion.div
              key="queue"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              <QueueList queue={queue} myUserId={myUserId} onUpvote={onUpvote} />
            </motion.div>
          )}

          {visibleTab === "search" && musicZoneActive && (
            <motion.div
              key="search"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              <SearchPanel
                onAdd={onAddToQueue}
                queueFull={queueFull}
                queueError={queueError}
                onClearError={onClearQueueError}
                onDisablePhaser={onDisablePhaser}
                onEnablePhaser={onEnablePhaser}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Mini-player ───────────────────────────────────────────────────────────────
// Compact now-playing widget shown outside the music zone while a track exists.

function EqBars({ isPlaying }) {
  const bars = [
    { h: [3, 12, 5, 10, 3], dur: 0.9 },
    { h: [10, 4, 12, 6, 10], dur: 1.1 },
    { h: [6, 11, 3, 9, 6], dur: 0.8 },
  ];
  if (!isPlaying) {
    return (
      <div className="flex items-end gap-[2px]" style={{ height: 12 }}>
        {bars.map((_, i) => (
          <div key={i} className="w-[3px] rounded-sm" style={{ height: 3, background: "rgba(255,255,255,0.2)" }} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex items-end gap-[2px]" style={{ height: 12 }}>
      {bars.map((bar, i) => (
        <motion.div
          key={i}
          className="w-[3px] rounded-sm flex-shrink-0"
          style={{ background: "#4ade80" }}
          animate={{ height: bar.h }}
          transition={{ duration: bar.dur, repeat: Infinity, ease: "easeInOut", repeatType: "mirror" }}
        />
      ))}
    </div>
  );
}

export function LobbyMiniPlayer({ roomState, queue = [], isMuted, onMuteToggle, onOpenFull, audioNeedsUnlock = false }) {
  const isPlaying = Boolean(roomState?.isPlaying);

  // Hide when there is nothing active: no track loaded, or playback stopped with an empty queue.
  if (!roomState?.trackUri || (!isPlaying && !queue.length)) return null;

  const { title, artist } = TrackLabel({ roomState });
  const thumbnail = roomState?.trackMeta?.thumbnail;

  const nextSong = [...queue].sort((a, b) => b.votes - a.votes || a.addedAt - b.addedAt)[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.97 }}
      transition={{ type: "spring", damping: 24, stiffness: 300 }}
      className="w-full border-4 border-ink text-cloud shadow-neo cursor-pointer select-none overflow-hidden"
      style={{ background: "#080f1e" }}
      onClick={onOpenFull}
      title="Open Jukebox"
    >
      {/* Accent line */}
      <div style={{ height: 3, background: isPlaying ? "linear-gradient(90deg,#4ade80,#22d3ee,#818cf8)" : "#1a2540" }} />

      {/* Header row */}
      <div className="flex items-center gap-2 px-3 pt-2 pb-0">
        <EqBars isPlaying={isPlaying} />
        <span
          className="font-pixel text-[7px] uppercase tracking-widest"
          style={{ color: isPlaying ? "#4ade80" : "rgba(255,255,255,0.25)" }}
        >
          {isPlaying ? "Now Playing" : "Paused"}
        </span>
        <span className="font-pixel text-[7px] ml-auto" style={{ color: "rgba(255,255,255,0.13)" }}>
          ♪ Jukebox
        </span>
      </div>

      {/* Art + track info */}
      <div className="flex gap-3 px-3 pt-2.5 pb-2">
        {/* Album art or vinyl */}
        {thumbnail ? (
          <div className="relative flex-shrink-0" style={{ width: 52, height: 52, border: "2px solid #2a3a5a" }}>
            <img src={thumbnail} alt="" className="absolute inset-0 w-full h-full object-cover" />
            {/* spinning overlay hole when playing */}
            {isPlaying && (
              <motion.div
                className="absolute rounded-full"
                style={{
                  width: 14, height: 14,
                  top: "50%", left: "50%",
                  transform: "translate(-50%,-50%)",
                  background: "rgba(8,15,30,0.75)",
                  border: "1.5px solid rgba(255,255,255,0.35)",
                }}
                animate={{ rotate: 360 }}
                transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
              />
            )}
          </div>
        ) : (
          <motion.div
            className="relative flex-shrink-0 rounded-full"
            style={{ width: 52, height: 52 }}
            animate={{ rotate: 360 }}
            transition={{ duration: isPlaying ? 3.5 : 22, repeat: Infinity, ease: "linear" }}
          >
            <div className="absolute inset-0 rounded-full" style={{ background: "#0a0f1e", border: "2px solid #3a4a6a" }} />
            <div className="absolute rounded-full" style={{ inset: 6, border: "1px solid #1e2d4a" }} />
            <div className="absolute rounded-full" style={{ inset: 11, border: "1px solid #162136" }} />
            <div className="absolute rounded-full" style={{ inset: 15, background: "#1d3566" }} />
            <div className="absolute rounded-full" style={{ inset: 22, background: "#060810" }} />
          </motion.div>
        )}

        {/* Track text */}
        <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
          <div
            className="font-pixel text-[9px] leading-snug"
            style={{ color: "#ddeeff", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          >
            {title}
          </div>
          <div
            className="font-sans text-[10px]"
            style={{ color: "rgba(255,255,255,0.38)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          >
            {artist}
          </div>

          {/* Up next */}
          {nextSong ? (
            <div className="flex items-center gap-1.5 mt-1.5">
              <span
                className="font-pixel text-[6px] px-1 py-px flex-shrink-0"
                style={{ background: "#111d38", color: "rgba(255,255,255,0.32)", border: "1px solid #233050" }}
              >
                NEXT
              </span>
              <span
                className="font-pixel text-[7px]"
                style={{ color: "rgba(255,255,255,0.32)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}
              >
                {nextSong.title}
              </span>
            </div>
          ) : (
            <div className="mt-1.5">
              <span className="font-pixel text-[7px]" style={{ color: "rgba(255,255,255,0.18)" }}>
                Nothing queued
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Controls footer */}
      <div
        className="flex items-center gap-2 px-3 pb-2.5 pt-2"
        style={{ borderTop: "1px solid #111d36" }}
        onClick={(e) => e.stopPropagation()}
      >
        {audioNeedsUnlock ? (
          <motion.span
            className="font-pixel text-[7px] mr-auto"
            style={{ color: "#facc15" }}
            animate={{ opacity: [1, 0.35, 1] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
          >
            ▶ tap for audio
          </motion.span>
        ) : (
          <span className="font-pixel text-[7px] mr-auto" style={{ color: "rgba(255,255,255,0.14)" }}>
            click to open
          </span>
        )}

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onMuteToggle?.(); }}
          className="flex items-center justify-center transition-all"
          style={{
            width: 28, height: 28,
            border: `2px solid ${isMuted ? "rgba(248,113,113,0.55)" : "#2a3a5a"}`,
            background: isMuted ? "rgba(248,113,113,0.12)" : "#0f1b30",
            color: isMuted ? "#f87171" : "rgba(255,255,255,0.6)",
            flexShrink: 0,
          }}
          title={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
        </button>
      </div>
    </motion.div>
  );
}
