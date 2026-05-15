import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Phaser from 'phaser';
import { LobbyScene } from '../game/LobbyScene';
import { pickLobbySpawnPoint } from '../game/lobbyMapData';
import { useLobbySocket } from '../hooks/useLobbySocket';
import LobbyProfileCard from '../components/LobbyProfileCard';
import LobbyInvitePopup from '../components/LobbyInvitePopup';
import { useAuthStore } from '../store/authStore';
import { getMyPublicProfile, createLobbyInvite } from '../api/client';
import { AnimatePresence, motion } from 'framer-motion';
import { Users, LogOut, Copy, Check, Share2, Loader2 } from 'lucide-react';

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

  // Pending outgoing invite: { roomId, displayName }
  const [pendingInvite, setPendingInvite] = useState(null);
  // Invite status toast: 'declined' | 'expired' | null
  const [inviteStatus, setInviteStatus] = useState(null);
  const [codeCopied, setCodeCopied] = useState(false);
  // Link invite: { inviteCode, expiresIn } | null
  const [linkInvite, setLinkInvite] = useState(null);
  const [linkInviteLoading, setLinkInviteLoading] = useState(false);

  const [mapReady, setMapReady] = useState(false);

  // Lobby users snapshot (userId -> data)
  const usersRef = useRef(new Map());
  // Random spawn position chosen at join time; shared with the Phaser scene as a hint
  const mySpawnRef = useRef(null);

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
    const alreadyKnown = usersRef.current.has(data.userId);
    if (!alreadyKnown) setOnlineCount((c) => c + 1);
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
    setPendingInvite(null);
    navigate(`/trial-room/${roomId}`);
  }, [navigate]);

  const handleInviteDeclined = useCallback(() => {
    setPendingInvite(null);
    setInviteStatus('declined');
    setTimeout(() => setInviteStatus(null), 3500);
  }, []);

  const handleInviteExpired = useCallback(() => {
    setPendingInvite(null);
    setInviteStatus('expired');
    setTimeout(() => setInviteStatus(null), 3500);
  }, []);

  const { connected, joinLobby, leaveLobby, sendMove, getProfile, sendInvite, respondToInvite } = useLobbySocket({
    onSnapshot: handleSnapshot,
    onUserJoined: handleUserJoined,
    onUserMoved: handleUserMoved,
    onUserLeft: handleUserLeft,
    onInviteReceived: handleInviteReceived,
    onInviteAccepted: handleInviteAccepted,
    onInviteDeclined: handleInviteDeclined,
    onInviteExpired: handleInviteExpired,
  });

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
        // Use the pre-computed random spawn hint if available; scene validates and may pick another
        const hint = mySpawnRef.current;
        scene.spawnMyAvatar(user.id, avatarId, hint?.x, hint?.y);
        usersRef.current.forEach((u) => {
          if (u.userId === user?.id) return;
          scene.spawnRemoteAvatar(u.userId, u.avatarId, u.x, u.y, u.displayName, u.vibeTag);
        });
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
    // Pick a random valid spawn, avoiding tiles near already-connected users
    const occupied = [...usersRef.current.values()].map((u) => ({ x: u.x, y: u.y }));
    const spawn = pickLobbySpawnPoint(occupied);
    mySpawnRef.current = spawn;
    const myAvatarId = myProfile?.gender === 'female' ? 'girl2' : 'boy2';
    joinLobby({ avatarId: myAvatarId, x: spawn.x, y: spawn.y }).catch(() => {});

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
        setPendingInvite({ roomId: res.roomId, displayName: cardProfile.display_name || 'them' });
        setCardProfile(null);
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

  return (
    <div className="w-screen h-screen bg-[#1a1a2e] overflow-hidden relative">
      {/* Phaser canvas container — offset below the pixel navbar (navbar ~48px + 4px border) */}
      <div ref={canvasRef} className="absolute inset-0 top-[52px]" />

      {/* Map loading overlay — hidden once Phaser scene.create() fires */}
      {!mapReady && (
        <div className="absolute inset-0 bg-[#1a1a2e] flex flex-col items-center justify-center z-20 pointer-events-none">
          <div className="text-white/70 text-sm font-mono mb-2">Building lobby map...</div>
          <div className="w-48 h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-purple-500 rounded-full animate-pulse w-1/2" />
          </div>
        </div>
      )}

      {/* HUD top bar — pixel style matching /home */}
      <div
        className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-2 z-10 bg-cloud border-b-4 border-ink gap-3"
        style={{ boxShadow: '0 4px 0 rgba(0,0,0,0.12)' }}
      >
        {/* Left: lobby label + online count */}
        <div className="flex items-center gap-3 flex-shrink-0">
          <span className="font-pixel text-[11px] uppercase text-ink leading-none">
            Lobby
          </span>
          <div className="flex items-center gap-1.5 px-3 py-1.5 border-4 border-ink bg-cloud shadow-neo-sm">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
            <Users size={11} className="text-ink/70" />
            <span className="font-pixel text-[10px] text-ink leading-none">{onlineCount} online</span>
          </div>
        </div>

        {/* Centre: unique invite link */}
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0">
          {linkInvite ? (
            <>
              <span className="font-pixel text-[10px] uppercase px-3 py-1.5 border-4 border-ink bg-[#e8f4ff] text-ink shadow-neo-sm leading-none tracking-widest hidden sm:block truncate max-w-[220px]">
                {`${window.location.origin}/lobby/invite/${linkInvite.inviteCode}`}
              </span>
              <button
                onClick={async () => {
                  await navigator.clipboard.writeText(`${window.location.origin}/lobby/invite/${linkInvite.inviteCode}`);
                  setCodeCopied(true);
                  setTimeout(() => setCodeCopied(false), 2000);
                }}
                className="flex items-center gap-1 font-pixel text-[9px] uppercase px-2.5 py-1.5 border-4 border-ink bg-cloud text-ink shadow-neo-sm leading-none hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 active:translate-x-0.5 active:shadow-none transition-all duration-100"
              >
                {codeCopied ? <Check size={10} /> : <Copy size={10} />}
                {codeCopied ? 'Copied' : 'Copy'}
              </button>
              <button
                onClick={async () => {
                  const url = `${window.location.origin}/lobby/invite/${linkInvite.inviteCode}`;
                  if (navigator.share) {
                    try { await navigator.share({ title: 'Join me in the TogetherUs Lobby', url }); return; } catch { /* cancelled */ }
                  }
                  await navigator.clipboard.writeText(url);
                  setCodeCopied(true);
                  setTimeout(() => setCodeCopied(false), 2000);
                }}
                className="flex items-center gap-1.5 font-pixel text-[9px] uppercase px-2.5 py-1.5 border-4 border-ink bg-ink text-cloud shadow-neo-sm leading-none hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 active:translate-x-0.5 active:shadow-none transition-all duration-100"
              >
                <Share2 size={10} />
                Share
              </button>
            </>
          ) : (
            <button
              disabled={linkInviteLoading}
              onClick={async () => {
                setLinkInviteLoading(true);
                try {
                  const data = await createLobbyInvite();
                  setLinkInvite({ inviteCode: data.inviteCode, expiresIn: data.expiresIn });
                } catch { /* best effort */ }
                finally { setLinkInviteLoading(false); }
              }}
              className="flex items-center gap-1.5 font-pixel text-[9px] uppercase px-2.5 py-1.5 border-4 border-ink bg-ink text-cloud shadow-neo-sm leading-none hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 active:translate-x-0.5 active:shadow-none transition-all duration-100 disabled:opacity-50 disabled:pointer-events-none"
            >
              {linkInviteLoading ? <Loader2 size={10} className="animate-spin" /> : <Share2 size={10} />}
              Invite Link
            </button>
          )}
        </div>

        {/* Right: name chip + leave */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="font-pixel text-[10px] uppercase px-3 py-1.5 border-4 border-ink bg-cloud text-ink shadow-neo-sm leading-none truncate max-w-[120px]">
            {myProfile?.display_name || user?.name || ''}
          </span>
          <button
            onClick={() => { leaveLobby(); navigate(-1); }}
            className="font-pixel text-[10px] uppercase px-3 py-1.5 border-4 border-ink bg-cloud text-ink shadow-neo-sm leading-none flex items-center gap-1.5 hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 active:translate-x-0.5 active:shadow-none transition-all duration-100"
          >
            <LogOut size={11} />
            Leave
          </button>
        </div>
      </div>

      {/* Pending trial-room invite pill + status toast */}
      <AnimatePresence>
        {(pendingInvite || inviteStatus) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute top-[60px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 border-4 border-ink bg-cloud shadow-neo"
          >
            {pendingInvite && !inviteStatus && (
              <>
                <div className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
                <span className="font-pixel text-[9px] uppercase text-ink leading-none">
                  Waiting for {pendingInvite.displayName}...
                </span>
              </>
            )}
            {inviteStatus && (
              <span className="font-pixel text-[9px] uppercase text-ink leading-none">
                {inviteStatus === 'declined' ? 'Invite declined' : 'Invite expired — no response'}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Controls hint */}
      <div
        className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl text-white/40 text-xs font-mono pointer-events-none"
        style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(6px)' }}
      >
        WASD / Arrow keys to move · Click avatars to view profiles
      </div>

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
  );
}
