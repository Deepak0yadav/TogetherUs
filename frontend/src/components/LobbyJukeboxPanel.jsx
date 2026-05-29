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
  SkipForward,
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
        <div className="text-center py-6">
          <div className="font-pixel text-[8px] text-ink/25 uppercase tracking-wider">Search for music</div>
          <div className="font-sans text-xs text-ink/40 mt-1.5">Type a song name and press Enter</div>
        </div>
      )}
    </div>
  );
}

// ── Queue list ────────────────────────────────────────────────────────────────

function QueueList({ queue, myUserId, onUpvote }) {
  if (!queue.length) {
    return (
      <div className="text-center py-8">
        <div className="w-10 h-10 border-4 border-ink shadow-neo-sm mx-auto mb-3 flex items-center justify-center bg-cloud">
          <ListMusic className="w-4 h-4 text-ink/30" strokeWidth={2} />
        </div>
        <div className="font-pixel text-[8px] text-ink/30 uppercase">Queue empty</div>
        <div className="font-sans text-xs text-ink/40 mt-1">Add a song to get started</div>
      </div>
    );
  }

  // Sort for display: highest votes first, ties broken by addedAt
  const sorted = [...queue].sort((a, b) => b.votes - a.votes || a.addedAt - b.addedAt);

  return (
    <div className="grid gap-1.5 sm:gap-2">
      {sorted.map((item, idx) => {
        const hasVoted = Array.isArray(item.voters) && item.voters.includes(myUserId);
        return (
          <div
            key={item.id}
            className="flex min-w-0 items-center gap-1.5 overflow-hidden border-4 border-ink bg-cloud p-1.5 shadow-neo-sm sm:gap-2 sm:p-2"
          >
            <span className="w-3 flex-shrink-0 font-pixel text-[7px] text-ink/50 sm:w-4 sm:text-[8px]">#{idx + 1}</span>
            {item.thumbnail ? (
              <img
                src={item.thumbnail}
                alt=""
                className="block h-6 w-10 flex-shrink-0 border-2 border-ink object-cover sm:h-[27px] sm:w-12"
              />
            ) : (
              <div className="flex h-6 w-10 flex-shrink-0 items-center justify-center border-2 border-ink bg-ink/10 sm:h-7 sm:w-12">
                <Music2 className="w-3 h-3 text-ink/30" strokeWidth={2} />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="truncate font-sans text-[9px] font-semibold leading-tight text-ink sm:text-[10px]">{item.title}</div>
              <div className="truncate font-sans text-[8px] leading-tight text-ink/50 sm:text-[9px]">{item.channel}</div>
            </div>
            <div className="flex flex-shrink-0 flex-col items-center gap-0.5">
              <button
                type="button"
                disabled={hasVoted}
                onClick={() => onUpvote(item.id)}
                title={hasVoted ? "Already voted" : "Upvote"}
                className={`flex h-6 w-6 items-center justify-center border-2 border-ink transition-all sm:h-7 sm:w-7 ${
                  hasVoted
                    ? "bg-action/20 text-action cursor-default"
                    : "bg-cloud text-ink hover:-translate-y-0.5 hover:bg-sunny active:translate-y-0.5 cursor-pointer"
                }`}
              >
                <ChevronUp className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.5} />
              </button>
              <span className="text-center font-pixel text-[6px] leading-none text-ink/60 sm:text-[7px]">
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

function NowPlayingStrip({ roomState, queue = [], isMuted, onMuteToggle, onClose, onHelp, helpOpen, skipVotes, onVoteSkip, myUserId }) {
  const isPlaying = Boolean(roomState?.isPlaying);
  const nothingActive = !isPlaying && !queue.length;
  const hasTrack = Boolean(roomState?.trackUri) && !nothingActive;

  const ctrlBase =
    "h-7 w-7 border-2 border-ink bg-cloud text-ink grid place-items-center flex-shrink-0 cursor-pointer shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[1px] hover:shadow-[2px_3px_0px_0px_rgba(0,0,0,1)] active:translate-y-[1px] active:shadow-none transition-all";

  const hasVotedSkip = Array.isArray(skipVotes?.voters) && skipVotes.voters.includes(myUserId);
  const skipVoteCount = skipVotes?.votes ?? 0;
  const skipNeeded = skipVotes?.needed ?? 1;

  const controls = (
    <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
      {onHelp && (
        <button
          type="button"
          onClick={onHelp}
          className={`${ctrlBase} font-pixel text-[11px] font-bold ${
            helpOpen ? "bg-sunny text-ink border-ink" : ""
          }`}
          title="How it works"
        >
          ?
        </button>
      )}
      {isPlaying && onVoteSkip && (
        <button
          type="button"
          onClick={hasVotedSkip ? undefined : onVoteSkip}
          disabled={hasVotedSkip}
          title={hasVotedSkip ? `You voted to skip (${skipVoteCount}/${skipNeeded})` : `Vote to skip (${skipVoteCount}/${skipNeeded})`}
          className={`relative h-7 border-2 border-ink px-1.5 flex items-center gap-1 flex-shrink-0 transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] ${
            hasVotedSkip
              ? "bg-action/20 text-action border-action/60 cursor-default"
              : "bg-cloud text-ink cursor-pointer hover:-translate-y-[1px] hover:shadow-[2px_3px_0px_0px_rgba(0,0,0,1)] active:translate-y-[1px] active:shadow-none"
          }`}
        >
          <SkipForward size={10} strokeWidth={2.5} />
          <span className="font-pixel text-[7px] leading-none">{skipVoteCount}/{skipNeeded}</span>
        </button>
      )}
      {onMuteToggle && (
        <button
          type="button"
          onClick={onMuteToggle}
          className={`${ctrlBase} ${isMuted ? "bg-red-100 text-red-500 border-red-400" : ""}`}
          title={isMuted ? "Unmute" : "Mute"}
        >
          {isMuted ? <VolumeX size={11} /> : <Volume2 size={11} />}
        </button>
      )}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className={ctrlBase}
          title="Close"
        >
          <X size={11} />
        </button>
      )}
    </div>
  );

  if (!hasTrack) {
    return (
      <div className="flex items-center gap-3 px-3 py-2.5 border-b-4 border-ink bg-cloud">
        {/* idle mini-vinyl */}
        <motion.div
          className="w-8 h-8 rounded-full border-2 border-ink flex-shrink-0 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"
          style={{
            background:
              "radial-gradient(circle at center,#f5f0e8 0%,#e8e0d0 20%,#2a3159 22%,#12182f 50%,#060914 100%)",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <div className="w-1.5 h-1.5 bg-ink/20 rounded-full" />
            <span className="font-pixel text-[7px] uppercase tracking-widest text-ink/40">Jukebox</span>
          </div>
          <div className="font-pixel text-[9px] text-ink/50 uppercase tracking-wide">No music playing</div>
          <div className="font-sans text-[10px] text-ink/30 mt-0.5">Walk to the music zone to add songs</div>
        </div>
        {controls}
      </div>
    );
  }

  const { title, artist } = TrackLabel({ roomState });

  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-2.5 border-b-4 border-ink overflow-hidden transition-colors ${
        isPlaying ? "bg-sunny" : "bg-cloud"
      }`}
    >
      <motion.div
        className="w-8 h-8 rounded-full border-2 border-ink flex-shrink-0"
        style={{
          background:
            "radial-gradient(circle at center,#fff7c2 0%,#ffe07a 18%,#2a3159 20%,#12182f 47%,#0c1020 66%,#060914 100%)",
        }}
        animate={{ rotate: 360 }}
        transition={{ duration: isPlaying ? 4 : 18, repeat: Infinity, ease: "linear" }}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 mb-0.5">
          <div className={`w-1.5 h-1.5 rounded-full ${isPlaying ? "bg-green-500" : "bg-ink/25"}`} />
          <span className="font-pixel text-[7px] uppercase text-ink/50">
            {isPlaying ? "Now Playing" : "Paused"}
          </span>
        </div>
        <div className="truncate font-pixel text-[9px] text-ink leading-none">{title}</div>
        <div className="truncate font-sans text-[10px] text-ink/60 mt-px">{artist}</div>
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
  skipVotes,
  onVoteSkip,
}) {
  const [tab, setTab] = useState("queue"); // 'queue' | 'search'
  const [helpOpen, setHelpOpen] = useState(false);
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
        onHelp={() => setHelpOpen((v) => !v)}
        helpOpen={helpOpen}
        skipVotes={skipVotes}
        onVoteSkip={onVoteSkip}
        myUserId={myUserId}
      />
      <AnimatePresence>
        {helpOpen && (
          <motion.div
            key="jukebox-help"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-b-4 border-ink"
          >
            <div className="bg-[#1a1a2e] px-4 py-2 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-sunny animate-pulse" />
              <span className="font-pixel text-[8px] uppercase tracking-widest text-sunny">How it works</span>
            </div>
            <div className="bg-[#f7f3e8] px-3 py-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                [Music2,       "#e0f0ff", "#3b82f6", "Music Zone",   "Walk into the glowing zone on the map to unlock the Search tab."],
                [Search,       "#e8f5e9", "#22c55e", "Search",        "Search YouTube for any song and add it to the shared queue."],
                [ChevronUp,    "#fef9c3", "#eab308", "Upvote",        "Upvote tracks — the highest-voted song plays next."],
                [SkipForward,  "#ede9fe", "#7c3aed", "Skip Vote",     "Vote to skip the current song — skips when over 50% of lobby votes."],
                [ListMusic,    "#fce7f3", "#ec4899", "Queue",         "Up to 5 tracks can be queued by anyone in the lobby."],
                [VolumeX,      "#fef2f2", "#ef4444", "Mute",          "Mute silences music only for you — others still hear it."],
              ].map(([Icon, bg, color, label, text]) => (
                <div key={label} className="flex items-start gap-2.5 bg-white border-2 border-ink/15 px-2.5 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,0.08)]">
                  <div className="w-7 h-7 flex-shrink-0 flex items-center justify-center border-2 border-ink/20 mt-px" style={{ background: bg }}>
                    <Icon size={13} style={{ color }} strokeWidth={2.5} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-pixel text-[8px] uppercase text-ink leading-none mb-0.5">{label}</div>
                    <div className="font-sans text-[10.5px] text-ink/70 leading-snug">{text}</div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
          <div key={i} className="w-[3px] bg-ink/20" style={{ height: 3 }} />
        ))}
      </div>
    );
  }
  return (
    <div className="flex items-end gap-[2px]" style={{ height: 12 }}>
      {bars.map((bar, i) => (
        <motion.div
          key={i}
          className="w-[3px] flex-shrink-0 bg-ink"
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
      className="w-full border-4 border-ink bg-cloud shadow-neo-lg cursor-pointer select-none overflow-hidden"
      onClick={onOpenFull}
      title="Open Jukebox"
    >
      {/* Header */}
      <div
        className={`flex items-center gap-2 px-3 py-1.5 border-b-4 border-ink transition-colors ${
          isPlaying ? "bg-sunny" : "bg-cloud"
        }`}
      >
        <EqBars isPlaying={isPlaying} />
        <span className="font-pixel text-[7px] uppercase text-ink/60 tracking-widest flex-1">
          {isPlaying ? "Now Playing" : "Paused"}
        </span>
        <span className="font-pixel text-[7px] text-ink/30">♪ Jukebox</span>
      </div>

      {/* Art + track info */}
      <div className="flex gap-3 px-3 pt-3 pb-2.5">
        {/* Album art or vinyl */}
        {thumbnail ? (
          <div
            className="relative flex-shrink-0 border-2 border-ink overflow-hidden"
            style={{ width: 54, height: 54 }}
          >
            <img src={thumbnail} alt="" className="absolute inset-0 w-full h-full object-cover" />
          </div>
        ) : (
          <motion.div
            className="relative flex-shrink-0 rounded-full border-2 border-ink overflow-hidden"
            style={{ width: 54, height: 54 }}
            animate={{ rotate: 360 }}
            transition={{ duration: isPlaying ? 3.5 : 22, repeat: Infinity, ease: "linear" }}
          >
            <div className="absolute inset-0 rounded-full bg-ink" />
            <div className="absolute rounded-full bg-sunny" style={{ inset: 6 }} />
            <div className="absolute rounded-full bg-ink" style={{ inset: 12 }} />
            <div className="absolute rounded-full bg-action" style={{ inset: 16 }} />
            <div className="absolute rounded-full bg-ink" style={{ inset: 23 }} />
          </motion.div>
        )}

        {/* Track text */}
        <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
          <div className="font-pixel text-[9px] text-ink leading-snug truncate">{title}</div>
          <div className="font-sans text-[10px] text-ink/50 truncate">{artist}</div>

        </div>
      </div>

      {/* Up next footer */}
      <div className="flex items-center gap-2 px-3 pb-2.5 pt-2 border-t-4 border-ink bg-cloud">
        {nextSong?.thumbnail && (
          <img
            src={nextSong.thumbnail}
            alt=""
            className="block w-6 h-4 border-2 border-ink object-cover"
          />
        )}
        {nextSong?.title && (
          <span className="font-pixel text-[7px] text-ink/50 truncate flex-1">{nextSong.title}</span>
        )}
      </div>
    </motion.div>
  );
}
