import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PublicProfileStepper from '../components/PublicProfileStepper';
import { getMyPublicProfile } from '../api/client';
import { useAuthStore } from '../store/authStore';

export default function CreateProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const updateUser = useAuthStore((s) => s.updateUser);
  const [loading, setLoading] = useState(true);
  const [initialProfile, setInitialProfile] = useState(null);

  useEffect(() => {
    getMyPublicProfile()
      .then((res) => setInitialProfile(res?.profile ?? null))
      .catch(() => setInitialProfile(null))
      .finally(() => setLoading(false));
  }, []);

  function handleComplete(profile) {
    updateUser((prev) => ({ ...(prev || {}), hasProfile: true }));
    const from = typeof location.state?.from === 'string' ? location.state.from : '';
    const target = from && from !== '/create-profile' ? from : '/profile';
    navigate(target, { replace: true, state: { profileCreated: true, profile } });
  }

  function handleClose() {
    navigate('/public-space', { replace: true });
  }

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#3B82F6] flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-black border-t-transparent animate-spin bg-[#FFF9E6]" />
      </div>
    );
  }

  return (
    <PublicProfileStepper
      initialProfile={initialProfile}
      onClose={handleClose}
      onComplete={handleComplete}
    />
  );
}
