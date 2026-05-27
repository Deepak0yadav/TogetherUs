import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { updateProfile, getMyPublicProfile } from '../api/client';
import CharacterSelect from '../components/CharacterSelect';

export default function CharacterSelectPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const setAuth = useAuthStore((s) => s.setAuth);

  const [gender, setGender] = useState(user?.gender || null);
  const [profileName, setProfileName] = useState(user?.name || '');
  // Start directly on 'character' if gender already known; otherwise fetch profile first
  const [step, setStep] = useState(() =>
    (user?.gender === 'male' || user?.gender === 'female') ? 'character' : 'loading'
  );

  useEffect(() => {
    if (step !== 'loading') return;
    getMyPublicProfile()
      .then((res) => {
        const g = res?.profile?.gender;
        const n = res?.profile?.name || res?.profile?.displayName;
        if (n) setProfileName(n);
        if (g === 'male' || g === 'female') {
          setGender(g);
          setStep('character');
        } else {
          setStep('gender');
        }
      })
      .catch(() => setStep('gender'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleGenderPick(g) {
    setGender(g);
    setStep('character');
    // Best-effort persist so it's available on reload
    updateProfile({ gender: g }).catch(() => {});
  }

  async function handleSelect(c) {
    try {
      localStorage.setItem('togetheros-character', JSON.stringify(c));
      const profile = await updateProfile({
        name: c.name,
        gender: c.gender,
        selectedCharacterId: c.selectedCharacterId,
      });
      const { token: profileToken, ...nextUser } = profile || {};
      if (nextUser?.id) {
        setAuth(nextUser, profileToken || token);
      }
    } catch {
      // localStorage save succeeded; DB sync failed but navigation should still proceed
    }
    navigate('/home', { replace: true });
  }

  if (step === 'loading') {
    return (
      <div
        className="min-h-[100dvh] flex items-center justify-center"
        style={{ backgroundColor: '#4CA8FF' }}
      >
        <div
          className="w-8 h-8 border-4 border-ink/20 border-t-ink"
          style={{ animation: 'spin 0.9s linear infinite' }}
        />
        <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
      </div>
    );
  }

  if (step === 'gender') {
    return (
      <div
        className="min-h-[100dvh] flex flex-col items-center justify-center"
        style={{
          backgroundImage: 'url(/daytime-pedestal.jpeg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundColor: '#4CA8FF',
        }}
      >
        <div className="border-4 border-ink shadow-neo bg-cloud/95 px-8 py-8 flex flex-col items-center gap-6 max-w-xs w-full mx-4">
          <div className="border-4 border-ink bg-sunny px-5 py-2 shadow-neo">
            <h1 className="font-pixel text-base text-ink tracking-widest uppercase leading-none">
              Who Are You?
            </h1>
          </div>
          <p className="font-pixel text-[8px] text-ink/60 tracking-widest uppercase">
            Pick your style
          </p>
          <div className="flex gap-4 w-full">
            {[
              ['male', '👦 BOY'],
              ['female', '👧 GIRL'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => handleGenderPick(value)}
                className="flex-1 border-4 border-ink bg-sunny text-ink font-pixel text-xs
                           uppercase tracking-widest py-4 shadow-neo cursor-pointer
                           hover:-translate-y-1 hover:shadow-neo-lg
                           hover:[box-shadow:0_0_0_3px_#FFD700,4px_4px_0_0_#000]
                           active:translate-y-0.5 active:shadow-neo-sm transition-none"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <CharacterSelect
      gender={gender}
      initialCharacterId={user?.selectedCharacterId}
      initialName={profileName}
      onSelect={handleSelect}
    />
  );
}
