import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Users,
  Plus,
  Loader2,
  RefreshCw,
  Globe,
  Sparkles,
} from "lucide-react";
import { FaMars, FaVenus } from "react-icons/fa";
import { PixelButton, PixelPanel } from "./PixelUIComponents";
import {
  getLobbyDirectory,
  getActiveLobbies,
  createPublicLobby,
} from "../api/client";

function GenderBar({ male = 0, female = 0, other = 0, capacity = 20 }) {
  const total = male + female + other;
  const malePercent = total > 0 ? (male / capacity) * 100 : 0;
  const femalePercent = total > 0 ? (female / capacity) * 100 : 0;
  const otherPercent = total > 0 ? (other / capacity) * 100 : 0;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs mb-1 font-pixel">
        <div className="flex items-center gap-1">
          <FaMars
            className="text-blue-400"
            size={10}
          />
          <span>{male}</span>
        </div>
        <div className="flex items-center gap-1">
          <FaVenus
            className="text-pink-400"
            size={10}
          />
          <span>{female}</span>
        </div>
        {other > 0 && (
          <div className="flex items-center gap-1">
            <span className="text-purple-400">◆</span>
            <span>{other}</span>
          </div>
        )}
      </div>
      <div className="w-full h-2 bg-black/10 rounded-full overflow-hidden flex border border-black/5">
        {malePercent > 0 && (
          <div
            className="bg-blue-500"
            style={{ width: `${malePercent}%` }}
          />
        )}
        {femalePercent > 0 && (
          <div
            className="bg-pink-500"
            style={{ width: `${femalePercent}%` }}
          />
        )}
        {otherPercent > 0 && (
          <div
            className="bg-purple-500"
            style={{ width: `${otherPercent}%` }}
          />
        )}
      </div>
    </div>
  );
}

function LobbyCard({ lobby, onJoin, isCurrentLobby }) {
  const isFull = lobby.is_full || lobby.current_occupancy >= lobby.capacity;
  const isSystemGenerated = lobby.is_system_generated;
  const creatorName = lobby.creator_name || "System";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`border-2 ${
        isCurrentLobby
          ? "border-[#e0b600] bg-[#fff8dc]"
          : "border-black/10 bg-white"
      } rounded-[24px] p-3 sm:p-4 shadow-[0_10px_0_rgba(15,23,42,0.08)] hover:-translate-y-1 hover:shadow-[0_16px_24px_rgba(15,23,42,0.08)] transition-all`}>
      <div className="flex items-start justify-between mb-3 gap-2 sm:gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            {lobby.name ? (
              <h3 className="font-pixel text-xs sm:text-sm text-ink truncate max-w-[100px] xs:max-w-[140px] sm:max-w-none">
                {lobby.name}
              </h3>
            ) : (
              <h3 className="font-pixel text-xs sm:text-sm text-ink/50 truncate max-w-[100px] xs:max-w-[140px] sm:max-w-none">
                Lobby {lobby.lobby_id.slice(0, 6)}
              </h3>
            )}
            {isCurrentLobby && (
              <span className="px-1.5 py-0.5 bg-[#ffd84d] text-ink text-[7px] sm:text-[9px] font-pixel rounded-full border border-black/10 whitespace-nowrap flex-shrink-0">
                YOU'RE HERE
              </span>
            )}
          </div>
          {lobby.vibe_tag && (
            <div className="flex items-center gap-1 text-[10px] sm:text-xs text-ink/55 min-w-0">
              <Sparkles
                size={10}
                className="text-[#f3b400]"
              />
              <span className="truncate">{lobby.vibe_tag}</span>
            </div>
          )}
          {!isSystemGenerated && (
            <div className="text-[10px] sm:text-xs text-ink/45 mt-1 truncate">
              Created by {creatorName}
            </div>
          )}
        </div>
        <div className="text-right flex flex-col items-end min-w-[56px] sm:min-w-[64px] flex-shrink-0">
          <div
            className={`font-pixel text-xs sm:text-sm leading-none ${isFull ? "text-[#d34d4d]" : "text-[#2e8b57]"}`}>
            {lobby.current_occupancy}/{lobby.capacity}
          </div>
          <div className="text-[8px] sm:text-[10px] text-ink/45 leading-tight mt-0.5">
            {isFull ? "FULL" : `${lobby.available_seats} seats`}
          </div>
        </div>
      </div>

      {lobby.gender_breakdown && (
        <GenderBar
          male={lobby.gender_breakdown.male}
          female={lobby.gender_breakdown.female}
          other={lobby.gender_breakdown.other}
          capacity={lobby.capacity}
        />
      )}

      <div className="mt-3">
        {isFull ? (
          <button
            disabled
            className="w-full px-4 py-2 bg-black/5 text-ink/35 font-pixel text-xs rounded-[18px] cursor-not-allowed border border-black/5">
            FULL
          </button>
        ) : isCurrentLobby ? (
          <button
            disabled
            className="w-full px-4 py-2 bg-[#ffd84d] text-ink font-pixel text-xs rounded-[18px] cursor-default border border-black/10">
            CURRENT LOBBY
          </button>
        ) : (
          <PixelButton
            onClick={() => onJoin(lobby.lobby_id)}
            className="w-full"
            size="sm">
            JOIN
          </PixelButton>
        )}
      </div>
    </motion.div>
  );
}

