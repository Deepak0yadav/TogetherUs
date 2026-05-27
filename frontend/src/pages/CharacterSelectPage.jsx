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

  // Try to resolve gender from public profile (more reliable than user.gender for filtering)
  const [gender, setGender] = useState(user?.gender || null);

  useEffect(() => {
    if (gender) return;
    getMyPublicProfile()
      .then((res) => {
        const g = res?.profile?.gender;
        if (g === 'male' || g === 'female') setGender(g);
      })
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
      // Save to localStorage succeeded; DB sync failed but navigation should still proceed.
    }
    navigate('/home', { replace: true });
  }

  return (
    <CharacterSelect
      gender={gender}
      initialCharacterId={user?.selectedCharacterId}
      initialName={user?.name || ''}
      onSelect={handleSelect}
    />
  );
}
