import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PixelButton } from '../components/PixelUIComponents';
import LobbyDirectoryPanel from '../components/LobbyDirectoryPanel';

export default function LobbyDirectoryPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-[100dvh] relative overflow-hidden px-4 sm:px-8 py-6 sm:py-8 bg-[linear-gradient(180deg,#fdf7e6_0%,#f5fbff_48%,#d7ecff_100%)]">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-24 -left-20 h-56 w-56 rounded-full bg-[#ffe89a]/55 blur-3xl" />
        <div className="absolute top-24 right-[-4rem] h-64 w-64 rounded-full bg-[#9fd7ff]/35 blur-3xl" />
        <div className="absolute bottom-[-5rem] left-1/3 h-72 w-72 rounded-full bg-[#fff0c7]/55 blur-3xl" />
      </div>

      <div className="relative z-10 max-w-[1400px] mx-auto">
        <div className="mb-4 sm:mb-6">
          <PixelButton variant="secondary" onClick={() => navigate('/lobby')}>
            Back to Lobby
          </PixelButton>
        </div>

        <div className="mb-5 sm:mb-7 max-w-2xl">
          <p className="font-pixel text-[10px] uppercase tracking-[0.35em] text-ink/45 mb-2">
            Public Lobby
          </p>
          <h1 className="font-pixel text-2xl sm:text-3xl text-ink leading-tight">
            Pick a lobby, then jump in.
          </h1>
          <p className="mt-2 text-sm sm:text-base text-ink/60 leading-relaxed max-w-xl">
            Browse active spaces, check their vibe, and create a new lobby when the room list is full.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <LobbyDirectoryPanel
            pageMode
            onClose={() => navigate('/lobby')}
            onJoinLobby={(lobbyId) => navigate(`/lobby/${lobbyId}`)}
            currentLobbyId={null}
          />
        </motion.div>
      </div>
    </div>
  );
}