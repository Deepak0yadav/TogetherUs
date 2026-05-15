import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Mic2, Music2, Sparkles } from 'lucide-react';
import { getMyPublicProfile } from '../api/client';
import { PixelButton } from '../components/PixelUIComponents';
import { getYouTubeEmbedUrl, getYouTubeWatchUrl, parseYouTubeVideoId } from '../lib/youtube';

const AVATAR_LOOKUP = {
  'arcade-boy': '/boy_character.png',
  'sunset-girl': '/girl_character.png',
  'mint-boy': '/boy_character.png',
  'gold-girl': '/girl_character.png',
  'violet-boy': '/boy_character.png',
  'sky-girl': '/girl_character.png',
  'mono-boy': '/boy_character.png',
  'lime-girl': '/girl_character.png',
};

export default function PublicProfile() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyPublicProfile()
      .then((res) => setProfile(res?.profile ?? null))
      .catch((err) => setError(err?.message || 'Could not load your profile right now.'))
      .finally(() => setLoading(false));
  }, []);

  const photos = useMemo(
    () => [profile?.avatar_url, ...(profile?.additional_photo_urls || [])].filter(Boolean).slice(0, 3),
    [profile],
  );
  const captions = Array.isArray(profile?.photo_captions) ? profile.photo_captions : [];
  const avatarSrc = profile?.custom_avatar_url || AVATAR_LOOKUP[profile?.avatar_selection] || '/boy_character.png';
  const anthemSourceUrl = profile?.profile_anthem_url || getYouTubeWatchUrl(profile?.profile_anthem_video_id);
  const anthemVideoId = parseYouTubeVideoId(anthemSourceUrl || '');
  const anthemEmbedUrl = getYouTubeEmbedUrl(anthemVideoId);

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
              onClick={() => navigate('/create-profile')}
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
    <div className="min-h-[100dvh] bg-[#3B82F6] px-4 py-8 sm:py-10">
      <div className="mx-auto max-w-4xl border-4 border-black bg-[#FFF9E6] p-4 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-28 w-28 items-center justify-center border-4 border-black bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
              <img src={avatarSrc} alt="" className="max-h-24 max-w-full object-contain pixelated" />
            </div>
            <div className="space-y-1">
              <h1 className="font-pixel text-sm uppercase sm:text-base">
                {profile.display_name || 'TogetherUs Explorer'}
                {profile.age ? `, ${profile.age}` : ''}
              </h1>
              <p className="font-sans text-sm text-black/80">{profile.pronouns || 'Pronouns not set'}</p>
              <p className="font-sans text-sm text-black/80">{profile.zodiac_sign || 'Zodiac not set'}</p>
              <p className="flex items-center gap-1 text-sm text-black/80">
                <MapPin size={14} />
                {profile.city_region || 'City not set'}
              </p>
            </div>
          </div>
          <PixelButton variant="secondary" onClick={() => navigate('/public-space')}>
            Back
          </PixelButton>
        </div>

        <div className="mb-5 border-4 border-black bg-[#FFD12B] px-4 py-3 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
          <p className="font-pixel text-[9px] uppercase">
            Currently: {profile.work_study_status || 'Exploring the TogetherUs lobby'}
          </p>
        </div>

        <div className="mb-5 grid gap-3 md:grid-cols-2">
          <div className="border-4 border-black bg-white p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <div className="mb-2 flex items-center gap-2">
              <Mic2 size={14} />
              <p className="font-pixel text-[8px] uppercase">Voice Intro</p>
            </div>
            {profile.intro_audio_url ? (
              <audio controls src={profile.intro_audio_url} className="w-full" />
            ) : (
              <p className="text-xs text-black/60">No voice intro yet.</p>
            )}
          </div>

          <div className="border-4 border-black bg-white p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <div className="mb-2 flex items-center gap-2">
              <Music2 size={14} />
              <p className="font-pixel text-[8px] uppercase">Profile Anthem</p>
            </div>
            <div className="border-4 border-black bg-[#FFD12B] p-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
              {anthemEmbedUrl ? (
                <div className="overflow-hidden border-2 border-black bg-black">
                  <iframe
                    title="Profile anthem"
                    src={anthemEmbedUrl}
                    className="h-40 w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : (
                <p className="font-pixel text-[8px] uppercase text-black">
                  {profile.profile_anthem_url ? 'Invalid anthem link' : 'No anthem selected yet'}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mb-5 grid gap-3 md:grid-cols-3">
          <div className="border-4 border-black bg-white p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <p className="mb-2 font-pixel text-[8px] uppercase">Short Bio</p>
            <p className="text-sm text-black/80">{profile.bio || 'No bio yet.'}</p>
          </div>
          <div className="border-4 border-black bg-white p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <p className="mb-2 font-pixel text-[8px] uppercase">Relationship Intent</p>
            <p className="text-sm text-black/80">{profile.relationship_intent || 'Not set'}</p>
          </div>
          <div className="border-4 border-black bg-white p-3 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <div className="mb-2 flex items-center gap-1">
              <Sparkles size={13} />
              <p className="font-pixel text-[8px] uppercase">Vibe Tags</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(profile.interests || []).length ? (
                profile.interests.map((tag) => (
                  <span
                    key={tag}
                    className="border-4 border-black bg-[#FFD12B] px-2 py-1 font-pixel text-[7px] uppercase shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]"
                  >
                    {tag}
                  </span>
                ))
              ) : (
                <p className="text-sm text-black/60">No vibe tags yet.</p>
              )}
            </div>
          </div>
        </div>

        <div>
          <p className="mb-3 font-pixel text-[9px] uppercase">Photo Gallery</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {photos.map((photo, index) => (
              <div key={`profile-photo-${index}`} className="space-y-2">
                <div className="aspect-[3/4] overflow-hidden border-4 border-black bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                  <img src={photo} alt={`Profile ${index + 1}`} className="h-full w-full object-cover" />
                </div>
                <p className="border-4 border-black bg-white px-2 py-1 font-pixel text-[7px] uppercase text-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                  {captions[index] || `Photo ${index + 1}`}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
