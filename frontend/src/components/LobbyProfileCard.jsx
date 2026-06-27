import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, MapPin, Pause, Play, Sparkles, X } from 'lucide-react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import { getProfileInitial } from '../lib/profileAvatar';

const PIXEL = "'Press Start 2P', monospace";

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
    const raw = value.trim();
    if (!raw) return list;

    if (raw.startsWith('[') && raw.endsWith(']')) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((item) => pushTag(item));
          return list;
        }
      } catch {
        // ignore and fallback to delimiter split
      }
    }

    raw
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

function getSharedTags(myTags = [], theirTags = []) {
  const mySet = new Set(normalizeTagList(myTags).map((tag) => tag.toLowerCase()));
  return normalizeTagList(theirTags).filter((tag) => mySet.has(tag.toLowerCase()));
}

function mergeTagSources(...values) {
  const seen = new Set();
  const merged = [];
  values.forEach((value) => {
    normalizeTagList(value).forEach((tag) => {
      const key = tag.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(tag);
    });
  });
  return merged;
}

function pickFirstString(...values) {
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const text = value.trim();
    if (text) return text;
  }
  return '';
}

function truncateText(value, max = 28) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 3)).trimEnd()}...`;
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

  return [...new Set(photos)];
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

function PhotoSlider({ photos, onDoubleTapLike, fallbackName }) {
  const [idx, setIdx] = useState(0);
  const [hoverSide, setHoverSide] = useState(null); // 'left' | 'right' | null
  const lastTapRef = useRef(0);

  useEffect(() => {
    if (!Array.isArray(photos) || photos.length <= 1) {
      setIdx(0);
      return;
    }
    setIdx((prev) => prev % photos.length);
  }, [photos]);

  if (!photos?.length) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#111] font-pixel text-4xl uppercase text-white">
        <span>{getProfileInitial({ display_name: fallbackName })}</span>
      </div>
    );
  }

  const stopAll = (e) => { e.stopPropagation(); e.preventDefault(); };
  const hasMultiple = photos.length > 1;
  const goPrev = () => setIdx((prev) => (prev - 1 + photos.length) % photos.length);
  const goNext = () => setIdx((prev) => (prev + 1) % photos.length);
  const handleDoubleClick = (e) => { stopAll(e); onDoubleTapLike?.(); };
  const handleTouchEnd = (e) => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      stopAll(e);
      onDoubleTapLike?.();
    }
    lastTapRef.current = now;
  };

  return (
    <div
      className="relative w-full h-full bg-black"
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); }}
      onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); }}
      onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); }}
      onDoubleClick={handleDoubleClick}
      onTouchEnd={handleTouchEnd}
    >
      <img
        src={photos[idx]}
        alt="Profile"
        className="w-full h-full"
        style={{ objectFit: 'cover', objectPosition: 'top center', pointerEvents: 'none' }}
        onError={(event) => {
          event.target.style.display = 'none';
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.25) 50%, transparent 75%)',
          zIndex: 0,
        }}
      />

      {/* Left/Right click zones for photo navigation */}
      {hasMultiple && (
        <>
          {/* Left zone — previous photo */}
          <div
            className="photo-nav-zone photo-nav-left"
            onClick={(e) => { stopAll(e); goPrev(); }}
            onMouseDown={stopAll}
            onPointerDown={stopAll}
            onMouseEnter={() => setHoverSide('left')}
            onMouseLeave={() => setHoverSide(null)}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '50%',
              height: '100%',
              zIndex: 1,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              paddingLeft: '8px',
            }}
          >
            <div
              style={{
                opacity: hoverSide === 'left' ? 0.8 : 0,
                transition: 'opacity 0.2s',
                background: 'rgba(0,0,0,0.35)',
                borderRadius: '50%',
                width: '28px',
                height: '28px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ChevronLeft size={16} color="#fff" />
            </div>
          </div>
          {/* Right zone — next photo */}
          <div
            className="photo-nav-zone photo-nav-right"
            onClick={(e) => { stopAll(e); goNext(); }}
            onMouseDown={stopAll}
            onPointerDown={stopAll}
            onMouseEnter={() => setHoverSide('right')}
            onMouseLeave={() => setHoverSide(null)}
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: '50%',
              height: '100%',
              zIndex: 1,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingRight: '8px',
            }}
          >
            <div
              style={{
                opacity: hoverSide === 'right' ? 0.8 : 0,
                transition: 'opacity 0.2s',
                background: 'rgba(0,0,0,0.35)',
                borderRadius: '50%',
                width: '28px',
                height: '28px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ChevronRight size={16} color="#fff" />
            </div>
          </div>
        </>
      )}

      {hasMultiple && (
        <div
          className="absolute bottom-0 left-0 right-0 flex justify-center items-center pointer-events-none"
          style={{ zIndex: 2, paddingBottom: '10px' }}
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

export default function LobbyProfileCard({
  profile,
  myProfile,
  onInvite,
  onClose,
  onToggleLike,
  onDoubleTapLike,
  isCurrentUser,
  loading,
  inviteDisabled,
  isBlockedByMe,
  onBlock,
  onUnblock,
}) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showLikeAnimation, setShowLikeAnimation] = useState(false);
  const sourceProfile = profile || {};
  const anthemUrlRaw = pickFirstString(sourceProfile.profileAnthemUrl, sourceProfile.profile_anthem_url);
  const anthemUrl = resolvePlayableAudioUrl(anthemUrlRaw);

  const isMe = Boolean(
    myProfile?.id &&
      (sourceProfile.id === myProfile.id ||
        sourceProfile.user_id === myProfile.id ||
        sourceProfile.id === myProfile.user_id ||
        sourceProfile.user_id === myProfile.user_id)
  );
  const isOwnProfile = Boolean(isCurrentUser ?? isMe);
  const canLike = !isOwnProfile;

  const [inviteSent, setInviteSent] = useState(
    Boolean(sourceProfile.hasReceivedInviteFromMe ?? sourceProfile.has_received_invite_from_me ?? false)
  );
  const [blockLoading, setBlockLoading] = useState(false);

  const handleInvite = async () => {
    if (inviteSent || loading || inviteDisabled) return;
    try {
      if (onInvite) {
        await onInvite();
      }
      setInviteSent(true);
    } catch (e) {}
  };

  const handleBlockToggle = async () => {
    if (blockLoading) return;
    setBlockLoading(true);
    try {
      if (isBlockedByMe) {
        await onUnblock?.();
      } else {
        await onBlock?.();
      }
    } catch (e) {
    } finally {
      setBlockLoading(false);
    }
  };

  useEffect(() => {
    // Reset when profile changes
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setInviteSent(Boolean(sourceProfile.hasReceivedInviteFromMe ?? sourceProfile.has_received_invite_from_me ?? false));
  }, [anthemUrl, sourceProfile.id, sourceProfile.user_id, sourceProfile.hasReceivedInviteFromMe, sourceProfile.has_received_invite_from_me]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const toggleAnthem = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!anthemUrl) return;

    try {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        // Reset playback position and ensure src is fresh before playing
        audio.muted = false;
        audio.volume = 1;
        audio.currentTime = 0;
        // Re-set src if it drifted or was cleared across profile switches
        if (audio.src !== anthemUrl) {
          audio.src = anthemUrl;
          audio.load();
        }
        await audio.play().catch((err) => {
          console.warn('Playback failed:', err);
          setIsPlaying(false);
        });
        setIsPlaying(true);
      }
    } catch (err) {
      console.warn('Anthem play failed:', err);
      setIsPlaying(false);
    }
  };


  const allPhotos = normalizePhotoList(
    sourceProfile.avatarUrl,
    sourceProfile.avatar_url,
    sourceProfile.photos,
    sourceProfile.additionalPhotoUrls,
    sourceProfile.additional_photo_urls,
  );

  const vibeTags = mergeTagSources(
    sourceProfile.vibeTags,
    sourceProfile.vibe_tags,
    sourceProfile.interests,
    sourceProfile.tags,
    sourceProfile.interest_genres
  );
  const myTags = mergeTagSources(
    myProfile?.vibeTags,
    myProfile?.vibe_tags,
    myProfile?.interests,
    myProfile?.tags,
    myProfile?.interest_genres
  );

  const sharedTags = getSharedTags(myTags, vibeTags);
  const displayName = pickFirstString(sourceProfile.displayName, sourceProfile.display_name) || 'Wanderer';
  const age = Number.isFinite(Number(sourceProfile.age)) ? Number(sourceProfile.age) : null;
  const shortBio = pickFirstString(
    sourceProfile.shortBio,
    sourceProfile.short_bio,
    sourceProfile.bio,
    sourceProfile.about,
    sourceProfile.profile_bio
  );
  const relationshipIntent = pickFirstString(
    sourceProfile.relationshipIntent,
    sourceProfile.relationship_intent,
    sourceProfile.connection_intent
  );

  // Anthem label parsing
  const anthemStr = sourceProfile.profileAnthem || sourceProfile.profile_anthem || '';
  const separatorMatch = anthemStr.match(/\s[–\-]\s/);
  const songName = separatorMatch
    ? anthemStr.slice(0, anthemStr.search(/\s[–\-]\s/))
    : anthemStr;
  const artistName = separatorMatch
    ? anthemStr.slice(anthemStr.search(/\s[–\-]\s/) + 3)
    : '';

  // Detail fields
  const workStudyStatus = pickFirstString(sourceProfile.workStudyStatus, sourceProfile.work_study_status);
  const interestedInRaw = sourceProfile.interested_in || sourceProfile.interestedIn;
  const interestedIn = Array.isArray(interestedInRaw) ? interestedInRaw.join(', ') : pickFirstString(interestedInRaw);
  const likesCount = Number.isFinite(Number(sourceProfile.likesCount))
    ? Number(sourceProfile.likesCount)
    : Number.isFinite(Number(sourceProfile.likes_count))
      ? Number(sourceProfile.likes_count)
      : 0;
  const isLiked = Boolean(sourceProfile.isLiked ?? sourceProfile.is_liked);
  const [visualLikeState, setVisualLikeState] = useState({ likesCount, isLiked });
  const visualLikesCount = visualLikeState.likesCount;
  const visualIsLiked = visualLikeState.isLiked;
  const isLikedRef = useRef(isLiked);
  isLikedRef.current = visualIsLiked;

  const dotLottieRef = useRef(null);
  const dotLottieTopRef = useRef(null);
  const prevIsLikedRef = useRef(isLiked);
  const lottieFrameAnimationsRef = useRef(new Map());

  const LIKE_FRAME = 100; // frame 100 = filled pink heart (liked state)

  // Shared init logic for any Lottie heart instance
  const initLottieHeart = (dotLottie) => {
    if (!dotLottie) return;
    dotLottie.addEventListener('complete', () => {
      dotLottie.pause();
      dotLottie.setFrame(isLikedRef.current ? LIKE_FRAME : 0);
    });

    const setupLottie = () => {
      dotLottie.pause();
      dotLottie.setFrame(isLikedRef.current ? LIKE_FRAME : 0);
    };

    if (dotLottie.totalFrames > 0) {
      setupLottie();
    } else {
      dotLottie.addEventListener('load', setupLottie);
    }
  };

  const handleLottieInit = (dotLottie) => {
    dotLottieRef.current = dotLottie;
    if (dotLottie) initLottieHeart(dotLottie);
  };

  const handleTopLottieInit = (dotLottie) => {
    dotLottieTopRef.current = dotLottie;
    if (dotLottie) initLottieHeart(dotLottie);
  };

  // Helper to play the heart through the intended like/unlike frame ranges.
  const playLikeSegment = (player, liked) => {
    if (!player) return;

    const previousAnimation = lottieFrameAnimationsRef.current.get(player);
    if (previousAnimation) cancelAnimationFrame(previousAnimation);

    player.pause();
    const startFrame = liked ? 0 : LIKE_FRAME;
    const lastFrame = player.totalFrames > 0 ? player.totalFrames - 1 : LIKE_FRAME;
    const endFrame = liked ? LIKE_FRAME : lastFrame;
    const durationMs = 520;
    const startTime = performance.now();

    const tick = (now) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const frame = Math.round(startFrame + (endFrame - startFrame) * eased);
      player.setFrame(frame);

      if (progress < 1) {
        lottieFrameAnimationsRef.current.set(player, requestAnimationFrame(tick));
        return;
      }

      player.setFrame(endFrame);
      lottieFrameAnimationsRef.current.delete(player);
    };

    player.setFrame(startFrame);
    if (typeof requestAnimationFrame === 'function') {
      lottieFrameAnimationsRef.current.set(player, requestAnimationFrame(tick));
    } else {
      player.setFrame(endFrame);
    }
  };

  // Helper to jump a player to the correct frame instantly
  const snapLottieFrame = (player, liked) => {
    if (!player) return;
    player.pause();
    player.setFrame(liked ? LIKE_FRAME : 0);
  };

  useEffect(() => {
    if (visualIsLiked !== prevIsLikedRef.current) {
      playLikeSegment(dotLottieRef.current, visualIsLiked);
      playLikeSegment(dotLottieTopRef.current, visualIsLiked);
      prevIsLikedRef.current = visualIsLiked;
    }
  }, [visualIsLiked]);

  useEffect(() => {
    setVisualLikeState({ likesCount, isLiked });
    prevIsLikedRef.current = isLiked;
    snapLottieFrame(dotLottieRef.current, isLiked);
    snapLottieFrame(dotLottieTopRef.current, isLiked);
  }, [sourceProfile.id, sourceProfile.user_id]);

  useEffect(() => {
    setVisualLikeState((current) => {
      if (current.likesCount === likesCount && current.isLiked === isLiked) return current;
      return { likesCount, isLiked };
    });
  }, [likesCount, isLiked]);

  useEffect(
    () => () => {
      lottieFrameAnimationsRef.current.forEach((animationId) => cancelAnimationFrame(animationId));
      lottieFrameAnimationsRef.current.clear();
    },
    []
  );

  const city = pickFirstString(sourceProfile.city, sourceProfile.city_region);
  const pronouns = pickFirstString(sourceProfile.pronouns);
  const freeTimeWindow =
    pickFirstString(sourceProfile.freeTimeWindow, sourceProfile.usual_free_window) ||
    (Array.isArray(sourceProfile.preferred_event_times)
      ? pickFirstString(sourceProfile.preferred_event_times[0])
      : '');

  const handleToggleLike = () => {
    if (!canLike) return;
    const nextLiked = !visualIsLiked;
    const nextCount = Math.max(0, visualLikesCount + (nextLiked ? 1 : -1));
    setVisualLikeState({ likesCount: nextCount, isLiked: nextLiked });
    if (!visualIsLiked) {
      setShowLikeAnimation(true);
      setTimeout(() => setShowLikeAnimation(false), 2000);
    }
    onToggleLike?.();
  };

  const handleDoubleTapLike = () => {
    if (!canLike || visualIsLiked) return;
    setVisualLikeState({ likesCount: visualLikesCount + 1, isLiked: true });
    setShowLikeAnimation(true);
    setTimeout(() => setShowLikeAnimation(false), 2000);
    onDoubleTapLike?.();
  };

  // Dispatch custom events so Phaser's scene input is disabled while the card is open.
  // This prevents clicks from bleeding through the React overlay to the game canvas.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('profileCardOpen'));
    return () => {
      window.dispatchEvent(new CustomEvent('profileCardClose'));
    };
  }, []);

  if (!profile) return null;

  // Block ALL pointer/mouse events from reaching the Phaser canvas below
  const blockEvent = (e) => { e.stopPropagation(); e.preventDefault(); };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-4 sm:p-0"
        style={{ background: 'rgba(0,0,0,0.75)', pointerEvents: 'all', isolation: 'isolate' }}
        onClick={(e) => { e.stopPropagation(); e.preventDefault(); onClose?.(); }}
        onMouseDown={blockEvent}
        onPointerDown={blockEvent}
      >
        <motion.div
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: 'spring', damping: 22, stiffness: 280 }}
          className="lobby-profile-card relative w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl"
          style={{ background: '#111', border: '3px solid #000', boxShadow: '0 0 0 3px #000, 0 25px 50px rgba(0,0,0,0.6)', minHeight: 'fit-content', pointerEvents: 'all' }}
          onClick={blockEvent}
          onMouseDown={blockEvent}
          onPointerDown={blockEvent}
        >
          <div className="relative h-80 sm:h-96">
            <PhotoSlider
              photos={allPhotos}
              fallbackName={displayName}
              onDoubleTapLike={canLike ? handleDoubleTapLike : undefined}
            />

            <AnimatePresence>
              {showLikeAnimation && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="absolute inset-0 pointer-events-none z-50 flex items-center justify-center"
                >
                  <DotLottieReact
                    src="https://lottie.host/9b0369ef-b8ac-4f78-9392-3e4a7815ef9f/IAQyi4Lqva.lottie"
                    autoplay
                    className="w-48 h-48 sm:w-64 sm:h-64 drop-shadow-2xl"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {isMe && (
              <div
                className="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full"
                style={{ background: '#FFD700', boxShadow: '0 2px 8px rgba(255,215,0,0.35)' }}
              >
                <span style={{ fontFamily: PIXEL, fontSize: '8px', color: '#111', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3 }}><Play size={8} fill="currentColor" strokeWidth={0} /> YOU</span>
              </div>
            )}


            <button
              onClick={(event) => {
                event.stopPropagation();
                onClose?.();
              }}
              className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white transition-colors"
              style={{ background: 'rgba(0,0,0,0.45)', zIndex: 10 }}
              aria-label="Close"
              title="Close"
            >
              <X size={15} />
            </button>

            <div
              className="absolute bottom-0 left-0 right-0 px-4 pt-4 space-y-1.5"
              style={{ zIndex: 3, paddingBottom: '34px' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="truncate whitespace-nowrap"
                  style={{ fontFamily: PIXEL, fontSize: '13px', color: '#fff', lineHeight: 1.4, maxWidth: pronouns ? '60%' : '100%' }}
                >
                  {displayName}
                  {age !== null ? `, ${age}` : ''}
                </span>
                {pronouns && (
                  <span
                    className="truncate whitespace-nowrap text-sm"
                    style={{ fontFamily: PIXEL, fontSize: '7px', lineHeight: 1.4, maxWidth: '40%', color: '#fff' }}
                  >
                    {pronouns}
                  </span>
                )}
                <div
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: '#3b82f6' }}
                >
                  <span style={{ fontFamily: PIXEL, fontSize: '7px', color: '#fff' }}>✓</span>
                </div>
              </div>

              {(city || freeTimeWindow) && (
                <p className="flex items-center gap-1 min-w-0" style={{ color: '#fff' }}>
                  <MapPin size={9} className="shrink-0" />
                  <span
                    className="truncate whitespace-nowrap"
                    style={{ fontFamily: PIXEL, fontSize: '7px', maxWidth: freeTimeWindow ? '55%' : '100%', color: '#fff' }}
                  >
                    {city || 'Unknown'}
                  </span>
                  {freeTimeWindow && (
                    <>
                      <span style={{ fontFamily: PIXEL, fontSize: '7px', color: '#fff' }}>•</span>
                      <span
                        className="truncate whitespace-nowrap"
                        style={{ fontFamily: PIXEL, fontSize: '7px', maxWidth: '40%', color: '#fff' }}
                      >
                        🌙 {truncateText(freeTimeWindow, 20)}
                      </span>
                    </>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* ═══ Bottom Info Panel Wrapper (Uniform White Background) ═══ */}
          <div
            style={{
              background: '#1a1a1a',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'visible',
            }}
          >
            {/* ═══ ROW A — Full-width Bio ═══ */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '44px',
                background: 'transparent',
                borderLeft: '2px solid #333',
                borderRight: '2px solid #333',
                borderBottom: '1px solid rgba(255,215,0,0.12)',
                padding: '0 12px',
              }}
            >
              <div
                className="lobby-profile-vibe-cell"
                style={{
                  fontFamily: PIXEL,
                  fontSize: '8px',
                  color: '#f0f0f0',
                  lineHeight: 1.4,
                  textAlign: 'center',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '100%',
                }}
              >
                {shortBio ? shortBio.replace(/\s+/g, ' ') : '-'}
              </div>
              <div
                style={{ fontFamily: PIXEL, fontSize: '6px', color: '#FFD700', letterSpacing: '0.08em', marginTop: '3px', fontWeight: 700 }}
              >
                BIO
              </div>
            </div>

            {/* ═══ ROW B — 2-col Likes + Vibe ═══ */}
            <div
              style={{
                display: 'flex',
                height: '44px',
                background: 'transparent',
                borderLeft: '2px solid #333',
                borderRight: '2px solid #333',
                borderBottom: '1px solid rgba(255,215,0,0.12)',
              }}
            >
              {/* Left: Likes */}
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {isMe ? (
                  <div className="flex items-center gap-1">
                    <div style={{ width: '28px', height: '28px' }}>
                      <DotLottieReact
                        src="https://lottie.host/e8730c51-9d32-4c2e-a38a-24bf3b00718b/OymOLmbe4Z.lottie"
                        loop={false}
                        autoplay={false}
                        dotLottieRefCallback={(dotLottie) => {
                          if (!dotLottie) return;
                          const goToLiked = () => {
                            dotLottie.pause?.();
                            dotLottie.setFrame?.(LIKE_FRAME);
                          };
                          if (dotLottie.totalFrames > 0) goToLiked();
                          else dotLottie.addEventListener('load', goToLiked);
                        }}
                      />
                    </div>
                    <span style={{ fontFamily: PIXEL, fontSize: '11px', color: '#FFD700', fontWeight: 700, lineHeight: 1 }}>
                      {formatFollowersCount(visualLikesCount)}
                    </span>
                    <span style={{ fontFamily: PIXEL, fontSize: '6px', color: '#888', letterSpacing: '0.05em', marginLeft: '2px' }}>LIKES</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleLike}
                    disabled={!canLike}
                    className="lobby-like-btn flex flex-col items-center justify-center px-2 h-full w-full transition-all"
                    style={{
                      cursor: canLike ? 'pointer' : 'default',
                      opacity: canLike ? 1 : 0.6,
                      background: visualIsLiked ? 'rgba(255, 215, 0, 0.08)' : 'transparent',
                      borderRadius: 0,
                      border: 'none',
                    }}
                    title={visualIsLiked ? 'Tap to unlike' : 'Tap to like this profile'}
                  >
                    <div className="flex items-center gap-1">
                      <div style={{ width: '28px', height: '28px' }}>
                        <DotLottieReact
                          src="https://lottie.host/e8730c51-9d32-4c2e-a38a-24bf3b00718b/OymOLmbe4Z.lottie"
                          loop={false}
                          autoplay={false}
                          dotLottieRefCallback={handleLottieInit}
                        />
                      </div>
                      <span style={{ fontFamily: PIXEL, fontSize: '11px', fontWeight: 700, lineHeight: 1, color: visualIsLiked ? '#FFD700' : '#FFD700' }}>
                        {formatFollowersCount(visualLikesCount)}
                      </span>
                      <span
                        style={{
                          fontFamily: PIXEL,
                          fontSize: '6px',
                          letterSpacing: '0.05em',
                          color: visualIsLiked ? '#FFD700' : '#888',
                          transition: 'color 0.2s',
                          marginLeft: '2px',
                        }}
                      >
                        {visualIsLiked ? 'LIKED!' : 'LIKES'}
                      </span>
                    </div>
                    <span
                      style={{
                        fontFamily: PIXEL,
                        fontSize: '5px',
                        color: visualIsLiked ? '#FFD700' : '#666',
                        letterSpacing: '0.08em',
                        marginTop: '2px',
                        transition: 'color 0.2s',
                      }}
                    >
                      {visualIsLiked ? '♥ YOU LIKED THIS' : 'TAP TO LIKE'}
                    </span>
                  </button>
                )}
              </div>
              {/* Divider */}
              <div style={{ width: '1px', background: 'rgba(255,215,0,0.2)', alignSelf: 'stretch' }} />
              {/* Right: Vibe */}
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  padding: '0 8px',
                }}
              >
                <div
                  className="lobby-profile-vibe-value"
                  style={{
                    fontFamily: PIXEL,
                    fontSize: '8px',
                    color: '#f0f0f0',
                    lineHeight: 1.15,
                    textAlign: 'center',
                    whiteSpace: 'normal',
                    overflow: 'visible',
                    textOverflow: 'clip',
                    maxWidth: '100%',
                  }}
                >
                  {relationshipIntent || '-'}
                </div>
                <div
                  style={{ fontFamily: PIXEL, fontSize: '6px', color: '#FFD700', letterSpacing: '0.08em', marginTop: '2px', fontWeight: 700 }}
                >
                  VIBE
                </div>
              </div>
            </div>

            {/* ═══ ROW C — Anthem Strip (~50px) ═══ */}
            {Boolean(anthemUrl) && Boolean(songName || artistName || anthemStr) && (
              <>
                <audio
                  ref={audioRef}
                  src={anthemUrl}
                  onEnded={() => setIsPlaying(false)}
                  onPause={() => setIsPlaying(false)}
                  onError={() => { console.warn('Audio element error'); setIsPlaying(false); }}
                  preload="auto"
                  playsInline
                  crossOrigin="anonymous"
                />
                <div
                  className={`anthem-strip ${isPlaying ? 'playing' : ''}`}
                  onClick={toggleAnthem}
                  style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    height: '50px',
                    padding: '12px 10px 4px 10px',
                    background: 'transparent',
                    borderLeft: isPlaying ? '3px solid #FFD700' : '2px solid #333',
                    borderRight: '2px solid #333',
                    borderBottom: '1px solid rgba(255,215,0,0.12)',
                    cursor: 'pointer',
                    overflow: 'hidden',
                    transition: 'border-left 0.2s, background 0.2s',
                  }}
                >
                  <span className="anthem-label">ANTHEM</span>
                  <div className="anthem-row">
                    <span className="anthem-play-btn">{isPlaying ? <Pause size={14} fill="currentColor" strokeWidth={0} /> : <Play size={14} fill="currentColor" strokeWidth={0} />}</span>
                    <div className="anthem-text">
                      <span className="anthem-song">{songName || 'Profile Anthem'}</span>
                      <span className="anthem-artist">{artistName}</span>
                    </div>
                    <div className={`anthem-eq ${isPlaying ? 'playing' : ''}`}>
                      <div className="bar" />
                      <div className="bar" />
                      <div className="bar" />
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ═══ ROW D — Vibe Tags (single horizontal scroll, ~34px) ═══ */}
            {vibeTags.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  height: '34px',
                  padding: '0 8px',
                  overflowX: 'auto',
                  overflowY: 'hidden',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  background: 'transparent',
                  borderLeft: '2px solid #333',
                  borderRight: '2px solid #333',
                  borderBottom: '1px solid rgba(255,215,0,0.12)',
                  flexWrap: 'nowrap',
                }}
                className="lobby-tags-scroll lobby-profile-vibe-row"
              >
                {vibeTags.map((tag) => (
                  <span
                    key={tag}
                    className="lobby-profile-vibe-tag"
                    style={{
                      fontFamily: PIXEL,
                      fontSize: '7px',
                      color: '#111',
                      background: '#FFD700',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '4px 10px',
                      lineHeight: 1,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      fontWeight: 700,
                      boxShadow: '0 2px 6px rgba(255,215,0,0.3)',
                      letterSpacing: '0.02em',
                    }}
                  >
                    ★ {tag}
                  </span>
                ))}
              </div>
            )}

            {/* ═══ ROW E — Details Section (~56px) ═══ */}
            {(() => {
              const detailCells = [
                workStudyStatus && { icon: '🎯', label: 'Looking For:', value: workStudyStatus },
                interestedIn && { icon: '💘', label: 'Interested In:', value: interestedIn },
              ].filter(Boolean);
              if (!detailCells.length) return null;
              return (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    background: 'transparent',
                    borderLeft: '2px solid #333',
                    borderRight: '2px solid #333',
                    borderBottom: isOwnProfile ? '2px solid #333' : '1px solid rgba(255,215,0,0.12)',
                    padding: '0 8px',
                    overflow: 'visible',
                  }}
                >
                  {detailCells.map((cell) => (
                    <div
                      key={cell.label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        height: '28px',
                        minWidth: 0,
                      }}
                    >
                      <span style={{ fontSize: '10px', flexShrink: 0, lineHeight: 1 }}>{cell.icon}</span>
                      <span
                        style={{
                          fontFamily: PIXEL,
                          fontSize: '8px',
                          color: '#FFD700',
                          letterSpacing: '0.05em',
                          lineHeight: 1,
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          fontWeight: 700,
                        }}
                      >
                        {cell.label}
                      </span>
                      <span
                        style={{
                          fontFamily: PIXEL,
                          fontSize: '10px',
                          color: '#f0f0f0',
                          lineHeight: 1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          flex: 1,
                          minWidth: 0,
                        }}
                      >
                        {cell.value}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* ═══ Other Profile Sections ═══ */}
            {!isOwnProfile && (
              <>
                {/* ═══ Common Interests (strictly 40px) ═══ */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    height: '40px',
                    background: 'transparent',
                    borderLeft: '2px solid #333',
                    borderRight: '2px solid #333',
                    borderBottom: '1px solid rgba(255,215,0,0.12)',
                    padding: '2px 8px',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ fontFamily: PIXEL, fontSize: '8px', color: '#FFD700', letterSpacing: '0.05em', marginBottom: '2px', fontWeight: 700 }}>
                    ★ COMMON INTERESTS
                  </div>
                  {sharedTags.length > 0 ? (
                    <div
                      className="lobby-tags-scroll"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        overflowX: 'auto',
                        overflowY: 'hidden',
                        scrollbarWidth: 'none',
                        msOverflowStyle: 'none',
                        flexWrap: 'nowrap',
                      }}
                    >
                      {sharedTags.map((tag) => (
                        <span
                          key={tag}
                          style={{
                            fontFamily: PIXEL,
                            fontSize: '7px',
                            color: '#111',
                            background: '#FFD700',
                            border: 'none',
                            borderRadius: '6px',
                            padding: '2px 8px',
                            lineHeight: 1,
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                            fontWeight: 700,
                            boxShadow: '0 2px 6px rgba(255,215,0,0.3)',
                          }}
                        >
                          ★ {tag}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontFamily: PIXEL, fontSize: '8px', color: '#666' }}>
                      No common vibes yet
                    </div>
                  )}
                </div>

                {/* ═══ Invite Button (strictly 44px) ═══ */}
                <div
                  style={{
                    background: 'transparent',
                    borderLeft: '2px solid #333',
                    borderRight: '2px solid #333',
                    borderBottom: '2px solid #333',
                    padding: '0 10px',
                    overflow: 'visible',
                  }}
                >
                  <button
                    type="button"
                    onClick={handleInvite}
                    disabled={inviteSent || loading || inviteDisabled}
                    className={`lobby-invite-btn ${(inviteSent || inviteDisabled) ? 'sent' : ''}`}
                    style={{
                      width: '100%',
                      height: '44px',
                      fontFamily: PIXEL,
                      fontSize: '9px',
                      textTransform: 'uppercase',
                      borderRadius: 0,
                      border: '2px solid #000',
                      margin: '8px 0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      transition: 'all 0.1s ease',
                      cursor: (inviteSent || inviteDisabled) ? 'default' : 'pointer',
                    }}
                  >
                    {inviteSent ? (
                      <>
                        <span>&#10003;</span>
                        <span>INVITE SENT</span>
                      </>
                    ) : inviteDisabled ? (
                      <>
                        <span>-</span>
                        <span>INVITES UNAVAILABLE</span>
                      </>
                    ) : (
                      <>
                        <span>&#9733;</span>
                        <span>{loading ? 'SENDING...' : 'SEND INVITE'}</span>
                      </>
                    )}
                  </button>
                  {(onBlock || onUnblock) && (
                    <button
                      type="button"
                      onClick={handleBlockToggle}
                      disabled={blockLoading}
                      style={{
                        width: '100%',
                        height: '34px',
                        fontFamily: PIXEL,
                        fontSize: '8px',
                        textTransform: 'uppercase',
                        borderRadius: 0,
                        border: `2px solid ${isBlockedByMe ? '#c0392b' : '#555'}`,
                        marginBottom: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        cursor: blockLoading ? 'default' : 'pointer',
                        background: isBlockedByMe ? 'rgba(192,57,43,0.08)' : 'transparent',
                        color: isBlockedByMe ? '#c0392b' : '#555',
                        transition: 'all 0.1s ease',
                      }}
                    >
                      {blockLoading
                        ? '...'
                        : isBlockedByMe
                        ? '✕ UNBLOCK USER'
                        : '⊘ BLOCK USER'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          <style>{`
            .lobby-like-btn:hover:not(:disabled) {
              background: rgba(255, 215, 0, 0.1) !important;
              transform: scale(1.04);
            }
            .lobby-like-btn:active:not(:disabled) {
              transform: scale(0.95);
            }
            .anthem-strip {
              background: rgba(0, 0, 0, 0.03);
              border-top: 1px solid rgba(0,0,0,0.08);
              border-bottom: 1px solid rgba(0,0,0,0.08);
              padding: 6px 10px;
              cursor: pointer;
              transition: background 0.2s;
            }
            .anthem-strip:hover {
              background: rgba(0,0,0,0.06);
            }
            .anthem-strip.playing {
              border-left: 3px solid #FFD700 !important;
              animation: anthemGlow 1.5s ease-in-out infinite alternate;
            }
            @keyframes anthemGlow {
              from { box-shadow: inset 0 0 0px transparent; }
              to   { box-shadow: inset 0 0 12px rgba(255,215,0,0.25); }
            }
            .anthem-label {
              font-family: ${PIXEL};
              font-size: 8px;
              color: #FFD700;
              letter-spacing: 1px;
              font-weight: 700;
            }
            .anthem-row {
              display: flex;
              align-items: center;
              justify-content: space-between;
              width: 100%;
              margin-top: 2px;
            }
            .anthem-text {
              display: flex;
              flex-direction: column;
              flex: 1;
              min-width: 0;
            }
            .anthem-song {
              font-family: ${PIXEL};
              font-size: 8px;
              color: #f0f0f0;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .anthem-artist {
              font-family: ${PIXEL};
              font-size: 6px;
              color: #888;
            }
            .anthem-play-btn {
              font-size: 12px;
              color: #FFD700;
              margin-right: 8px;
              flex-shrink: 0;
            }
            .anthem-eq {
              display: flex;
              align-items: flex-end;
              gap: 2px;
              height: 14px;
              flex-shrink: 0;
            }
            .anthem-eq .bar {
              width: 3px;
              background: #FFD700;
              height: 4px;
              animation: eqPulse 0.5s ease-in-out infinite alternate;
              animation-play-state: paused;
            }
            .anthem-strip.playing .anthem-eq .bar,
            .anthem-eq.playing .bar {
              animation-play-state: running;
            }
            .anthem-eq .bar:nth-child(2) { animation-delay: 0.15s; }
            .anthem-eq .bar:nth-child(3) { animation-delay: 0.30s; }
            @keyframes eqPulse {
              from { height: 4px; }
              to   { height: 14px; }
            }
            @keyframes lobby-like-pop {
              0% { transform: scale(0.7); opacity: 0.6; }
              45% { transform: scale(1.25); opacity: 1; }
              100% { transform: scale(1); }
            }
            @keyframes lobby-like-bounce {
              0% { transform: scale(0.6); }
              40% { transform: scale(1.25); }
              70% { transform: scale(0.95); }
              100% { transform: scale(1); }
            }
            @keyframes lobby-like-burst {
              0% {
                transform: scale(0.2);
                opacity: 0.9;
                box-shadow:
                  0 -10px 0 rgba(255,105,180,0.9),
                  8px -6px 0 rgba(255,105,180,0.8),
                  10px 2px 0 rgba(255,105,180,0.7),
                  6px 10px 0 rgba(255,105,180,0.6),
                  -6px 10px 0 rgba(255,105,180,0.6),
                  -10px 2px 0 rgba(255,105,180,0.7),
                  -8px -6px 0 rgba(255,105,180,0.8),
                  0 10px 0 rgba(255,105,180,0.7);
              }
              70% { transform: scale(1.1); opacity: 0.6; }
              100% { transform: scale(1.4); opacity: 0; }
            }
            .lobby-tags-scroll::-webkit-scrollbar {
              display: none;
            }
            .lobby-invite-btn {
              background: #FF2D78;
              color: #fff;
              box-shadow: 0 4px 0 #000;
              font-weight: 700;
              text-shadow: 0 1px 2px rgba(0,0,0,0.3);
            }
            .lobby-invite-btn:hover:not(:disabled) {
              background: #ff4d90;
            }
            .lobby-invite-btn:active:not(:disabled) {
              transform: translateY(2px);
              box-shadow: none;
            }
            .lobby-invite-btn.sent {
              background: #e5e7eb !important;
              color: #9ca3af !important;
              opacity: 0.6;
              box-shadow: none !important;
              transform: none !important;
              border-color: #d1d5db !important;
            }
          `}</style>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

