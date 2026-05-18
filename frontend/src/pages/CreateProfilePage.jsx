import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import PublicProfileStepper from '../components/PublicProfileStepper';
import { getMyPublicProfile } from '../api/client';
import { useAuthStore } from '../store/authStore';

const PROFILE_BOOTSTRAP_TIMEOUT_MS = 2500;

export default function CreateProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const updateUser = useAuthStore((s) => s.updateUser);
  const [loading, setLoading] = useState(true);
  const [initialProfile, setInitialProfile] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialProfile() {
      try {
        const timeoutPromise = new Promise((_, reject) => {
          const timerId = window.setTimeout(() => {
            reject(new Error('profile_bootstrap_timeout'));
          }, PROFILE_BOOTSTRAP_TIMEOUT_MS);
          return () => window.clearTimeout(timerId);
        });

        const profileResponse = await Promise.race([
          getMyPublicProfile(),
          timeoutPromise,
        ]);

        if (cancelled) return;
        setInitialProfile(profileResponse?.profile ?? null);
      } catch {
        if (cancelled) return;
        // Fallback: open creation flow immediately even if profile bootstrap fails.
        setInitialProfile(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadInitialProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  function handleComplete(profile) {
    updateUser((prev) => ({ ...(prev || {}), hasProfile: true }));
    const from = typeof location.state?.from === 'string' ? location.state.from : '';
    const target = from && from !== '/create-profile' ? from : '/profile';
    navigate(target, { replace: true, state: { profileCreated: true, profile } });
  }

  function handleClose() {
    const historyIndex =
      typeof window !== 'undefined' && typeof window.history?.state?.idx === 'number'
        ? window.history.state.idx
        : 0;

    if (historyIndex > 0) {
      navigate(-1);
      return;
    }

    // Fallback when profile creation is the first history entry (e.g. direct URL open).
    navigate('/home', { replace: true });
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
