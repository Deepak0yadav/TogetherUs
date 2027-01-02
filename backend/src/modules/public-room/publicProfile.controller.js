import * as profileService from './publicProfile.service.js';
import { getIO } from '../../socket.js';
import { getRedis, lobbyInstancePositionKey, lobbyUserRoomKey } from '../../db/redis.js';
import { verifyDescriptors } from './selfie-verify.service.js';
import {
  cleanupPublicProfileMedia,
  uploadPublicProfileMedia,
  isStorablePhotoUrl,
} from './publicProfileMedia.service.js';

export async function getMyProfile(req, res, next) {
  try {
    const profile = await profileService.getProfile(req.user.id);
    res.json({ profile: profile ?? null });
  } catch (err) {
    next(err);
  }
}

const VALID_GENDERS = ['male', 'female', 'other'];

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isInterestGenresObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;

  return Object.entries(value).every(
    ([key, genres]) =>
      typeof key === 'string' &&
      Array.isArray(genres) &&
      genres.every((genre) => typeof genre === 'string')
  );
}

function parseJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseJsonObject(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseBoolean(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return false;
  const normalized = value.trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
}

function normalizeString(value) {
  return typeof value === 'string' ? value : null;
}

function parseCityCountry(value) {
  const raw = normalizeString(value);
  if (!raw) {
    return { cityRegion: null, city: null, country: null };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { cityRegion: null, city: null, country: null };
  }

  const parts = trimmed
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (!parts.length) {
    return { cityRegion: null, city: null, country: null };
  }

  const city = parts[0] || null;
  const country = parts.length > 1 ? parts[parts.length - 1] : null;
  return {
    cityRegion: city && country ? `${city}, ${country}` : city,
    city,
    country,
  };
}

function resolveLocationPayload({ cityRegion, city, country }) {
  const normalizedRegion = parseCityCountry(cityRegion);
  const normalizedCity = normalizeString(city)?.trim() || null;
  const normalizedCountry = normalizeString(country)?.trim() || null;
  const finalCity = normalizedCity || normalizedRegion.city;
  const finalCountry = normalizedCountry || normalizedRegion.country;
  return {
    city_region: finalCity && finalCountry ? `${finalCity}, ${finalCountry}` : (normalizedRegion.cityRegion || finalCity),
    city: finalCity,
    country: finalCountry,
  };
}

export async function upsertMyProfile(req, res, next) {
  try {
    const {
      display_name,
      bio,
      gender,
      date_of_birth,
      interested_in,
      city_region,
      city,
      country,
      languages,
      interests,
      interest_genres,
      avatar_url,
      custom_avatar_url,
      additional_photo_urls,
      photo_captions,
      intro_video_url,
      intro_audio_url,
      profile_anthem,
      profile_anthem_url,
      profile_anthem_video_id,
      avatar_selection,
      age,
      personality,
      conversation_styles,
      relationship_intent,
      smoking,
      drinking,
      fitness_level,
      sleep_schedule,
      work_study_status,
      preferred_event_times,
      preferred_session_types,
      comfortable_age_min,
      comfortable_age_max,
      phone_verified,
      selfie_verified,
      community_rules_accepted,
    } = req.body ?? {};

    if (display_name !== undefined && typeof display_name !== 'string') {
      return res.status(400).json({ error: 'display_name must be a string' });
    }
    if (bio !== undefined && bio !== null && typeof bio !== 'string') {
      return res.status(400).json({ error: 'bio must be a string' });
    }
    if (age !== undefined && age !== null && !Number.isFinite(Number(age))) {
      return res.status(400).json({ error: 'age must be a number' });
    }
    if (gender !== undefined && !VALID_GENDERS.includes(gender)) {
      return res.status(400).json({ error: 'gender must be male, female, or other' });
    }
    if (date_of_birth !== undefined && date_of_birth !== null && typeof date_of_birth !== 'string') {
      return res.status(400).json({ error: 'date_of_birth must be a string' });
    }
    if (city_region !== undefined && city_region !== null && typeof city_region !== 'string') {
      return res.status(400).json({ error: 'city_region must be a string' });
    }
    if (city !== undefined && city !== null && typeof city !== 'string') {
      return res.status(400).json({ error: 'city must be a string' });
    }
    if (country !== undefined && country !== null && typeof country !== 'string') {
      return res.status(400).json({ error: 'country must be a string' });
    }
    if (avatar_url !== undefined && avatar_url !== null && typeof avatar_url !== 'string') {
      return res.status(400).json({ error: 'avatar_url must be a string' });
    }
    if (custom_avatar_url !== undefined && custom_avatar_url !== null && typeof custom_avatar_url !== 'string') {
      return res.status(400).json({ error: 'custom_avatar_url must be a string' });
    }
    if (intro_video_url !== undefined && intro_video_url !== null && typeof intro_video_url !== 'string') {
      return res.status(400).json({ error: 'intro_video_url must be a string' });
    }
    if (intro_audio_url !== undefined && intro_audio_url !== null && typeof intro_audio_url !== 'string') {
      return res.status(400).json({ error: 'intro_audio_url must be a string' });
    }
    if (profile_anthem_url !== undefined && profile_anthem_url !== null && typeof profile_anthem_url !== 'string') {
      return res.status(400).json({ error: 'profile_anthem_url must be a string' });
    }
    if (profile_anthem_video_id !== undefined && profile_anthem_video_id !== null && typeof profile_anthem_video_id !== 'string') {
      return res.status(400).json({ error: 'profile_anthem_video_id must be a string' });
    }
    if (comfortable_age_min !== undefined && comfortable_age_min !== null && !Number.isFinite(Number(comfortable_age_min))) {
      return res.status(400).json({ error: 'comfortable_age_min must be a number' });
    }
    if (comfortable_age_max !== undefined && comfortable_age_max !== null && !Number.isFinite(Number(comfortable_age_max))) {
      return res.status(400).json({ error: 'comfortable_age_max must be a number' });
    }
    if (phone_verified !== undefined && typeof phone_verified !== 'boolean') {
      return res.status(400).json({ error: 'phone_verified must be a boolean' });
    }
    if (selfie_verified !== undefined && typeof selfie_verified !== 'boolean') {
      return res.status(400).json({ error: 'selfie_verified must be a boolean' });
    }
    if (community_rules_accepted !== undefined && typeof community_rules_accepted !== 'boolean') {
      return res.status(400).json({ error: 'community_rules_accepted must be a boolean' });
    }

    const arrayFields = [
      ['interested_in', interested_in],
      ['languages', languages],
      ['interests', interests],
      ['additional_photo_urls', additional_photo_urls],
      ['photo_captions', photo_captions],
      ['conversation_styles', conversation_styles],
      ['preferred_event_times', preferred_event_times],
      ['preferred_session_types', preferred_session_types],
    ];

    for (const [fieldName, value] of arrayFields) {
      if (value !== undefined && !isStringArray(value)) {
        return res.status(400).json({ error: `${fieldName} must be an array of strings` });
      }
    }
    if (interest_genres !== undefined && !isInterestGenresObject(interest_genres)) {
      return res.status(400).json({ error: 'interest_genres must be an object with string-array values' });
    }
    const normalizedLocation = [city_region, city, country].some(value => value !== undefined)
      ? resolveLocationPayload({ cityRegion: city_region, city, country })
      : {};

    const profile = await profileService.upsertProfile(req.user.id, {
      display_name,
      bio,
      gender,
      date_of_birth,
      interested_in,
      city_region: normalizedLocation.city_region,
      city: normalizedLocation.city,
      country: normalizedLocation.country,
      languages,
      interests,
      interest_genres,
      avatar_url,
      custom_avatar_url,
      additional_photo_urls,
      photo_captions,
      intro_video_url,
      intro_audio_url,
      profile_anthem,
      profile_anthem_url,
      profile_anthem_video_id,
      avatar_selection,
      age,
      personality,
      conversation_styles,
      relationship_intent,
      smoking,
      drinking,
      fitness_level,
      sleep_schedule,
      work_study_status,
      preferred_event_times,
      preferred_session_types,
      comfortable_age_min,
      comfortable_age_max,
      phone_verified,
      selfie_verified,
      community_rules_accepted,
      email_verified: Boolean(req.user?.is_verified),
    });
    res.json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function upsertMyProfileFormData(req, res, next) {
  const uploadedAssets = [];
  try {
    const body = req.body ?? {};
    const photoFiles = Array.isArray(req.files?.photos) ? req.files.photos.slice(0, 3) : [];
    const customAvatarFile = Array.isArray(req.files?.customAvatar) ? req.files.customAvatar[0] : null;

    const interestedIn = parseJsonArray(body.interestedIn);
    const vibeTags = parseJsonArray(body.vibeTags);
    const interestGenres = parseJsonObject(body.interestGenres);
    const photoCaptions = parseJsonArray(body.photoCaptions);
    const existingPhotoMap = parseJsonObject(body.existingPhotoMap);
    const photoFileSlots = parseJsonArray(body.photoFileSlots)
      .map((value) => Number.parseInt(String(value), 10))
      .filter((value) => Number.isInteger(value) && value >= 0 && value < 3);

    const uploadedPhotoUrls = [];
    for (const file of photoFiles) {
      const uploadedAsset = await uploadPublicProfileMedia({
        file,
        userId: req.user?.id,
        type: 'image',
      });
      uploadedAssets.push(uploadedAsset);
      uploadedPhotoUrls.push(uploadedAsset.url);
    }

    let customAvatarUrl = normalizeString(body.existingCustomAvatarUrl);
    if (customAvatarFile) {
      const uploadedAsset = await uploadPublicProfileMedia({
        file: customAvatarFile,
        userId: req.user?.id,
        type: 'image',
      });
      uploadedAssets.push(uploadedAsset);
      customAvatarUrl = uploadedAsset.url;
    }

    const slotUrls = [null, null, null];
    for (const [rawIndex, rawUrl] of Object.entries(existingPhotoMap)) {
      const index = Number.parseInt(rawIndex, 10);
      if (!Number.isInteger(index) || index < 0 || index > 2) continue;
      const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
      if (!url) continue;
      slotUrls[index] = url;
    }
    uploadedPhotoUrls.forEach((url, uploadIndex) => {
      const preferredIndex = photoFileSlots[uploadIndex];
      if (Number.isInteger(preferredIndex) && preferredIndex >= 0 && preferredIndex < 3) {
        slotUrls[preferredIndex] = url;
        return;
      }
      const firstOpen = slotUrls.findIndex((value) => !value);
      if (firstOpen >= 0) slotUrls[firstOpen] = url;
    });

    // Filter out data: / blob: URLs — they are session-scoped and must not be persisted.
    const finalPhotoUrls = slotUrls.filter(isStorablePhotoUrl).slice(0, 3);
    const finalPhotoCaptions = slotUrls
      .map((url, index) => {
        if (!url) return null;
        const caption = photoCaptions[index];
        return typeof caption === 'string' ? caption : '';
      })
      .filter((caption) => caption !== null);

    const anthemUrl = normalizeString(body.anthemUrl);
    const normalizedLocation = resolveLocationPayload({
      cityRegion: body.cityRegion ?? body.city,
      city: body.cityName ?? body.city,
      country: body.countryName ?? body.country,
    });
    const profile = await profileService.upsertProfile(req.user.id, {
      display_name: body.displayName,
      bio: body.bio,
      gender: body.gender,
      date_of_birth: body.dateOfBirth,
      interested_in: interestedIn,
      city_region: normalizedLocation.city_region,
      city: normalizedLocation.city,
      country: normalizedLocation.country,
      interests: vibeTags,
      interest_genres: interestGenres,
      avatar_url: finalPhotoUrls[0] || null,
      custom_avatar_url: customAvatarUrl,
      additional_photo_urls: finalPhotoUrls.slice(1),
      photo_captions: finalPhotoCaptions,
      profile_anthem: body.anthem,
      profile_anthem_url: anthemUrl,
      profile_anthem_video_id: normalizeString(body.anthemVideoId),
      avatar_selection: customAvatarUrl ? null : normalizeString(body.avatarSelection),
      age: body.age,
      personality: body.personality || 'Ambivert',
      relationship_intent: body.relationshipIntent,
      work_study_status: body.quest,
      timezone: null,
      pronouns: null,
      zodiac_sign: null,
      preferred_event_times: [],
      selfie_verified: parseBoolean(body.selfieVerified),
      community_rules_accepted:
        body.communityRulesAccepted === undefined
          ? true
          : parseBoolean(body.communityRulesAccepted),
      email_verified: Boolean(req.user?.is_verified),
    });

    res.json({ profile });
  } catch (err) {
    await cleanupPublicProfileMedia(uploadedAssets);
    next(err);
  }
}

export async function checkEligibility(req, res, next) {
  try {
    const complete = await profileService.isProfileComplete(req.user.id);
    res.json({ eligible: complete });
  } catch (err) {
    next(err);
  }
}

export async function verifySelfie(req, res, next) {
  try {
    const { selfieDescriptor, referenceDescriptors } = req.body;

    if (!Array.isArray(selfieDescriptor)) {
      return res.status(400).json({ error: 'selfieDescriptor array is required' });
    }
    if (!Array.isArray(referenceDescriptors) || referenceDescriptors.length < 1) {
      return res.status(400).json({ error: 'referenceDescriptors array is required' });
    }

    const result = verifyDescriptors(referenceDescriptors, selfieDescriptor);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function toggleLikeUser(req, res, next) {
  try {
    const { userId } = req.params;
    const { forceLike } = req.body ?? {};
    
    if (!userId) {
      return res.status(400).json({ error: 'Target userId is required' });
    }
    
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Cannot like your own profile' });
    }

    const result = await profileService.toggleLikeUser(req.user.id, userId, { forceLike });
    try {
      const redis = getRedis();
      const io = getIO();
      const lobbyIds = new Set(
        (await Promise.all([
          redis.get(lobbyUserRoomKey(req.user.id)),
          redis.get(lobbyUserRoomKey(userId)),
        ])).filter(Boolean)
      );
      const payload = {
        userId,
        likedUserId: userId,
        likerId: req.user.id,
        likesCount: result.likesCount,
        likes_count: result.likesCount,
        isLiked: result.isLiked,
        is_liked: result.isLiked,
      };
      await Promise.all([...lobbyIds].map(async (lobbyId) => {
        const positionKey = lobbyInstancePositionKey(lobbyId, userId);
        const raw = await redis.get(positionKey);
        if (!raw) return;
        try {
          const current = JSON.parse(raw);
          if (current?.__reserved) return;
          await redis.setex(positionKey, 300, JSON.stringify({
            ...current,
            likesCount: result.likesCount,
            likes_count: result.likesCount,
          }));
        } catch {
          // Ignore stale or malformed lobby cache entries.
        }
      }));
      lobbyIds.forEach((lobbyId) => {
        io?.to(`lobby:${lobbyId}`).emit('lobby:profile_like_updated', payload);
      });
      io?.to(`user:${userId}`).emit('lobby:profile_like_updated', payload);
    } catch {
      // The DB update is authoritative; realtime fanout is best effort.
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
}
