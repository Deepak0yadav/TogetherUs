import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Music2, Sparkles } from 'lucide-react';
import { getMyPublicProfile } from '../api/client';
import ProfileAnthemMiniPlayer from '../components/ProfileAnthemMiniPlayer';
import { PixelButton } from '../components/PixelUIComponents';
import PublicProfileStepper from '../components/PublicProfileStepper';
import { getProfileAvatarSrc, getProfileInitial } from '../lib/profileAvatar';

function isLikelyPlayableAudioUrl(value) {
  const url = String(value || '').trim();
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/i.test(parsed.protocol)) return false;
  } catch {
    return false;
  }
  return (
    /\.(mp3|m4a|aac|wav|oga|ogg)(\?|$)/i.test(url) ||
    /(itunes\.apple\.com|mzstatic\.com)/i.test(url)
  );
}

function parseProfileAnthemLabel(value) {
  const raw = String(value || '').trim();
  if (!raw) return { title: '', artist: '' };
  const [first, ...rest] = raw.split(' - ');
  if (!first) return { title: '', artist: '' };
  return {
    title: first.trim(),
    artist: rest.join(' - ').trim(),
  };
}

function normalizePhotoList(...values) {
  const photos = [];
  const pushPhoto = (value) => {
    if (typeof value !== 'string') return;
    const text = value.trim();
    if (text) photos.push(text);
  };

  values.forEach((value) => {
    if (Array.isArray(value)) {
      value.forEach(pushPhoto);
      return;
    }
    pushPhoto(value);
  });

  return [...new Set(photos)].slice(0, 3);
}

// Module-level cache so navigating back to /profile renders the loaded
// profile instantly (no blue loading flash) while we revalidate in the
// background. Persists for the lifetime of the page session.
let cachedProfile;
let hasCachedProfile = false;
let inFlightPrefetch = null;

// Warm the profile cache before the user navigates to /profile (called when the
// lobby mounts), so the page renders instantly with no blue loading screen.
export function prefetchPublicProfile() {
  if (hasCachedProfile) return Promise.resolve(cachedProfile);
  if (inFlightPrefetch) return inFlightPrefetch;
  inFlightPrefetch = getMyPublicProfile()
    .then((res) => {
      cachedProfile = res?.profile ?? null;
      hasCachedProfile = true;
      return cachedProfile;
    })
    .catch(() => null)
    .finally(() => {
      inFlightPrefetch = null;
    });
  return inFlightPrefetch;
}