function CreateLobbyForm({ onSubmit, onCancel, loading, error }) {
  const [formData, setFormData] = useState({
    name: "",
    vibeTag: "",
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      ...formData,
      capacity: 20,
      name: formData.name.trim(),
      vibeTag: formData.vibeTag.trim(),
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
        className="bg-white border-4 border-black/10 rounded-[28px] p-6 max-w-md w-full shadow-[0_24px_80px_rgba(15,23,42,0.18)]"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-pixel text-lg text-ink">Create New Lobby</h2>
          <button
            onClick={onCancel}
            className="text-ink/45 hover:text-ink transition-colors">
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4">
          <div>
            <label
              className="block text-sm font-pixel text-ink/70 mb-2"
              htmlFor="lobbyName">
              Lobby Name
            </label>
            <input
              id="lobbyName"
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              placeholder="e.g., Chill Vibes"
              maxLength={50}
              required
              className="w-full px-3 py-2 bg-[#f8fbff] border-2 border-black/10 rounded-[18px] text-ink font-pixel text-sm focus:border-[#88b9e8] focus:outline-none"
            />
            <div className="text-xs text-ink/40 mt-1">
              {formData.name.length}/50 characters
            </div>
          </div>

          <div>
            <label
              className="block text-sm font-pixel text-ink/70 mb-2"
              htmlFor="vibeTag">
              Vibe Tag
            </label>
            <input
              id="vibeTag"
              type="text"
              value={formData.vibeTag}
              onChange={(e) =>
                setFormData({ ...formData, vibeTag: e.target.value })
              }
              placeholder="e.g., music, gaming, study"
              maxLength={30}
              required
              className="w-full px-3 py-2 bg-[#f8fbff] border-2 border-black/10 rounded-[18px] text-ink font-pixel text-sm focus:border-[#88b9e8] focus:outline-none"
            />
            <div className="text-xs text-ink/40 mt-1">
              {formData.vibeTag.length}/30 characters
            </div>
          </div>

          <div className="rounded-[18px] border-2 border-black/10 bg-[#fff8dc] px-3 py-2">
            <div className="text-sm font-pixel text-ink">Capacity</div>
            <div className="text-xs text-ink/50 mt-1">Fixed at 20 seats</div>
          </div>

          {error && (
            <div className="p-3 bg-[#fff1f1] border border-[#f0b6b6] rounded-[18px] text-sm text-[#9b3737]">
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 px-4 py-2 bg-[#eef4fa] hover:bg-[#e2edf7] text-ink font-pixel text-sm rounded-[18px] transition-colors border border-black/10">
              CANCEL
            </button>
            <PixelButton
              type="submit"
              disabled={
                loading || !formData.name.trim() || !formData.vibeTag.trim()
              }
              className="flex-1">
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2
                    size={14}
                    className="animate-spin"
                  />
                  CREATING...
                </span>
              ) : (
                "CREATE"
              )}
            </PixelButton>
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
}) {
  const [directory, setDirectory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const loadDirectory = async (showRefreshing = false) => {
    try {
      if (showRefreshing) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");
      const data = pageMode
        ? await getActiveLobbies()
        : await getLobbyDirectory();
      if (pageMode) {
        const lobbies = Array.isArray(data?.lobbies) ? data.lobbies : [];
        setDirectory({
          lobbies,
          network_stats: {
            total_users_online: lobbies.reduce(
              (sum, lobby) => sum + Number(lobby.current_occupancy || 0),
              0,
            ),
            total_lobbies: lobbies.length,
            active_lobbies: lobbies.filter(
              (lobby) => Number(lobby.current_occupancy || 0) > 0,
            ).length,
            available_seats: lobbies.reduce(
              (sum, lobby) => sum + Number(lobby.available_seats || 0),
              0,
            ),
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
    // Refresh every 10 seconds
    const interval = setInterval(() => loadDirectory(true), 10000);
    return () => clearInterval(interval);
  }, []);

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

  const allLobbiesFull = directory?.lobbies?.every(
    (l) => l.is_full || l.current_occupancy >= l.capacity,
  );

  const useLightTheme = pageMode || compact;

  const content = (
    <>
      {/* Header */}
      <div
        className={`flex items-center justify-between p-2.5 sm:p-3 border-b-2 ${useLightTheme ? "border-ink/20 bg-cloud/95 backdrop-blur" : "border-gray-700 bg-gray-800"}`}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Globe
            className={useLightTheme ? "text-[#4a90e2]" : "text-blue-400"}
            size={20}
          />
          <div className="min-w-0">
            <h2
              className={`font-pixel text-[11px] sm:text-xs md:text-sm ${useLightTheme ? "text-ink" : "text-white"} leading-none`}>
              Lobby Directory
            </h2>
            {directory?.network_stats && (
              <div
                className={`text-[8px] sm:text-[9px] font-pixel mt-1 ${useLightTheme ? "text-ink/50" : "text-gray-400"} leading-tight`}>
                {directory.network_stats.total_users_online} users online •{" "}
                {directory.network_stats.active_lobbies} active lobbies
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            onClick={() => loadDirectory(true)}
            disabled={refreshing}
            className={`p-1.5 rounded transition-colors ${useLightTheme ? "text-ink/45 hover:bg-black/5 hover:text-ink" : "text-gray-400 hover:bg-gray-700 hover:text-white"}`}
            title="Refresh">
            <RefreshCw
              size={14}
              className={refreshing ? "animate-spin" : ""}
            />
          </button>
          <button
            onClick={onClose}
            className={`p-1.5 rounded transition-colors ${useLightTheme ? "text-ink/45 hover:bg-black/5 hover:text-ink" : "text-gray-400 hover:bg-gray-700 hover:text-white"}`}>
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div
        className={`flex-1 overflow-y-auto p-3 sm:p-4 ${useLightTheme ? "bg-gradient-to-b from-[#f8fbff] to-[#eef6ff]" : ""}`}>
        {loading && !directory ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="rounded-full bg-white/80 p-3 border border-black/5 shadow-sm">
              <Loader2
                size={32}
                className="animate-spin text-[#4a90e2]"
              />
            </div>
            <p className="font-pixel text-sm text-ink/55">
              Loading lobbies...
            </p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="text-center rounded-[24px] bg-white/80 border border-[#f0b6b6] px-5 py-4 shadow-sm">
              <p className="font-pixel text-sm mb-2">
                Failed to load lobbies
              </p>
              <p className="text-xs text-ink/50">{error}</p>
            </div>
            <PixelButton onClick={() => loadDirectory()}>
              Try Again
            </PixelButton>
          </div>
        ) : !directory?.lobbies?.length ? (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="rounded-full bg-white/85 p-4 border border-black/5 shadow-sm">
              <Users
                size={48}
                className="text-[#88b9e8]"
              />
            </div>
            <div className="text-center bg-white/70 border border-black/5 rounded-[24px] px-6 py-5 shadow-sm max-w-sm">
              <p className="font-pixel text-sm text-ink mb-2">
                No active lobbies
              </p>
              <p className="text-xs text-ink/55 mb-4">
                Be the first to create one!
              </p>
              <PixelButton onClick={() => setCreateFormOpen(true)}>
                <Plus
                  size={16}
                  className="inline mr-2"
                />
                Create Lobby
              </PixelButton>
            </div>
          </div>
        ) : (
          <>
            {allLobbiesFull && (
              <div className="mb-4 p-4 bg-[#fff6d8] border-2 border-[#f0cc60] rounded-[24px] shadow-sm">
                <p className="font-pixel text-sm text-ink mb-2">
                  All lobbies are currently full!
                </p>
                <p className="text-xs text-ink/55 mb-3">
                  Create your own lobby to get started.
                </p>
                <PixelButton
                  onClick={() => setCreateFormOpen(true)}
                  size="sm">
                  <Plus
                    size={14}
                    className="inline mr-2"
                  />
                  Create New Lobby
                </PixelButton>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
      </div>

      {/* Footer */}
      {directory?.lobbies?.length > 0 && !allLobbiesFull && (
        <div
          className={`p-4 border-t-2 ${useLightTheme ? "border-ink/20 bg-cloud/95 backdrop-blur" : "border-gray-700 bg-gray-800"}`}>
          <PixelButton
            onClick={() => setCreateFormOpen(true)}
            className="w-full leading-normal text-[10px] sm:text-xs py-2.5 sm:py-3.5">
            <Plus
              size={14}
              className="inline mr-1"
            />
            Create Your Own Lobby
          </PixelButton>
        </div>
      )}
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
            ? "flex h-[calc(100dvh-6rem)] max-h-[calc(100dvh-6rem)] flex-col bg-white border-4 border-black/10 rounded-[26px] overflow-hidden shadow-[0_18px_60px_rgba(15,23,42,0.14)]"
            : compact
              ? "fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
              : "fixed inset-4 md:inset-8 lg:inset-16 z-50 flex flex-col bg-gray-900 border-4 border-gray-700 rounded-lg overflow-hidden"
        }
        onClick={(e) => e.stopPropagation()}>
        {compact ? (
          <div className="flex w-[min(92vw,760px)] max-h-[80vh] flex-col bg-cloud border-4 border-ink rounded-lg overflow-hidden shadow-neo-lg">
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
