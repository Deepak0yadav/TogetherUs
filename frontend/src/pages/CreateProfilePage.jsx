import { Component, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import PublicProfileStepper from '../components/PublicProfileStepper';
import PixelLoadingScreen from '../components/PixelLoadingScreen';
import { getMyPublicProfile } from '../api/client';
import { useAuthStore } from '../store/authStore';

const PROFILE_BOOTSTRAP_TIMEOUT_MS = 2500;

class ProfileErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('ProfileStepper crashed:', error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#3B82F6] px-4 py-10 text-center">
        <div className="w-full max-w-xl border-4 border-black bg-[#111827] p-6 text-white shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
          <div className="font-pixel text-[12px] uppercase">Error Loading Form</div>
          <div className="mt-3 break-words font-pixel text-[8px] uppercase text-white/70">
            {this.state.error?.message || 'The profile form could not render.'}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 border-4 border-black bg-[#FFD12B] px-4 py-2 font-pixel text-[9px] uppercase text-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }
}

export default function CreateProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.loading);
  const authConfirmed = useAuthStore((s) => s.confirmed);
  const updateUser = useAuthStore((s) => s.updateUser);
  const [pageReady, setPageReady] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [initialProfile, setInitialProfile] = useState(null);
  const mountedRef = useRef(true);
  const hasInitialized = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    console.log('[CreateProfile] render:', {
      authLoading,
      authConfirmed,
      pageReady,
      redirecting,
      user: Boolean(user),
    });
  }, [authLoading, authConfirmed, pageReady, redirecting, user]);

  useEffect(() => {
    if (authLoading || !authConfirmed) return undefined;
    if (hasInitialized.current) return undefined;
    hasInitialized.current = true;

    let cancelled = false;
    setPageReady(false);

    async function loadInitialProfile() {
      if (!user?.id) {
        if (!cancelled && mountedRef.current) {
          setInitialProfile(null);
          setPageReady(true);
        }
        return;
      }

      let timeoutId;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('profile_bootstrap_timeout'));
          }, PROFILE_BOOTSTRAP_TIMEOUT_MS);
        });

        const profileResponse = await Promise.race([
          getMyPublicProfile(),
          timeoutPromise,
        ]);

        if (cancelled || !mountedRef.current) return;
        setInitialProfile(profileResponse?.profile ?? null);
      } catch (err) {
        if (cancelled || !mountedRef.current) return;
        console.warn('Profile check failed, showing form anyway:', err);
        // Fallback: open creation flow immediately even if profile bootstrap fails.
        setInitialProfile(null);
      } finally {
        if (timeoutId) window.clearTimeout(timeoutId);
        if (!cancelled) setPageReady(true);
      }
    }

    loadInitialProfile();

    return () => {
      cancelled = true;
    };
  }, [authConfirmed, authLoading, user?.id]);

  function handleComplete(profile) {
    setRedirecting(true);
    updateUser((prev) => ({
      ...(prev || {}),
      hasProfile: true,
      avatar_url: profile?.avatar_url || prev?.avatar_url,
      display_name: profile?.display_name || prev?.display_name,
    }));
    const from = typeof location.state?.from === 'string' ? location.state.from : '';
    const target = from && from !== '/create-profile' ? from : '/profile';
    console.log('[CreateProfile] NAVIGATING TO:', target, 'reason:', 'profile_complete');
    navigate(target, { replace: true, state: { profileCreated: true, profile } });
  }

  function handleClose() {
    const historyIndex =
      typeof window !== 'undefined' && typeof window.history?.state?.idx === 'number'
        ? window.history.state.idx
        : 0;

    if (historyIndex > 0) {
      setRedirecting(true);
      console.log('[CreateProfile] NAVIGATING TO:', 'history.back', 'reason:', 'close');
      navigate(-1);
      return;
    }

    // Fallback when profile creation is the first history entry (e.g. direct URL open).
    setRedirecting(true);
    console.log('[CreateProfile] NAVIGATING TO:', '/home', 'reason:', 'close_fallback');
    navigate('/home', { replace: true });
  }

  if (authLoading || !authConfirmed) {
    return <PixelLoadingScreen message="Authenticating..." />;
  }

  if (redirecting) {
    return <PixelLoadingScreen message="Redirecting..." />;
  }

  if (!pageReady) {
    return <PixelLoadingScreen message="Loading profile..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: '/create-profile' }} />;
  }

  return (
    <ProfileErrorBoundary>
      <PublicProfileStepper
        initialProfile={initialProfile}
        onClose={handleClose}
        onComplete={handleComplete}
      />
    </ProfileErrorBoundary>
  );
}
