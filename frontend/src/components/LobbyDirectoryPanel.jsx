import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  RefreshCw,
  Plus,
  Loader2,
  Search,
} from "lucide-react";
import {
  getLobbyDirectory,
  getActiveLobbies,
  createPublicLobby,
  heartbeatLobby,
} from "../api/client";

const VIBE_TAG_OPTIONS = [
  'Night Owl','Study Dates','Music Nerd','Movie Marathons','Bookworm','Gaming',
  'Gym Rat','Cafe Hopping','Deep Talks','Anime Nights','Road Trips','Foodie',
  'Creative Soul','Pet Lover','Early Bird','Techie','Concerts','Long Walks',
  'Binge Watcher','Casual Gamer','Cozy Vibes','Beach Days','Board Games',
  'Coffee Runs','Tea Person','Night Drives','City Explorer','Nature Trails',
  'Photography','Painting','Coding','Karaoke','Dancing','Meditation',
  'K-Pop','Hip Hop','Lo-fi','Rock Fan','Indie','Baking','Travel Buddy',
  'Study Buddy','Work Mode','Chill Mode',
];

function LobbyCard({ lobby, onJoin, isCurrentLobby, isPermanent = false }) {
  const capacity = lobby.capacity ?? 20;
  const currentOccupancy = lobby.current_occupancy ?? 0;
  // Always compute seats from server field first; fall back to arithmetic if missing
  const availableSeats = lobby.available_seats ?? Math.max(0, capacity - currentOccupancy);
  const isFull = lobby.is_full ?? currentOccupancy >= capacity;
  const maleCount = lobby.gender_breakdown?.male || 0;
  const femaleCount = lobby.gender_breakdown?.female || 0;
  const otherCount = lobby.gender_breakdown?.other || 0;
  const vibeTags = String(lobby.vibe_tag || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 3);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`lobby-directory-card border-4 border-[#111] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-all duration-75 flex items-center gap-3 p-3 ${isPermanent ? 'bg-[#FFFBEA]' : 'bg-white'}`}
    >
      {/* Left: Lobby info */}
      <div className="lobby-directory-info flex-1 min-w-0">
        <div className="lobby-directory-title-row flex items-center gap-2 mb-1">
          <h3 className={`lobby-directory-name ${isPermanent ? "lobby-directory-name--permanent" : ""} font-pixel text-xs text-[#111] uppercase truncate`}>
            {lobby.name || `Lobby ${lobby.lobby_id.slice(0, 6).toUpperCase()}`}
          </h3>
          {/* {isPermanent && (
            // <span className="px-2 py-0.5 border-2 border-[#111] bg-[#111] font-pixel text-[7px] uppercase text-white whitespace-nowrap">
            //   DEFAULT
            // </span>
          )} */}
          {isCurrentLobby && (
            <span className="lobby-directory-current-badge px-2 py-0.5 border-2 border-[#111] bg-[#FFD84D] font-pixel text-[7px] uppercase text-[#111] whitespace-nowrap">
              <span className="lobby-directory-current-desktop">YOU'RE HERE</span>
              <span className="lobby-directory-current-mobile">YOU</span>
            </span>
          )}
        </div>
        {vibeTags.length > 0 && (
          <div className="lobby-directory-vibes">
            {vibeTags.map((tag) => (
              <span
                key={tag}
                className="lobby-directory-vibe-tag text-[10px] text-gray-500">
                * {tag}
              </span>
            ))}
          </div>
        )}
        {lobby.total_pairs_matched > 0 && (
          <div className="mt-0.5">
            <span className="text-[9px] text-pink-500 font-pixel">♥ {lobby.total_pairs_matched} pairs matched</span>
          </div>
        )}
      </div>

      {/* Center: Gender breakdown */}
      <div className="flex items-center gap-3 px-3 border-l-2 border-r-2 border-[#111]">
        <div className="flex items-center gap-1">
          <div className="w-5 h-5 border-2 border-[#111] bg-blue-100 flex items-center justify-center">
            <span className="text-blue-600 text-xs">♂</span>
          </div>
          <span className="font-pixel text-[10px] text-[#111]">{maleCount}</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-5 h-5 border-2 border-[#111] bg-pink-100 flex items-center justify-center">
            <span className="text-pink-600 text-xs">♀</span>
          </div>
          <span className="font-pixel text-[10px] text-[#111]">{femaleCount}</span>
        </div>
        {otherCount > 0 && (
          <div className="flex items-center gap-1">
            <div className="w-5 h-5 border-2 border-[#111] bg-purple-100 flex items-center justify-center">
              <span className="text-purple-600 text-xs">◆</span>
            </div>
            <span className="font-pixel text-[10px] text-[#111]">{otherCount}</span>
          </div>
        )}
      </div>

      {/* Right: Occupancy + JOIN */}
      <div className="flex items-center gap-3">
        <div className="text-center min-w-[60px]">
          <div className={`font-pixel text-sm ${isFull ? 'text-red-600' : 'text-green-600'}`}>
            {currentOccupancy}/{capacity}
          </div>
          <div className="text-[8px] text-gray-400 uppercase font-pixel">
            {isFull ? 'FULL' : `${availableSeats} LEFT`}
          </div>
        </div>
        <button
          disabled={isFull || isCurrentLobby}
          onClick={() => onJoin(lobby.lobby_id)}
          className={`px-4 py-2 font-pixel text-[9px] uppercase tracking-widest transition-all duration-75 border-4 border-[#111] ${
            isFull || isCurrentLobby
              ? 'bg-gray-100 text-gray-300 cursor-not-allowed'
              : 'bg-[#FFD84D] text-[#111] shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:bg-[#ffe070] active:translate-y-[2px] active:shadow-none'
          }`}
        >
          {isFull ? 'FULL' : isCurrentLobby ? 'CURRENT' : 'JOIN'}
        </button>
      </div>
    </motion.div>
  );
}

