import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import LobbyDirectoryPanel from '../components/LobbyDirectoryPanel';
import PixelNavBar from '../components/PixelNavBar';
import FloatingHearts from '../components/FloatingHearts';
import { createPublicLobby } from '../api/client';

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
        className="bg-[#F7F1DD] border-4 border-[#111] p-6 max-w-md w-full shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-[#111]">
          <h2 className="font-pixel text-sm text-[#111] uppercase">Create New Lobby</h2>
          <button
            onClick={onCancel}
            className="border-2 border-[#111] bg-white p-1 hover:bg-gray-100 transition-colors">
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4">
          <div>
            <label
              className="block text-xs font-pixel text-[#111] uppercase mb-2"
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
              className="w-full px-3 py-2 bg-white border-2 border-[#111] text-[#111] font-pixel text-xs focus:border-[#FFD84D] focus:outline-none"
            />
            <div className="text-[10px] text-gray-400 mt-1">
              {formData.name.length}/50 characters
            </div>
          </div>

          <div>
            <label
              className="block text-xs font-pixel text-[#111] uppercase mb-2"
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
              className="w-full px-3 py-2 bg-white border-2 border-[#111] text-[#111] font-pixel text-xs focus:border-[#FFD84D] focus:outline-none"
            />
            <div className="text-[10px] text-gray-400 mt-1">
              {formData.vibeTag.length}/30 characters
            </div>
          </div>

          <div className="border-2 border-[#111] bg-[#FFD84D]/30 px-3 py-2">
            <div className="text-xs font-pixel text-[#111] uppercase">Capacity</div>
            <div className="text-[10px] text-gray-600 mt-1">Fixed at 20 seats</div>
          </div>

          {error && (
            <div className="p-3 bg-red-100 border-2 border-red-400 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 px-4 py-2 bg-white border-4 border-[#111] text-[#111] font-pixel text-xs uppercase hover:bg-gray-50 transition-colors shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none duration-75">
              CANCEL
            </button>
            <button
              type="submit"
              disabled={
                loading || !formData.name.trim() || !formData.vibeTag.trim()
              }
              className="flex-1 px-4 py-2 bg-[#FFD84D] border-4 border-[#111] text-[#111] font-pixel text-xs uppercase hover:bg-[#ffe070] transition-colors shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed duration-75">
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2
                    size={12}
                    className="animate-spin"
                  />
                  CREATING...
                </span>
              ) : (
                "CREATE"
              )}
            </button>
          </div>
        </form>
      </div>
    </motion.div>
  );
}

export default function LobbyDirectoryPage() {
  const navigate = useNavigate();
  const [createFormOpen, setCreateFormOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [totalPairsMatched, setTotalPairsMatched] = useState(null);
  const [pairsLoading, setPairsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const fetchTotalPairs = async () => {
      try {
        const res = await fetch('/api/stats/matched-pairs');
        const data = await res.json();
        if (!cancelled) setTotalPairsMatched(data.totalPairsMatched ?? 0);
      } catch {
        if (!cancelled) setTotalPairsMatched(null);
      } finally {
        if (!cancelled) setPairsLoading(false);
      }
    };

    fetchTotalPairs();

    const interval = setInterval(fetchTotalPairs, 60_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const handleCreateLobby = async (formData) => {
    try {
      setCreateLoading(true);
      setCreateError("");
      const result = await createPublicLobby(formData);
      setCreateFormOpen(false);
      // Refresh directory by changing key
      setRefreshKey(prev => prev + 1);
      // Auto-join the created lobby
      if (result.lobby?.lobby_id) {
        navigate(`/lobby/${result.lobby.lobby_id}`, { state: { fromDirectory: true } });
      }
    } catch (err) {
      setCreateError(err.message || "Failed to create lobby");
    } finally {
      setCreateLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] relative overflow-hidden px-3 sm:px-6 pt-14 sm:pt-16 pb-24 bg-[#5DA9F6]">
      <PixelNavBar />
      {/* Floating pixel heart confetti */}
      <FloatingHearts count={8} />

      <div className="relative z-10 max-w-[1200px] mx-auto">
        <div className="mb-3 sm:mb-4">
          <button
            onClick={() => navigate('/public-space')}
            className="bg-white border-4 border-[#111] shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 font-pixel text-xs px-4 py-2"
          >
            Back
          </button>
        </div>

        <div className="mb-4 sm:mb-5 max-w-2xl">
          <p className="font-pixel text-[9px] uppercase tracking-[0.32em] text-black/50 mb-1.5">
            ■ PUBLIC LOBBY ■
          </p>
          <h1 className="font-pixel text-xl sm:text-2xl text-[#111] leading-tight">
            Pick a lobby, then jump in.
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-black/60 leading-relaxed max-w-xl">
            Browse active spaces, check their vibe, and create a new lobby when the room list is full.
          </p>
          {!pairsLoading && totalPairsMatched !== null && (
            <div className="mt-3 inline-flex items-center gap-2 border-4 border-[#111] bg-[#FFFBEA] px-3 py-2 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <span className="font-pixel text-[8px] uppercase text-[#111]">Total pairs matched</span>
              <span className="font-pixel text-sm text-[#111]">
                {totalPairsMatched.toLocaleString()}
              </span>
            </div>
          )}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <LobbyDirectoryPanel
            key={refreshKey}
            pageMode
            predefined
            onClose={() => navigate('/public-space')}
            onJoinLobby={(lobbyId) => navigate(`/lobby/${lobbyId}`, { state: { fromDirectory: true } })}
            currentLobbyId={null}
          />
        </motion.div>
      </div>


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
    </div>
  );
}
