import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Phaser from 'phaser';
import { LobbyScene } from '../game/LobbyScene';
import { getLobbySpawnPoint } from '../game/lobbyMapData';
import { useLobbySocket } from '../hooks/useLobbySocket';
import LobbyProfileCard from '../components/LobbyProfileCard';
import LobbyInvitePopup from '../components/LobbyInvitePopup';
import { useAuthStore } from '../store/authStore';
import { getMyPublicProfile } from '../api/client';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, X, Home, CalendarDays } from 'lucide-react';
import { PixelButton } from '../components/PixelUIComponents';
import ExitFeedbackModal from '../components/ExitFeedbackModal';

export default function LobbyPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const gameRef = useRef(null);
  const sceneRef = useRef(null);
  const canvasRef = useRef(null);

  const [myProfile, setMyProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);

  // Profile card state (clicked avatar)
  const [cardProfile, setCardProfile] = useState(null);
  const [cardLoading, setCardLoading] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState('');

  // Incoming invite state
  const [incomingInvite, setIncomingInvite] = useState(null);

  // Online count
  const [onlineCount, setOnlineCount] = useState(0);

  const [mapReady, setMapReady] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitIntent, setExitIntent] = useState(null);

  const interceptExit = useCallback((intent) => {
    setExitIntent(intent);
    setExitModalOpen(true);
  }, []);

  // Lobby users snapshot (userId -> data)
  const usersRef = useRef(new Map());

  const handleSnapshot = useCallback((users) => {
    usersRef.current = new Map(users.map((u) => [u.userId, u]));
    setOnlineCount(users.length);
    const scene = sceneRef.current;
    if (!scene) return;
    users.forEach((u) => {
      if (u.userId === user?.id) return;
      scene.spawnRemoteAvatar(u.userId, u.avatarId, u.x, u.y, u.displayName, u.vibeTag);
    });
  }, [user?.id]);

  const handleUserJoined = useCallback((data) => {
    if (data.userId === user?.id) return;
    setOnlineCount((c) => c + 1);
    sceneRef.current?.spawnRemoteAvatar(data.userId, data.avatarId, data.x, data.y, data.displayName, data.vibeTag);
    usersRef.current.set(data.userId, data);
  }, [user?.id]);

  const handleUserMoved = useCallback((data) => {
    if (data.userId === user?.id) return;
    sceneRef.current?.updateRemoteAvatar(data.userId, data.x, data.y, data.direction);
    const existing = usersRef.current.get(data.userId);
    if (existing) usersRef.current.set(data.userId, { ...existing, x: data.x, y: data.y });
  }, [user?.id]);

  const handleUserLeft = useCallback((userId) => {
    if (userId === user?.id) return;
    setOnlineCount((c) => Math.max(0, c - 1));
    sceneRef.current?.removeRemoteAvatar(userId);
    usersRef.current.delete(userId);
  }, [user?.id]);

  const handleInviteReceived = useCallback((data) => {
    setIncomingInvite(data);
  }, []);

  const handleInviteAccepted = useCallback((roomId) => {
    navigate(`/trial-room/${roomId}`);
  }, [navigate]);

  const { connected, joinLobby, leaveLobby, sendMove, getProfile, sendInvite, respondToInvite } = useLobbySocket({
    onSnapshot: handleSnapshot,
    onUserJoined: handleUserJoined,
    onUserMoved: handleUserMoved,
    onUserLeft: handleUserLeft,
    onInviteReceived: handleInviteReceived,
    onInviteAccepted: handleInviteAccepted,
  });

  const handleExitConfirm = useCallback(() => {
    const intent = exitIntent;
    setExitModalOpen(false);
    setExitIntent(null);
    if (intent === 'leave') {
      leaveLobby();
      navigate(-1);
    } else if (intent === 'logout') {
      leaveLobby();
      useAuthStore.getState().logout();
    }
  }, [exitIntent, leaveLobby, navigate]);

  // Load own public profile
  useEffect(() => {
    getMyPublicProfile()
      .then((res) => {
        if (!res?.profile?.is_complete) {
          navigate('/public-room');
          return;
        }
        setMyProfile(res.profile);
      })
      .catch(() => navigate('/public-room'))
      .finally(() => setProfileLoading(false));
  }, []);

  // Init Phaser once profile is loaded
  useEffect(() => {
    if (profileLoading || !myProfile || !canvasRef.current) return;

    const config = {
      type: Phaser.AUTO,
      parent: canvasRef.current,
      width: canvasRef.current.clientWidth || 800,
      height: canvasRef.current.clientHeight || 600,
      backgroundColor: '#4a7c59',
      pixelArt: true,
      physics: { default: 'arcade', arcade: { debug: false } },
      scene: LobbyScene,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;

    game.events.once(Phaser.Core.Events.READY, () => {
      const scene = game.scene.getScene('LobbyScene');
      sceneRef.current = scene;

      const avatarId = myProfile.gender === 'female' ? 'girl2' : 'boy2';

      // scene.scene.restart(data) triggers the full init→preload→create lifecycle with data
      scene.scene.restart({
        userId: user.id,
        onAvatarClick: (uid) => handleAvatarClickRef.current(uid),
        onMove: (pos) => sendMove(pos),
      });

      scene.events.once('create', () => {
        setMapReady(true);
        const { x: spawnX, y: spawnY } = getLobbySpawnPoint();
        scene.spawnMyAvatar(user.id, avatarId, spawnX, spawnY);
      });
    });

    return () => {
      game.destroy(true);
      gameRef.current = null;
      sceneRef.current = null;
    };
  }, [profileLoading, myProfile]);

  // Join lobby socket once connected + profile ready
  useEffect(() => {
    if (!connected || !myProfile) return;
    const { x: spawnX, y: spawnY } = getLobbySpawnPoint();
    const myAvatarId = myProfile?.gender === 'female' ? 'girl2' : 'boy2';
    joinLobby({ avatarId: myAvatarId, x: spawnX, y: spawnY }).catch(() => {});

    return () => leaveLobby();
  }, [connected, myProfile]);

  const handleAvatarClick = useCallback(async (targetUserId) => {
    setCardLoading(true);
    setInviteError('');
    try {
      const profile = await getProfile(targetUserId);
      // normalise to user_id so invite handler has a consistent field
      setCardProfile({ ...profile, user_id: profile.user_id || targetUserId });
    } catch {
      // avatar no longer in lobby
    } finally {
      setCardLoading(false);
    }
  }, [getProfile]);

  // Stable ref so Phaser scene always calls the latest callback without re-init
  const handleAvatarClickRef = useRef(handleAvatarClick);
  useEffect(() => { handleAvatarClickRef.current = handleAvatarClick; }, [handleAvatarClick]);

  const handleSendInvite = useCallback(async () => {
    if (!cardProfile) return;
    setInviteLoading(true);
    setInviteError('');
    try {
      const res = await sendInvite(cardProfile.user_id);
      if (res?.roomId) {
        setCardProfile(null);
        // Wait for lobby:invite_accepted event to redirect
      }
    } catch (err) {
      setInviteError(err.message || 'Could not send invite');
    } finally {
      setInviteLoading(false);
    }
  }, [cardProfile, sendInvite]);

  const handleAcceptInvite = useCallback(async () => {
    if (!incomingInvite) return;
    try {
      const res = await respondToInvite(incomingInvite.roomId, true);
      setIncomingInvite(null);
      if (res?.roomId) navigate(`/trial-room/${res.roomId}`);
    } catch {
      setIncomingInvite(null);
    }
  }, [incomingInvite, respondToInvite, navigate]);

  const handleDeclineInvite = useCallback(async () => {
    if (!incomingInvite) return;
    await respondToInvite(incomingInvite.roomId, false).catch(() => {});
    setIncomingInvite(null);
  }, [incomingInvite, respondToInvite]);

  if (profileLoading) {
    return (
      <div className="w-screen h-screen bg-[#1a1a2e] flex items-center justify-center">
        <div className="text-white/50 text-sm font-mono">Loading lobby...</div>
      </div>
    );
  }

  const displayName = (
    myProfile?.display_name ||
    user?.name ||
    user?.email?.split('@')[0] ||
    'Explorer'
  ).split(' ')[0];

  return (
    <div className="w-screen h-screen bg-[#1a1a2e] overflow-hidden flex flex-col">
      {/* ── Pixel-art top bar (matches private room GameHUD style) ── */}
      <div className="flex-shrink-0 h-11 sm:h-12 bg-cloud border-b-4 border-ink flex items-center justify-between px-2 sm:px-3 md:px-4 box-border relative z-50">
        {/* Left: Lobby label */}
        <div className="flex items-center gap-1.5 min-w-[20px] overflow-hidden">
          <span className="w-2 h-2 bg-grass border-2 border-ink flex-shrink-0" />
          <span className="font-pixel text-[10px] sm:text-[11px] md:text-[12px] text-ink whitespace-nowrap">
            Lobby
          </span>
        </div>

        {/* Center: Online status + navigation buttons */}
        <div className="flex items-center gap-1 sm:gap-2">
          <span className="hidden md:inline font-pixel text-[7px] md:text-[8px] text-ink tracking-wide uppercase mr-0.5">
            Online
          </span>
          <div className="hidden md:flex h-7 bg-sky/20 border-2 border-ink text-ink text-[8px] md:text-[9px] font-bold px-1.5 min-w-[32px] items-center justify-center font-pixel tracking-wider">
            {onlineCount}
          </div>
          <div className="hidden sm:block w-[2px] h-4 bg-ink mx-0.5" />
          <PixelButton
            onClick={() => navigate('/home')}
            variant="action"
            className="text-[8px] md:text-[9px] py-0.5 shadow-neo-sm h-7 px-2 sm:px-2.5 flex items-center justify-center gap-1"
          >
            <Home size={12} />
            <span className="hidden sm:inline">Your Space</span>
          </PixelButton>
          <PixelButton
            onClick={() => navigate('/public-space')}
            variant="primary"
            className="text-[8px] md:text-[9px] py-0.5 shadow-neo-sm h-7 px-2 sm:px-2.5 flex items-center justify-center gap-1"
          >
            <CalendarDays size={12} />
            <span className="hidden sm:inline">Events</span>
          </PixelButton>
        </div>

        {/* Right: Profile pill + action buttons */}
        <div className="flex items-center gap-1 sm:gap-2">
          {/* Profile pill */}
          <div className="flex items-center bg-sky/20 border-2 border-ink px-1 md:px-2 py-1 gap-1 md:gap-2 cursor-default">
            <div className="relative">
              <div className="w-5 h-5 md:w-6 md:h-6 bg-action border-2 border-ink flex items-center justify-center text-[9px] md:text-[10px] font-bold text-cloud flex-shrink-0 font-pixel">
                {displayName[0]?.toUpperCase()}
              </div>
              <div className={`absolute -bottom-0.5 -right-0.5 w-1.5 h-1.5 md:w-2 md:h-2 border border-ink ${connected ? 'bg-grass' : 'bg-alert'}`} />
            </div>
            <span className="hidden sm:inline text-ink text-[9px] font-bold whitespace-nowrap font-pixel">
              {displayName}
            </span>
            <div className="w-[2px] h-4 bg-ink hidden md:block" />
            <span className={`hidden md:inline font-pixel text-[7px] whitespace-nowrap ${connected ? 'text-ink/60' : 'text-alert'}`}>
              {connected ? 'Connected' : 'Connecting'}
            </span>
          </div>

          {/* Leave button */}
          <PixelButton
            onClick={() => interceptExit('leave')}
            variant="danger"
            className="!px-0 !py-0 w-7 h-7 sm:w-8 sm:h-8 shadow-neo-sm flex items-center justify-center"
            title="Leave lobby"
          >
            <X size={15} strokeWidth={3} className="text-cloud" />
          </PixelButton>

          {/* Logout button */}
          <PixelButton
            onClick={() => interceptExit('logout')}
            variant="secondary"
            className="!px-0 !py-0 w-7 h-7 sm:w-8 sm:h-8 shadow-neo-sm flex items-center justify-center"
            title="Logout"
          >
            <LogOut size={15} strokeWidth={3} className="text-ink" />
          </PixelButton>
        </div>
      </div>

      {/* Game canvas + overlays */}
      <div className="flex-1 relative overflow-hidden">
        {/* Phaser canvas container */}
        <div ref={canvasRef} className="w-full h-full" />

        {/* Map loading overlay — hidden once Phaser scene.create() fires */}
        {!mapReady && (
          <div className="absolute inset-0 bg-[#1a1a2e] flex flex-col items-center justify-center z-20 pointer-events-none">
            <div className="text-white/70 text-sm font-mono mb-2">Building lobby map...</div>
            <div className="w-48 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-purple-500 rounded-full animate-pulse w-1/2" />
            </div>
          </div>
        )}

        {/* Invite error toast */}
        <AnimatePresence>
          {inviteError && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="absolute bottom-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl text-sm text-red-300"
              style={{ background: 'rgba(200,50,50,0.2)', border: '1px solid rgba(200,50,50,0.3)' }}
            >
              {inviteError}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Profile card popup */}
        <AnimatePresence>
          {cardProfile && (
            <LobbyProfileCard
              profile={cardProfile}
              myProfile={myProfile}
              loading={inviteLoading}
              onInvite={handleSendInvite}
              onClose={() => { setCardProfile(null); setInviteError(''); }}
            />
          )}
        </AnimatePresence>

        {/* Incoming invite popup */}
        <AnimatePresence>
          {incomingInvite && (
            <LobbyInvitePopup
              invite={incomingInvite}
              onAccept={handleAcceptInvite}
              onDecline={handleDeclineInvite}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Exit-intent feedback modal */}
      <ExitFeedbackModal
        isOpen={exitModalOpen}
        onConfirmExit={handleExitConfirm}
        onClose={() => {
          setExitModalOpen(false);
          setExitIntent(null);
        }}
      />
    </div>
  );
}