function CreateLobbyForm({ onSubmit, onCancel, loading, error }) {
  const [name, setName] = useState("");
  const [vibeTags, setVibeTags] = useState([]);
  const [vibeQuery, setVibeQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const inputRef = useRef(null);

  const filteredOptions = useMemo(() => {
    const q = vibeQuery.trim().toLowerCase();
    return VIBE_TAG_OPTIONS
      .filter((t) => !vibeTags.includes(t))
      .filter((t) => (!q ? true : t.toLowerCase().includes(q)))
      .slice(0, 12);
  }, [vibeQuery, vibeTags]);

  const addTag = (tag) => {
    if (vibeTags.length >= 3) return;
    setVibeTags((prev) => [...prev, tag]);
    setVibeQuery("");
    inputRef.current?.focus();
  };

  const removeTag = (tag) => setVibeTags((prev) => prev.filter((t) => t !== tag));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || vibeTags.length === 0) return;
    onSubmit({
      name: name.trim(),
      vibeTag: vibeTags.join(", "),
      vibeTags,
      capacity: 20,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-sm"
      onClick={onCancel}>
      <div
        className="create-lobby-modal bg-[#F7F1DD] border-4 border-[#111] p-6 max-w-md w-full shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-[#111]">
          <h2 className="font-pixel text-sm text-[#111] uppercase">Create New Lobby</h2>
          <button onClick={onCancel} className="border-2 border-[#111] bg-white p-1 hover:bg-gray-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Lobby Name */}
          <div>
            <label className="block text-xs font-pixel text-[#111] uppercase mb-2" htmlFor="lobbyName">
              Lobby Name
            </label>
            <input
              id="lobbyName"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Chill Vibes"
              maxLength={50}
              required
              className="w-full px-3 py-2 bg-white border-2 border-[#111] text-[#111] font-pixel text-xs focus:border-[#FFD84D] focus:outline-none"
            />
            <div className="text-[10px] text-gray-400 mt-1">{name.length}/50 characters</div>
          </div>

          {/* Vibe Tags */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-pixel text-[#111] uppercase">Vibe Tags</label>
              <span className="create-lobby-selected-count border-2 border-[#111] bg-white px-2 py-0.5 font-pixel text-[8px] uppercase text-[#111] shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
                {vibeTags.length}/3 selected
              </span>
            </div>
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-2.5 text-black/40" />
              <input
                ref={inputRef}
                type="text"
                value={vibeQuery}
                onChange={(e) => { setVibeQuery(e.target.value); setMenuOpen(true); }}
                onFocus={() => setMenuOpen(true)}
                onBlur={() => setTimeout(() => setMenuOpen(false), 150)}
                placeholder={vibeTags.length >= 3 ? "Max 3 tags selected" : "Search vibe tags…"}
                disabled={vibeTags.length >= 3}
                className={`w-full pl-7 pr-3 py-2 bg-white border-2 border-[#111] text-[#111] font-pixel text-xs focus:border-[#FFD84D] focus:outline-none ${vibeTags.length >= 3 ? "cursor-not-allowed bg-black/5" : ""}`}
              />
              {menuOpen && filteredOptions.length > 0 && vibeTags.length < 3 && (
                <div className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto border-4 border-[#111] bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                  {filteredOptions.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => addTag(tag)}
                      className="flex w-full items-center justify-between border-b border-black/10 px-3 py-2 text-left hover:bg-[#FFF3C4] last:border-b-0 transition-colors">
                      <span className="font-pixel text-[8px] uppercase text-[#111]">{tag}</span>
                      <Plus size={11} className="text-[#111]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            {vibeTags.length > 0 && (
              <div className="create-lobby-tags mt-2 flex flex-wrap gap-1.5">
                {vibeTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => removeTag(tag)}
                    className="create-lobby-tag inline-flex items-center gap-1 border-2 border-[#111] bg-[#FFD84D] px-2 py-1 font-pixel text-[8px] uppercase text-[#111] shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:bg-[#ffe070] transition-colors">
                    {tag}
                    <X size={9} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Capacity */}
          <div className="create-lobby-capacity border-2 border-[#111] bg-[#FFD84D]/30 px-3 py-2">
            <div className="text-xs font-pixel text-[#111] uppercase mb-2">Capacity</div>
            <div className="create-lobby-capacity-row flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 border-2 border-[#111] bg-blue-100 flex items-center justify-center">
                  <span className="text-blue-600 text-xs">♂</span>
                </div>
                <span className="font-pixel text-[9px] text-[#111]">10 Male</span>
              </div>
              <span className="font-pixel text-[9px] text-[#111]/40">+</span>
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 border-2 border-[#111] bg-pink-100 flex items-center justify-center">
                  <span className="text-pink-600 text-xs">♀</span>
                </div>
                <span className="font-pixel text-[9px] text-[#111]">10 Female</span>
              </div>
              <span className="font-pixel text-[9px] text-[#111]/40 ml-auto">= 20 total</span>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-100 border-2 border-red-400 text-xs text-red-700">{error}</div>
          )}

          <div className="create-lobby-actions flex gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 px-4 py-2 bg-white border-4 border-[#111] text-[#111] font-pixel text-xs uppercase shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:bg-gray-50 active:translate-y-[2px] active:shadow-none duration-75">
              CANCEL
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim() || vibeTags.length === 0}
              className="flex-1 px-4 py-2 bg-[#FFD84D] border-4 border-[#111] text-[#111] font-pixel text-xs uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:bg-[#ffe070] active:translate-y-[2px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed duration-75">
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 size={12} className="animate-spin" /> CREATING...
                </span>
              ) : "CREATE"}
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
}

export default function LobbyDirectoryPanel({
  onClose,
  onJoinLobby,
  currentLobbyId,
  pageMode = false,
  compact = false,
  predefined = false,
}) {
  const [directory, setDirectory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState("");
  const [permanentLobby, setPermanentLobby] = useState(null);

  const loadDirectory = async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      else setLoading(true);
      setError("");

      const data = pageMode ? await getActiveLobbies() : await getLobbyDirectory();

      if (pageMode) {
        let lobbies = Array.isArray(data?.lobbies) ? data.lobbies : [];

        let defLobby = null;
        if (predefined) {
          // The default lobby is already in the getActiveLobbies() result —
          // pull it out directly instead of making a second API call.
          defLobby = lobbies.find((l) => l.lobby_id === 'DEFAULT-LOBBY-001') ?? null;
          setPermanentLobby(defLobby);
          if (defLobby) {
            lobbies = lobbies.filter((l) => l.lobby_id !== 'DEFAULT-LOBBY-001');
          }
        }

        // Use the freshly fetched defLobby (local var), not the React state
        // which hasn't updated yet at this point in the render cycle.
        const allLobbiesForStats = defLobby ? [...lobbies, defLobby] : lobbies;
        setDirectory({
          lobbies,
          network_stats: {
            total_users_online: allLobbiesForStats.reduce((sum, l) => sum + Number(l.current_occupancy || 0), 0),
            total_lobbies: allLobbiesForStats.length,
            active_lobbies: allLobbiesForStats.filter((l) => Number(l.current_occupancy || 0) > 0).length,
            available_seats: allLobbiesForStats.reduce((sum, l) => sum + Number(l.available_seats || 0), 0),
            total_pairs_matched: allLobbiesForStats.reduce((sum, l) => sum + Number(l.total_pairs_matched || 0), 0),
          },
        });
      } else {
        setDirectory(data);
      }
    } catch (err) {
      setError(err.message || "Failed to load lobby directory");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDirectory();
    // Poll every 15 s as a fallback
    const interval = setInterval(() => loadDirectory(true), 15_000);

    // Lobby join / leave: server now sends { lobbyId, count, updatedAt } in the
    // event payload.  When present, patch state inline — no HTTP round-trip.
    // Falls back to a full reload only when the payload carries no count (legacy
    // or unknown server).
    const onUpdate = (e) => {
      const { lobbyId, count, updatedAt } = e?.detail ?? {};
      if (lobbyId == null || count == null) {
        loadDirectory(true);
        return;
      }
      const newCount = Math.max(0, count);
      const patchLobby = (l) => {
        if (!l || l.lobby_id !== lobbyId) return l;
        const cap = l.capacity ?? 20;
        return { ...l, current_occupancy: newCount, is_full: newCount >= cap, available_seats: Math.max(0, cap - newCount) };
      };

      // Patch permanentLobby (the default lobby stored separately in pageMode)
      setPermanentLobby((prev) => patchLobby(prev) ?? prev);

      setDirectory((prev) => {
        if (!prev) return prev;
        let oldCount = null;
        const lobbies = (prev.lobbies ?? []).map((l) => {
          if (l.lobby_id !== lobbyId) return l;
          oldCount = l.current_occupancy ?? 0;
          return patchLobby(l);
        });
        // If the lobby wasn't in directory.lobbies it must be permanentLobby —
        // network_stats will drift slightly until the next 15 s poll, which is
        // acceptable.  When it IS a regular lobby, update stats via the delta.
        if (oldCount === null) return { ...prev, lobbies };
        const delta = newCount - oldCount;
        const ns = prev.network_stats;
        return {
          ...prev,
          lobbies,
          network_stats: ns ? {
            ...ns,
            total_users_online: Math.max(0, (ns.total_users_online ?? 0) + delta),
            active_lobbies: lobbies.filter((l) => (l.current_occupancy ?? 0) > 0).length,
            available_seats: Math.max(0, (ns.available_seats ?? 0) - delta),
          } : ns,
        };
      });
    };

    window.addEventListener('togetherus:lobby-directory-update', onUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('togetherus:lobby-directory-update', onUpdate);
    };
  }, []);

  // Heartbeat — keep the current lobby alive every 30 s while panel is open
  useEffect(() => {
    if (!currentLobbyId) return;
    const beat = () => heartbeatLobby(currentLobbyId).catch(() => {});
    beat();
    const id = setInterval(beat, 30_000);
    return () => clearInterval(id);
  }, [currentLobbyId]);

  const handleCreateLobby = async (formData) => {
    try {
      setCreateLoading(true);
      setCreateError("");
      const result = await createPublicLobby(formData);
      setCreateFormOpen(false);
      // Refresh directory
      await loadDirectory();
      // Auto-join the created lobby
      if (result.lobby?.lobby_id) {
        onJoinLobby(result.lobby.lobby_id);
      }
    } catch (err) {
      setCreateError(err.message || "Failed to create lobby");
    } finally {
      setCreateLoading(false);
    }
  };

  const allLobbiesFull =
    directory?.lobbies?.length > 0 &&
    directory.lobbies.every((l) => l.is_full || (l.current_occupancy ?? 0) >= (l.capacity ?? 20));

  const useLightTheme = pageMode || compact;

  const content = (
    <>
      {/* Header - cream/yellow strip */}
      <div className="lobby-directory-header border-b-2 border-[#111] bg-white px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-pixel text-sm text-[#111] uppercase">Lobby Directory</span>
        </div>
        <div className="lobby-directory-header-actions flex items-center gap-2">
          {directory?.network_stats && (
            <span className="lobby-directory-stats text-[10px] text-gray-500">
              {directory.network_stats.total_users_online} online · {directory.network_stats.active_lobbies} active
              {directory.network_stats.total_pairs_matched > 0 && (
                <> · <span className="text-pink-500">♥ {directory.network_stats.total_pairs_matched} matched</span></>
              )}
            </span>
          )}
          {pageMode && (
            <button
              onClick={() => setCreateFormOpen(true)}
              className="flex items-center gap-1.5 border-2 border-[#111] bg-[#FFD84D] px-2 py-1 hover:bg-[#ffe070] transition-colors"
              title="Create new lobby">
              <Plus size={12} />
              <span className="font-pixel text-[8px] uppercase text-[#111]">Create Lobby</span>
            </button>
          )}
          <button
            onClick={() => loadDirectory(true)}
            disabled={refreshing}
            className="border-2 border-[#111] bg-white p-1 hover:bg-gray-50 transition-colors"
            title="Refresh">
            <RefreshCw
              size={14}
              className={refreshing ? "animate-spin" : ""}
            />
          </button>
          <button
            onClick={onClose}
            className="border-2 border-[#111] bg-white p-1 hover:bg-gray-50 transition-colors">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="lobby-directory-content flex-1 overflow-y-auto p-4 bg-[#F7F1DD]">
        {loading && !directory ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="flex items-center gap-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-2.5 w-2.5 bg-[#111] animate-bounce"
                  style={{ animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </div>
            <span className="font-pixel text-[8px] uppercase text-gray-400">
              Loading lobbies...
            </span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="text-center border-4 border-[#111] bg-white px-5 py-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <p className="font-pixel text-xs mb-2 text-[#111]">
                Failed to load lobbies
              </p>
              <p className="text-[10px] text-gray-500">{error}</p>
            </div>
            <button
              onClick={() => loadDirectory()}
              className="px-4 py-2 bg-[#FFD84D] border-4 border-[#111] text-[#111] font-pixel text-xs uppercase shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:bg-[#ffe070] active:translate-y-[2px] active:shadow-none transition-all duration-75">
              Try Again
            </button>
          </div>
        ) : !directory?.lobbies?.length && !permanentLobby ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <span className="font-pixel text-3xl text-gray-200">◉</span>
            <div className="text-center border-4 border-[#111] bg-white px-6 py-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] max-w-sm">
              <p className="font-pixel text-[9px] uppercase text-gray-400 mb-2">
                No active lobbies
              </p>
              <p className="text-[10px] text-gray-500">
                No lobbies are currently available. Please check back later.
              </p>
            </div>
          </div>
        ) : (
          <>
            {allLobbiesFull && (
              <div className="mb-4 p-4 bg-[#FFD84D]/30 border-2 border-[#111] shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
                <p className="font-pixel text-xs text-[#111] mb-2">
                  All lobbies are currently full!
                </p>
                <p className="text-[10px] text-gray-600">
                  Please wait for a spot to open up or try again later.
                </p>
              </div>
            )}

            {/* Permanent lobby — always pinned at top */}
            {predefined && (
              <div className="mb-3">
                <p className="font-pixel text-[8px] uppercase text-[#111]/40 tracking-widest mb-2">■ Default Lobby</p>
                {permanentLobby ? (
                  <LobbyCard
                    key={permanentLobby.lobby_id}
                    lobby={permanentLobby}
                    onJoin={onJoinLobby}
                    isCurrentLobby={permanentLobby.lobby_id === currentLobbyId}
                    isPermanent
                  />
                ) : (
                  <div className="border-4 border-[#111] bg-[#FFFBEA] p-4 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                    <p className="font-pixel text-[8px] uppercase text-gray-400">Main lobby unavailable</p>
                  </div>
                )}
              </div>
            )}

            {/* User-created lobbies */}
            {directory.lobbies.length > 0 && (
              <>
                {predefined && <p className="font-pixel text-[8px] uppercase text-[#111]/40 tracking-widest mb-2 mt-1">■ Other Lobbies</p>}
                <div className="flex flex-col gap-3">
                  {directory.lobbies.map((lobby) => (
                    <LobbyCard
                      key={lobby.lobby_id}
                      lobby={lobby}
                      onJoin={onJoinLobby}
                      isCurrentLobby={lobby.lobby_id === currentLobbyId}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </>
  );

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className={
          pageMode
            ? "hidden"
            : compact
              ? "fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
              : "fixed inset-0 z-40 bg-black/70 backdrop-blur-sm"
        }
        onClick={onClose}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className={
          pageMode
            ? "flex max-h-[calc(100vh-16rem)] flex-col bg-[#F7F1DD] border-4 border-[#111] shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
            : compact
              ? "fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
              : "fixed inset-4 md:inset-8 lg:inset-16 z-50 flex flex-col bg-[#F7F1DD] border-4 border-[#111] overflow-hidden shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
        }
        onClick={(e) => e.stopPropagation()}>
        {compact ? (
          <div className="lobby-directory-compact-shell flex w-[min(92vw,760px)] max-h-[80vh] flex-col bg-[#F7F1DD] border-4 border-[#111] overflow-hidden shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
            {content}
          </div>
        ) : (
          content
        )}
      </motion.div>

      <AnimatePresence>
        {createFormOpen && (
          <CreateLobbyForm
            onSubmit={handleCreateLobby}
            onCancel={() => {
              setCreateFormOpen(false);
              setCreateError("");
            }}
            loading={createLoading}
            error={createError}
          />
        )}
      </AnimatePresence>
    </>
  );
}
