import { X } from 'lucide-react';
import ProfileAnthemMiniPlayer from './ProfileAnthemMiniPlayer';

const PIXEL = "'Press Start 2P', monospace";

function pickFirstString(...values) {
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const text = value.trim();
    if (text) return text;
  }
  return '';
}

function normalizeTagList(value) {
  const seen = new Set();
  const list = [];

  const pushTag = (raw) => {
    const tag = String(raw || '').trim();
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) return;
    seen.add(key);
    list.push(tag);
  };

  if (Array.isArray(value)) {
    value.forEach((item) => pushTag(item));
    return list;
  }

  if (typeof value === 'string') {
    value
      .split(/[,|]/)
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach((part) => pushTag(part));
    return list;
  }

  if (value && typeof value === 'object') {
    Object.keys(value).forEach((key) => pushTag(key));
  }

  return list;
}

function formatFollowersCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count)) return '0';
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(count);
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

function resolvePlayableAudioUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    const parsed = new URL(raw, base);
    if (!/^https?:$/i.test(parsed.protocol)) return '';
    if (typeof window !== 'undefined' && window.location.protocol === 'https:' && parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
    return parsed.toString();
  } catch {
    return '';
  }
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

export default function FullProfileModal({ profile, onClose }) {
  if (!profile) return null;

  const displayName = pickFirstString(profile.display_name, profile.displayName) || 'Wanderer';
  const age = Number.isFinite(Number(profile.age)) ? Number(profile.age) : null;
  const pronouns = pickFirstString(profile.pronouns);
  const city = pickFirstString(profile.city_region, profile.city);
  const bio = pickFirstString(profile.bio, profile.short_bio, profile.about);
  const relationshipIntent = pickFirstString(profile.relationship_intent, profile.relationshipIntent);
  const freeTime = pickFirstString(profile.preferred_event_times?.[0], profile.freeTimeWindow);
  const followersCount = Number.isFinite(Number(profile.followersCount))
    ? Number(profile.followersCount)
    : Number.isFinite(Number(profile.followers_count))
      ? Number(profile.followers_count)
      : 0;

  const photos = normalizePhotoList(
    profile.avatar_url,
    profile.avatarUrl,
    profile.additional_photo_urls,
    profile.additionalPhotoUrls,
  );

  const vibeTags = normalizeTagList(
    profile.vibeTags || profile.vibe_tags || profile.interests || profile.tags || profile.interest_genres
  );
  const anthemRaw = pickFirstString(profile.profile_anthem, profile.profileAnthem);
  const anthemUrlRaw = pickFirstString(profile.profile_anthem_url, profile.profileAnthemUrl);
  const anthemUrl = resolvePlayableAudioUrl(anthemUrlRaw);
  const anthemLabel = parseProfileAnthemLabel(anthemRaw);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className="w-full max-w-3xl border-[4px] border-black bg-[#fff4de] shadow-[10px_10px_0px_0px_rgba(0,0,0,1)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-[4px] border-black bg-[#f7d28a] px-4 py-3">
          <div style={{ fontFamily: PIXEL, fontSize: '10px', color: '#111' }}>
            FULL PROFILE
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border-[3px] border-black bg-white"
            aria-label="Close profile"
          >
            <X size={14} />
          </button>
        </div>

        <div className="grid gap-5 p-5 md:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            <div className="overflow-hidden border-[4px] border-black bg-white" style={{ aspectRatio: '6 / 5' }}>
              {photos[0] ? (
                <img
                  src={photos[0]}
                  alt="Profile"
                  className="h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-4xl">🧑</div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {photos.slice(1).map((photo, index) => (
                <div
                  key={photo}
                  className="overflow-hidden border-[3px] border-black bg-white"
                  style={{ aspectRatio: '6 / 5' }}
                >
                  <img
                    src={photo}
                    alt={`Photo ${index + 2}`}
                    className="h-full w-full object-cover"
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="border-[4px] border-black bg-white px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span style={{ fontFamily: PIXEL, fontSize: '12px', color: '#111' }}>
                  {displayName}{age !== null ? `, ${age}` : ''}
                </span>
                {pronouns && (
                  <span style={{ fontFamily: PIXEL, fontSize: '8px', color: '#444' }}>{pronouns}</span>
                )}
                <span style={{ fontFamily: PIXEL, fontSize: '8px', color: '#444' }}>
                  👥 {formatFollowersCount(followersCount)} followers
                </span>
              </div>
              {city && (
                <p className="mt-2 font-sans text-[12px] text-black/70">{city}</p>
              )}
            </div>

            {bio && (
              <div className="border-[4px] border-black bg-white px-4 py-3">
                <p style={{ fontFamily: PIXEL, fontSize: '8px', color: '#111' }}>BIO</p>
                <p className="mt-2 font-sans text-[12px] leading-relaxed text-black/80">{bio}</p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="border-[4px] border-black bg-white px-4 py-3">
                <p style={{ fontFamily: PIXEL, fontSize: '8px', color: '#111' }}>VIBE</p>
                <p className="mt-2 font-sans text-[12px] text-black/70">
                  {relationshipIntent || 'Open to new connections'}
                </p>
              </div>
              <div className="border-[4px] border-black bg-white px-4 py-3">
                <p style={{ fontFamily: PIXEL, fontSize: '8px', color: '#111' }}>FREE TIME</p>
                <p className="mt-2 font-sans text-[12px] text-black/70">
                  {freeTime || 'Flexible'}
                </p>
              </div>
            </div>

            {vibeTags.length > 0 && (
              <div className="border-[4px] border-black bg-white px-4 py-3">
                <p style={{ fontFamily: PIXEL, fontSize: '8px', color: '#111' }}>TAGS</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {vibeTags.slice(0, 16).map((tag) => (
                    <span
                      key={tag}
                      className="border-[2px] border-black bg-[#FFD12B] px-2 py-1"
                      style={{ fontFamily: PIXEL, fontSize: '7px', color: '#111' }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(anthemRaw || anthemUrlRaw) && (
              <div className="border-[4px] border-black bg-white px-4 py-3">
                <p style={{ fontFamily: PIXEL, fontSize: '8px', color: '#111' }}>ANTHEM</p>
                <div className="mt-2">
                  {anthemUrl ? (
                    <ProfileAnthemMiniPlayer
                      track={{
                        title: anthemLabel.title || 'Profile Anthem',
                        artist: anthemLabel.artist || 'TogetherUs anthem pick',
                        previewUrl: anthemUrl,
                        artwork: '',
                      }}
                      showActions={false}
                      showWave={false}
                      className="mt-0 overflow-hidden border-2 shadow-none"
                    />
                  ) : (
                    <>
                      <p className="font-sans text-[12px] text-black/70">
                        {anthemRaw || 'Profile anthem selected'}
                      </p>
                      <p className="mt-1 font-pixel text-[7px] uppercase text-black/60">
                        Preview unavailable
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