export default function PublicProfile() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(!hasCachedProfile);
  const [profile, setProfile] = useState(hasCachedProfile ? cachedProfile : null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [mobileScale, setMobileScale] = useState(1);
  const [mobileFrameHeight, setMobileFrameHeight] = useState(null);
  const mobileFrameRef = useRef(null);
  const mobileContentRef = useRef(null);

  useEffect(() => {
    let active = true;
    getMyPublicProfile()
      .then((res) => {
        const next = res?.profile ?? null;
        cachedProfile = next;
        hasCachedProfile = true;
        if (active) setProfile(next);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Could not load your profile right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const photos = useMemo(
    () => normalizePhotoList(profile?.avatar_url, profile?.photos, profile?.additional_photo_urls),
    [profile],
  );
  const captions = Array.isArray(profile?.photo_captions) ? profile.photo_captions : [];
  const avatarSrc = getProfileAvatarSrc(profile);
  const avatarInitial = getProfileInitial(profile);
  const anthemAudioUrl = isLikelyPlayableAudioUrl(profile?.profile_anthem_url) ? profile.profile_anthem_url : '';
  const anthemLabel = useMemo(
    () => parseProfileAnthemLabel(profile?.profile_anthem),
    [profile?.profile_anthem],
  );

  useEffect(() => {
    if (!profile || editing) return undefined;

    let secondPassId = 0;

    const updateScale = () => {
      if (typeof window === 'undefined') return;
      const frame = mobileFrameRef.current;
      const content = mobileContentRef.current;
      if (!frame || !content) return;

      const visualViewportHeight =
        window.visualViewport?.height ||
        window.innerHeight ||
        Number.MAX_SAFE_INTEGER;
      const viewportWidth = Math.min(
        window.innerWidth || Number.MAX_SAFE_INTEGER,
        window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
      );
      if (viewportWidth >= 640) {
        setMobileScale(1);
        setMobileFrameHeight(null);
        return;
      }

      const frameTop = frame.getBoundingClientRect().top;
      const availableHeight = Math.max(320, Math.floor(visualViewportHeight - frameTop - 6));
      const availableWidth = frame.clientWidth;
      const contentHeight = content.scrollHeight;
      const contentWidth = content.scrollWidth;
      if (!availableHeight || !availableWidth || !contentHeight || !contentWidth) return;

      const nextScale = Math.min(
        1,
        availableHeight / contentHeight,
        availableWidth / contentWidth,
      );
      setMobileFrameHeight(availableHeight);
      setMobileScale(nextScale > 0 ? nextScale : 1);
    };

    const rafId = window.requestAnimationFrame(updateScale);
    secondPassId = window.setTimeout(updateScale, 120);
    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateScale)
      : null;
    if (observer && mobileContentRef.current) {
      observer.observe(mobileContentRef.current);
    }
    window.addEventListener('resize', updateScale);
    window.visualViewport?.addEventListener('resize', updateScale);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(secondPassId);
      observer?.disconnect();
      window.removeEventListener('resize', updateScale);
      window.visualViewport?.removeEventListener('resize', updateScale);
    };
  }, [editing, photos.length, profile, profile?.bio, profile?.city_region, profile?.display_name, profile?.interests, profile?.profile_anthem, profile?.relationship_intent, profile?.work_study_status]);

  function handleEditComplete(updatedProfile) {
    if (updatedProfile) {
      cachedProfile = updatedProfile;
      hasCachedProfile = true;
      setProfile(updatedProfile);
    }
    setEditing(false);
  }

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#3B82F6] px-4 py-10">
        <div className="mx-auto max-w-4xl border-4 border-black bg-[#FFF9E6] p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]">
          <p className="font-pixel text-[10px] uppercase">Loading your profile...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-[100dvh] bg-[#3B82F6] px-4 py-10">
        <div className="mx-auto max-w-4xl border-4 border-black bg-[#FFF9E6] p-8 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] text-center">
          <p className="font-pixel text-sm uppercase text-black">You haven&apos;t set up your vibe yet!</p>
          {error && <p className="mt-3 text-sm text-alert">{error}</p>}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => navigate('/create-profile', { state: { from: '/profile' } })}
              className="inline-flex items-center justify-center border-4 border-black bg-[#FFD12B] px-6 py-3 font-pixel text-[10px] uppercase text-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-colors hover:bg-[#ffe070]"
            >
              Create Profile
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#3B82F6] px-2 pb-2 pt-[72px] overflow-hidden sm:px-4 sm:py-10 sm:overflow-visible">
      <div
        ref={mobileFrameRef}
        className="mx-auto h-[calc(100dvh-1rem)] max-w-4xl overflow-hidden sm:h-auto sm:overflow-visible"
        style={mobileFrameHeight ? { height: mobileFrameHeight } : undefined}
      >
        <div
          ref={mobileContentRef}
          className="mx-auto flex max-w-4xl flex-col border-4 border-black bg-[#FFF9E6] p-2 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] min-[360px]:p-3 sm:block sm:p-6"
          style={{
            transform: mobileScale === 1 ? undefined : `scale(${mobileScale})`,
            transformOrigin: 'top center',
          }}
        >
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 sm:mb-4 sm:gap-4">
          <div className="order-2 flex min-w-0 flex-1 items-center gap-2.5 sm:order-1 sm:gap-4">
            <div className="profile-avatar-circle flex h-16 w-16 shrink-0 items-center justify-center border-4 border-black bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] min-[360px]:h-20 min-[360px]:w-20 sm:h-28 sm:w-28 sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={profile.display_name || 'Profile avatar'}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#111] font-pixel text-sm uppercase text-white">
                  {avatarInitial}
                </div>
              )}
            </div>
            <div className="min-w-0 space-y-0.5 sm:space-y-1">
              <h1 className="font-pixel text-[12px] uppercase leading-tight min-[360px]:text-[13px] sm:text-base">
                {profile.display_name || 'TogetherUs Explorer'}
                {profile.age ? `, ${profile.age}` : ''}
              </h1>
              <p className="flex items-center gap-1 text-[11px] text-black/80 min-[360px]:text-xs sm:text-sm">
                <MapPin size={12} className="shrink-0 sm:h-[14px] sm:w-[14px]" />
                <span className="truncate">{profile.city_region || 'City not set'}</span>
              </p>
            </div>
          </div>
          <div className="order-1 flex w-full shrink-0 items-center justify-end gap-1.5 self-start sm:order-2 sm:w-auto sm:gap-2">
            <PixelButton variant="primary" onClick={() => setEditing(true)} className="px-3 py-2 text-[8px] min-[360px]:text-[9px] sm:px-4 sm:text-[10px]">
              Edit Profile
            </PixelButton>
            <PixelButton variant="secondary" onClick={() => navigate('/public-space')} className="px-3 py-2 text-[8px] min-[360px]:text-[9px] sm:px-4 sm:text-[10px]">
              Back
            </PixelButton>
          </div>
        </div>

        <div className="mb-3 border-4 border-black bg-[#FFD12B] px-3 py-2 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] sm:mb-5 sm:px-4 sm:py-3 sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
          <p className="font-pixel text-[8px] uppercase leading-snug sm:text-[9px]">
            Currently: {profile.work_study_status || 'Exploring the TogetherUs lobby'}
          </p>
        </div>

        <div className="mb-3 grid gap-2.5 min-[360px]:gap-3 sm:mb-5 sm:gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="grid min-w-0 gap-2.5 min-[360px]:gap-3 sm:gap-4">
            <div className="overflow-hidden border-4 border-black bg-white p-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] min-[360px]:p-2.5 sm:p-3 sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 sm:mb-2 sm:gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Music2 size={12} className="sm:h-[14px] sm:w-[14px]" />
                  <p className="font-pixel text-[7px] uppercase min-[360px]:text-[8px]">Profile Anthem</p>
                </div>
                <span className="border-2 border-black bg-[#FFD12B] px-1 py-0.5 font-pixel text-[5px] uppercase leading-none text-black min-[360px]:text-[6px] sm:px-1.5 sm:text-[7px]">
                  30 sec preview
                </span>
              </div>
              <div className="border-4 border-black bg-[#FFD12B] p-1.5 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] min-[360px]:p-2 sm:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
                {anthemAudioUrl ? (
                  <ProfileAnthemMiniPlayer
                    track={{
                      title: anthemLabel.title || 'Profile Anthem',
                      artist: anthemLabel.artist || 'TogetherUs anthem pick',
                      previewUrl: anthemAudioUrl,
                      artwork: '',
                    }}
                    showActions={false}
                    showWave={false}
                    className="mt-0 overflow-hidden border-2 shadow-none [&_.font-pixel]:text-[5px] [&_.font-sans]:text-[9px] min-[360px]:[&_.font-pixel]:text-[6px] min-[360px]:[&_.font-sans]:text-[10px] sm:[&_.font-pixel]:text-[7px] sm:[&_.font-sans]:text-[11px]"
                  />
                ) : (
                  <div className="grid gap-1 border-2 border-black bg-white p-1.5 min-[360px]:gap-1.5 min-[360px]:p-2 sm:gap-2 sm:p-3">
                    {!!anthemLabel.title && (
                      <div>
                        <p className="truncate font-pixel text-[6px] uppercase text-black min-[360px]:text-[7px] sm:text-[8px]">{anthemLabel.title}</p>
                        <p className="truncate font-sans text-[9px] text-black/70 min-[360px]:text-[10px] sm:text-[11px]">
                          {anthemLabel.artist || 'Unknown artist'}
                        </p>
                      </div>
                    )}
                    <p className="font-pixel text-[6px] uppercase leading-snug text-black min-[360px]:text-[7px] sm:text-[8px]">
                      {profile.profile_anthem_url
                        ? 'Preview unavailable. Re-select anthem from profile setup.'
                        : 'No anthem selected yet'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="border-4 border-black bg-white p-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] min-[360px]:p-2.5 sm:p-3 sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <p className="mb-1.5 font-pixel text-[7px] uppercase min-[360px]:text-[8px] sm:mb-2">About Me</p>
              <p className="text-[11px] leading-snug text-black/80 min-[360px]:text-xs sm:text-sm sm:leading-relaxed">{profile.bio || 'No bio yet.'}</p>
            </div>
          </div>

          <div className="grid gap-2.5 min-[360px]:gap-3 sm:gap-4">
            <div className="border-4 border-black bg-white p-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] min-[360px]:p-2.5 sm:p-3 sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <p className="mb-1.5 font-pixel text-[7px] uppercase min-[360px]:text-[8px] sm:mb-2">Relationship Intent</p>
              <p className="text-[11px] text-black/80 min-[360px]:text-xs sm:text-sm">{profile.relationship_intent || 'Not set'}</p>
            </div>

            <div className="border-4 border-black bg-white p-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] min-[360px]:p-2.5 sm:p-3 sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
              <div className="mb-1.5 flex items-center gap-1 sm:mb-2">
                <Sparkles size={11} className="sm:h-[13px] sm:w-[13px]" />
                <p className="font-pixel text-[7px] uppercase min-[360px]:text-[8px]">Vibe Tags</p>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {(profile.interests || []).length ? (
                  profile.interests.map((tag) => (
                    <span
                      key={tag}
                      className="border-2 border-black bg-[#FFD12B] px-1 py-0.5 font-pixel text-[5px] uppercase leading-none shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] min-[360px]:px-1.5 min-[360px]:text-[6px] sm:border-4 sm:px-2 sm:py-1 sm:text-[7px] sm:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]"
                    >
                      {tag}
                    </span>
                  ))
                ) : (
                  <p className="text-[11px] text-black/60 min-[360px]:text-xs sm:text-sm">No vibe tags yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div>
          <p className="mb-2 font-pixel text-[8px] uppercase sm:mb-3 sm:text-[9px]">Photo Gallery</p>
          <div className="grid grid-cols-3 gap-1.5 min-[360px]:gap-2 sm:grid-cols-3 sm:gap-3">
            {photos.map((photo, index) => (
              <div key={`profile-photo-${index}`} className="space-y-1.5 min-[360px]:space-y-2">
                <div
                  className="overflow-hidden border-4 border-black bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] min-[360px]:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]"
                  style={{ aspectRatio: '1 / 1' }}
                >
                  <img
                    src={photo}
                    alt={`Profile ${index + 1}`}
                    className="h-full w-full object-cover"
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
                <p className="border-4 border-black bg-white px-1.5 py-0.5 font-pixel text-[6px] uppercase leading-snug text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] min-[360px]:px-2 min-[360px]:py-1 min-[360px]:text-[7px] min-[360px]:shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                  {captions[index] || `Photo ${index + 1}`}
                </p>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>
      {editing && (
        <PublicProfileStepper
          initialProfile={profile}
          onClose={() => setEditing(false)}
          onComplete={handleEditComplete}
        />
      )}
    </div>
  );
}
