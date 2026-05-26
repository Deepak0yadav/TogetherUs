import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { acceptLobbyInvite, getLobbyInvite } from '../api/client';
import { getProfileAvatarSrc, getProfileInitial } from '../lib/profileAvatar';

export default function LobbyInviteRedirect() {
  const { inviteCode } = useParams();
  const navigate = useNavigate();

  const [invite, setInvite] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error' | 'accepting'
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    getLobbyInvite(inviteCode)
      .then((data) => {
        setInvite(data.invite);
        setStatus('ready');
      })
      .catch((err) => {
        setErrorMsg(err.message || 'Invite not found or expired');
        setStatus('error');
      });
  }, [inviteCode]);

  async function handleJoinLobby() {
    if (invite?.isOwnInvite) {
      navigate('/lobby', { replace: true });
      return;
    }

    setStatus('accepting');
    setErrorMsg('');
    try {
      const data = await acceptLobbyInvite(inviteCode);
      if (data?.roomUrl) {
        navigate(data.roomUrl, {
          replace: true,
          state: { autoJoin: true, lobbyInviteRoom: true },
        });
      } else {
        navigate(
          `/home?autoJoin=1&inviteSession=1&privateRoomId=${encodeURIComponent(String(data.roomId || ''))}`,
          {
            replace: true,
            state: { autoJoin: true, lobbyInviteRoom: true },
          }
        );
      }
    } catch (err) {
      setErrorMsg(err.message || 'Invite not found or expired');
      setStatus('error');
    }
  }

  function handleDecline() {
    navigate(-1);
  }

  if (status === 'loading') {
    return (
      <div className="w-screen h-screen bg-[#1a1a2e] flex items-center justify-center">
        <span className="text-white/50 text-sm font-mono">Loading invite...</span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="w-screen h-screen bg-[#1a1a2e] flex flex-col items-center justify-center gap-4">
        <p className="text-red-400 text-sm font-mono">{errorMsg}</p>
        <button
          onClick={() => navigate('/lobby')}
          className="font-pixel text-[10px] uppercase px-4 py-2 border-4 border-ink bg-cloud text-ink shadow-neo-sm leading-none hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 transition-all duration-100"
        >
          Go to Lobby
        </button>
      </div>
    );
  }

  const { fromProfile, expiresIn } = invite;
  const minutesLeft = Math.floor(expiresIn / 60);
  const avatarSrc = getProfileAvatarSrc(fromProfile);

  return (
    <div className="w-screen h-screen bg-[#1a1a2e] flex items-center justify-center p-4">
      <div className="flex flex-col items-center gap-5 max-w-sm w-full border-4 border-ink bg-cloud shadow-neo p-6">
        <span className="font-pixel text-[11px] uppercase text-ink leading-none">Lobby Invite</span>

        {avatarSrc ? (
          <img
            src={avatarSrc}
            alt={fromProfile.display_name}
            className="w-20 h-20 rounded-full border-4 border-ink object-cover"
          />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-ink bg-[#111] font-pixel text-sm uppercase text-white">
            {getProfileInitial(fromProfile)}
          </div>
        )}

        <div className="flex flex-col items-center gap-1 text-center">
          <span className="font-pixel text-[13px] text-ink leading-none">
            {fromProfile?.display_name || 'Someone'}
          </span>
          {fromProfile?.age && fromProfile?.city_region && (
            <span className="font-pixel text-[9px] text-ink/60 leading-none">
              {fromProfile.age} · {fromProfile.city_region}
            </span>
          )}
          {fromProfile?.bio && (
            <p className="text-[11px] text-ink/70 mt-1 font-mono leading-snug line-clamp-3">
              {fromProfile.bio}
            </p>
          )}
        </div>

        {expiresIn > 0 && (
          <span className="font-pixel text-[9px] text-ink/50 uppercase leading-none">
            Expires in {minutesLeft > 0 ? `${minutesLeft}m` : `${expiresIn}s`}
          </span>
        )}

        <div className="flex gap-3 w-full">
          <button
            onClick={handleDecline}
            className="flex-1 font-pixel text-[10px] uppercase px-3 py-2.5 border-4 border-ink bg-cloud text-ink shadow-neo-sm leading-none hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 transition-all duration-100"
          >
            Decline
          </button>
          <button
            onClick={handleJoinLobby}
            disabled={status === 'accepting'}
            className="flex-1 font-pixel text-[10px] uppercase px-3 py-2.5 border-4 border-ink bg-ink text-cloud shadow-neo-sm leading-none hover:-translate-y-0.5 hover:shadow-neo active:translate-y-0.5 transition-all duration-100 disabled:opacity-50 disabled:pointer-events-none"
          >
            {status === 'accepting' ? 'Joining...' : invite?.isOwnInvite ? 'Go to Lobby' : 'Join Lobby'}
          </button>
        </div>
      </div>
    </div>
  );
}
