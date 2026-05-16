import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, MapPin, Sparkles } from 'lucide-react';

const PIXEL = "'Press Start 2P', monospace";

function getSharedTags(myInterests = [], theirInterests = []) {
  const mine = myInterests.map((t) => t.toLowerCase());
  return theirInterests.filter((t) => mine.includes(t.toLowerCase()));
}

function PhotoSlider({ photos }) {
  const [idx, setIdx] = useState(0);
  if (!photos?.length) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-purple-900 to-pink-900 flex items-center justify-center">
        <span className="text-7xl">🧑</span>
      </div>
    );
  }

  const goNext = () => setIdx((p) => (p + 1) % photos.length);

  return (
    <div
      className="relative w-full h-full bg-black cursor-pointer"
      onClick={photos.length > 1 ? goNext : undefined}
    >
      <img
        src={photos[idx]}
        alt="Profile"
        className="w-full h-full"
        style={{ objectFit: 'cover', objectPosition: 'top center' }}
        onError={(e) => { e.target.style.display = 'none'; }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.25) 50%, transparent 75%)',
          zIndex: 0,
        }}
      />
      {/* Dot indicators — bottom centre of the photo */}
      {photos.length > 1 && (
        <div
          className="absolute bottom-4 left-0 right-0 flex justify-center items-center pointer-events-none"
          style={{ zIndex: 2 }}
        >
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full"
            style={{ background: 'rgba(0,0,0,0.5)' }}
          >
            {photos.map((_, i) => (
              <div
                key={i}
                className="rounded-full transition-all"
                style={{
                  height: '5px',
                  width: i === idx ? '22px' : '6px',
                  background: '#ffffff',
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LobbyProfileCard({ profile, myProfile, onInvite, onClose, loading }) {
  if (!profile) return null;

  const allPhotos = [profile.avatar_url, ...(profile.additional_photo_urls || [])].filter(Boolean);
  const sharedTags = getSharedTags(myProfile?.interests, profile.interests);
  const isMe = myProfile?.id && profile.id === myProfile.id;
  const interestCount = profile.interests?.length || 0;
  const vibe = profile.relationship_intent || '';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 sm:p-0"
        style={{ background: 'rgba(0,0,0,0.75)' }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: 'spring', damping: 22, stiffness: 280 }}
          className="relative w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl"
          style={{ background: '#111', border: '3px solid #000', boxShadow: '0 0 0 3px #000, 0 25px 50px rgba(0,0,0,0.6)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* ── Photo section ── */}
          <div className="relative h-80 sm:h-96">

<PhotoSlider photos={allPhotos} />

            {/* YOU badge */}
            {isMe && (
              <div
                className="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full"
                style={{ background: '#9b59b6' }}
              >
                <span style={{ fontFamily: PIXEL, fontSize: '8px', color: '#fff' }}>▶ YOU</span>
              </div>
            )}

            {/* Close */}
            <button
              onClick={onClose}
              className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white transition-colors"
              style={{ background: 'rgba(0,0,0,0.45)' }}
            >
              <X size={15} />
            </button>

            {/* Name / bio / location overlay */}
            <div className="absolute bottom-0 left-0 right-0 p-4 space-y-1.5" style={{ zIndex: 2 }}>
              <div className="flex items-center gap-2 flex-wrap">
                <span style={{ fontFamily: PIXEL, fontSize: '13px', color: '#fff', lineHeight: 1.4 }}>
                  {profile.display_name || 'Wanderer'}
                  {profile.age ? `, ${profile.age}` : ''}
                </span>
                <div
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: '#3b82f6' }}
                >
                  <span style={{ fontFamily: PIXEL, fontSize: '7px', color: '#fff' }}>✓</span>
                </div>
              </div>

              {profile.bio && (
                <p style={{ fontFamily: PIXEL, fontSize: '7px', color: 'rgba(255,255,255,0.75)', lineHeight: 1.8 }}>
                  {profile.bio}
                </p>
              )}

              {profile.city_region && (
                <p className="flex items-center gap-1" style={{ color: 'rgba(255,255,255,0.6)' }}>
                  <MapPin size={9} />
                  <span style={{ fontFamily: PIXEL, fontSize: '7px' }}>{profile.city_region}</span>
                </p>
              )}
            </div>
          </div>

          {/* ── Stats bar ── */}
          <div className="flex" style={{ background: '#fff', border: '2px solid #000', borderTop: 'none' }}>
            {[
              { value: profile.age || '–', label: 'AGE' },
              { value: `+${interestCount}`, label: 'INTERESTS' },
              { value: vibe || '–', label: 'VIBE' },
            ].map(({ value, label }, i) => (
              <div
                key={label}
                className="flex-1 py-3 text-center overflow-hidden"
                style={{ borderLeft: i > 0 ? '2px solid #000' : 'none' }}
              >
                <div
                  className="truncate px-1"
                  style={{ fontFamily: PIXEL, fontSize: '10px', color: '#111', lineHeight: 1.4 }}
                >
                  {value}
                </div>
                <div
                  className="mt-1.5"
                  style={{ fontFamily: PIXEL, fontSize: '6px', color: '#9ca3af', letterSpacing: '0.05em' }}
                >
                  {label}
                </div>
              </div>
            ))}
          </div>

          {/* ── Tags + shared interests + CTA ── */}
          <div className="p-4 space-y-3" style={{ background: '#fff' }}>
            {/* Interest tags */}
            {profile.interests?.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {profile.interests.slice(0, 5).map((tag) => (
                  <span
                    key={tag}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-full"
                    style={{
                      fontFamily: PIXEL,
                      fontSize: '7px',
                      color: '#111',
                      background: '#f5c518',
                      border: '2px solid #000',
                      lineHeight: 1,
                    }}
                  >
                    ★ {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Shared interests banner */}
            {sharedTags.length > 0 && (
              <div
                className="flex items-center gap-2 rounded-full px-4 py-3 w-full"
                style={{ background: 'linear-gradient(90deg, #ff6b9d 0%, #ff8fab 100%)' }}
              >
                <Sparkles size={12} className="text-white shrink-0" />
                <p style={{ fontFamily: PIXEL, fontSize: '6px', color: '#fff', lineHeight: 1.8 }}>
                  YOU BOTH LIKE {sharedTags.slice(0, 2).join(' & ').toUpperCase()}
                  {sharedTags.length > 2 ? ` +${sharedTags.length - 2}` : ''}
                </p>
              </div>
            )}

            {/* Action buttons */}
            {!isMe && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={onClose}
                  className="py-3 rounded-xl hover:bg-gray-200 transition-colors"
                  style={{ fontFamily: PIXEL, fontSize: '7px', color: '#6b7280', background: '#f3f4f6' }}
                >
                  Walk away
                </button>
                <button
                  onClick={onInvite}
                  disabled={loading}
                  className="py-3 rounded-xl transition-all active:scale-95 disabled:opacity-60"
                  style={{
                    fontFamily: PIXEL,
                    fontSize: '7px',
                    color: '#fff',
                    background: 'linear-gradient(135deg, #ff6b9d, #9b59b6)',
                  }}
                >
                  {loading ? 'Sending...' : 'Invite →'}
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
