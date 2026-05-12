import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, MapPin, Clock, Sparkles } from 'lucide-react';

const SLEEP_TO_TIME = {
  'Night owl': 'Late night',
  'Early bird': 'Mornings',
};

function getSharedTags(myInterests = [], theirInterests = []) {
  const mine = myInterests.map((t) => t.toLowerCase());
  return theirInterests.filter((t) => mine.includes(t.toLowerCase()));
}

function PhotoSlider({ photos }) {
  const [idx, setIdx] = useState(0);
  if (!photos?.length) {
    return (
      <div className="w-full h-48 bg-gradient-to-br from-purple-900 to-pink-900 flex items-center justify-center rounded-t-2xl">
        <span className="text-6xl">🧑</span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-52 rounded-t-2xl overflow-hidden bg-black">
      <img
        src={photos[idx]}
        alt="Profile"
        className="w-full h-full object-cover"
        onError={(e) => { e.target.style.display = 'none'; }}
      />
      {photos.length > 1 && (
        <>
          {/* Dot indicators */}
          <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
            {photos.map((_, i) => (
              <button
                key={i}
                onClick={() => setIdx(i)}
                className={`w-1.5 h-1.5 rounded-full transition-all ${i === idx ? 'bg-white w-3' : 'bg-white/50'}`}
              />
            ))}
          </div>
          {/* Tap zones */}
          <button
            className="absolute left-0 top-0 w-1/3 h-full"
            onClick={() => setIdx((p) => Math.max(0, p - 1))}
          />
          <button
            className="absolute right-0 top-0 w-1/3 h-full"
            onClick={() => setIdx((p) => Math.min(photos.length - 1, p + 1))}
          />
        </>
      )}
    </div>
  );
}

export default function LobbyProfileCard({ profile, myProfile, onInvite, onClose, loading }) {
  if (!profile) return null;

  const allPhotos = [profile.avatar_url, ...(profile.additional_photo_urls || [])].filter(Boolean);
  const sharedTags = getSharedTags(myProfile?.interests, profile.interests);
  const freeTime = SLEEP_TO_TIME[profile.sleep_schedule] || profile.preferred_event_times?.[0] || null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.7)' }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: 'spring', damping: 20, stiffness: 300 }}
          className="relative w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl"
          style={{ background: 'linear-gradient(180deg, #1a1a2e 0%, #16213e 100%)', border: '1px solid rgba(255,255,255,0.12)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-black/50 flex items-center justify-center text-white/70 hover:text-white transition-colors"
          >
            <X size={16} />
          </button>

          {/* Photos */}
          <PhotoSlider photos={allPhotos} />

          {/* Content */}
          <div className="p-4 space-y-3">
            {/* Name + Age */}
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-white font-bold text-xl leading-tight">
                  {profile.display_name || 'Wanderer'}
                  {profile.age ? <span className="font-normal text-white/60">, {profile.age}</span> : null}
                </h2>
                {profile.city_region && (
                  <p className="flex items-center gap-1 text-white/50 text-xs mt-0.5">
                    <MapPin size={10} />
                    {profile.city_region}
                  </p>
                )}
              </div>
              {profile.relationship_intent && (
                <span className="text-[10px] px-2 py-1 rounded-full bg-white/10 text-white/60 border border-white/15 whitespace-nowrap">
                  {profile.relationship_intent}
                </span>
              )}
            </div>

            {/* Bio */}
            {profile.bio && (
              <p className="text-white/70 text-sm italic leading-relaxed">
                "{profile.bio}"
              </p>
            )}

            {/* Interests/Tags */}
            {profile.interests?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {profile.interests.slice(0, 6).map((tag) => (
                  <span
                    key={tag}
                    className="text-[11px] px-2 py-1 rounded-full border"
                    style={{
                      background: sharedTags.includes(tag) ? 'rgba(255,107,157,0.15)' : 'rgba(255,255,255,0.07)',
                      borderColor: sharedTags.includes(tag) ? 'rgba(255,107,157,0.4)' : 'rgba(255,255,255,0.15)',
                      color: sharedTags.includes(tag) ? '#ff9fc7' : 'rgba(255,255,255,0.65)',
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Shared tags highlight */}
            {sharedTags.length > 0 && (
              <div
                className="flex items-start gap-2 rounded-xl px-3 py-2.5"
                style={{ background: 'rgba(255,107,157,0.1)', border: '1px solid rgba(255,107,157,0.25)' }}
              >
                <Sparkles size={14} className="text-pink-400 shrink-0 mt-0.5" />
                <p className="text-pink-300 text-xs leading-relaxed">
                  You both like{' '}
                  <strong>
                    {sharedTags.slice(0, 2).join(' and ')}
                    {sharedTags.length > 2 ? ` +${sharedTags.length - 2} more` : ''}
                  </strong>
                </p>
              </div>
            )}

            {/* Timezone / free time */}
            {freeTime && (
              <p className="flex items-center gap-1.5 text-white/35 text-xs">
                <Clock size={11} />
                Usually free: {freeTime}
              </p>
            )}

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={onClose}
                className="py-2.5 rounded-xl text-sm font-medium text-white/50 transition-colors"
                style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)' }}
              >
                Walk away
              </button>
              <button
                onClick={onInvite}
                disabled={loading}
                className="py-2.5 rounded-xl text-sm font-bold text-white transition-all active:scale-95 disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #ff6b9d, #9b59b6)' }}
              >
                {loading ? 'Sending...' : 'Invite to Room →'}
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
