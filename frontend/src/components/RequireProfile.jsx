import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { checkPublicRoomEligibility } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { PixelButton } from './PixelUIComponents';
import PixelLoadingScreen from './PixelLoadingScreen';

const ELIGIBILITY_TIMEOUT_MS = 7000;

export default function RequireProfile({ children }) {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  // If the profile status is already known (it is once the user is past the
  // gate, e.g. inside the lobby), start resolved so we never flash the blue
  // "Checking your profile" screen on the way to /profile.
  const knownHasProfile = user?.hasProfile;
  const statusKnown = knownHasProfile !== undefined && knownHasProfile !== null;
  const [checking, setChecking] = useState(!statusKnown);
  const [error, setError] = useState('');
  const [hasProfile, setHasProfile] = useState(statusKnown ? Boolean(knownHasProfile) : false);
  const [reloadKey, setReloadKey] = useState(0);

  const fromPath = useMemo(
    () => `${location.pathname}${location.search}${location.hash}`,
    [location.pathname, location.search, location.hash],
  );

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (!user?.id) {
        if (!cancelled) {
          setHasProfile(false);
          setChecking(false);
        }
        return;
      }

      // If we already know the profile status, use it immediately without checking
      if (user?.hasProfile !== undefined && user?.hasProfile !== null) {
        if (!cancelled) {
          setHasProfile(Boolean(user.hasProfile));
          setChecking(false);
        }
        return;
      }

      setChecking(true);
      setError('');
      let timeoutId;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error('eligibility_check_timeout')),
            ELIGIBILITY_TIMEOUT_MS
          );
        });
        const { eligible } = await Promise.race([checkPublicRoomEligibility(), timeoutPromise]);
        if (cancelled) return;
        const nextHasProfile = Boolean(eligible);
        setHasProfile(nextHasProfile);
        updateUser((prev) => ({ ...(prev || {}), hasProfile: nextHasProfile }));
      } catch (err) {
        if (cancelled) return;
        const fallbackMessage =
          err?.message === 'eligibility_check_timeout'
            ? 'Profile check timed out. Please retry.'
            : 'Could not verify your profile status right now.';
        setError(err?.message && err.message !== 'eligibility_check_timeout' ? err.message : fallbackMessage);
      } finally {
        if (timeoutId) window.clearTimeout(timeoutId);
        if (!cancelled) setChecking(false);
      }
    }

    run();
    return () => { cancelled = true; };
  }, [reloadKey, updateUser, user?.hasProfile, user?.id]);

  if (checking) {
    return <PixelLoadingScreen message="Checking your profile" />;
  }

  if (error) {
    return (
      <div className="min-h-[100dvh] bg-[#3B82F6] px-4 py-10 flex items-center justify-center">
        <div className="w-full max-w-xl border-4 border-black bg-[#FFF9E6] p-6 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
          <p className="font-pixel text-[10px] uppercase text-black">Couldn&apos;t verify your profile right now.</p>
          <p className="mt-2 text-sm text-alert">{error}</p>
          <div className="mt-4">
            <PixelButton variant="primary" onClick={() => setReloadKey((v) => v + 1)}>
              Retry
            </PixelButton>
          </div>
        </div>
      </div>
    );
  }

  if (!hasProfile) {
    return <Navigate to="/create-profile" replace state={{ from: fromPath }} />;
  }

  return children;
}
