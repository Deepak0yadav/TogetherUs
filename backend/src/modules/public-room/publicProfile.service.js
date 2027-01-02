import { query } from '../../db/client.js';

const VALID_GENDERS = ['male', 'female', 'other'];
let publicProfileSchemaReadyPromise = null;

async function ensurePublicProfileSchema() {
  if (!publicProfileSchemaReadyPromise) {
    publicProfileSchemaReadyPromise = query(`
      CREATE TABLE IF NOT EXISTS public_profiles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        display_name TEXT,
        bio TEXT,
        gender TEXT,
        date_of_birth DATE,
        interested_in TEXT[] DEFAULT '{}',
        city_region TEXT,
        city TEXT,
        country TEXT,
        languages TEXT[] DEFAULT '{}',
        interests TEXT[] DEFAULT '{}',
        interest_genres JSONB NOT NULL DEFAULT '{}'::jsonb,
        avatar_url TEXT,
        custom_avatar_url TEXT,
        additional_photo_urls TEXT[] DEFAULT '{}',
        photo_captions TEXT[] DEFAULT '{}',
        intro_video_url TEXT,
        intro_audio_url TEXT,
        profile_anthem_url TEXT,
        profile_anthem_video_id TEXT,
        age INTEGER,
        personality TEXT,
        pronouns TEXT,
        zodiac_sign TEXT,
        timezone TEXT,
        avatar_selection TEXT,
        profile_anthem TEXT,
        conversation_styles TEXT[] DEFAULT '{}',
        relationship_intent TEXT,
        smoking TEXT,
        drinking TEXT,
        fitness_level TEXT,
        sleep_schedule TEXT,
        work_study_status TEXT,
        preferred_event_times TEXT[] DEFAULT '{}',
        preferred_session_types TEXT[] DEFAULT '{}',
        comfortable_age_min INTEGER,
        comfortable_age_max INTEGER,
        phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
        selfie_verified BOOLEAN NOT NULL DEFAULT FALSE,
        community_rules_accepted BOOLEAN NOT NULL DEFAULT FALSE,
        is_complete BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS user_id UUID;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS display_name TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS bio TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS gender TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS date_of_birth DATE;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS interested_in TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS city_region TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS city TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS country TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS languages TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS interests TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS interest_genres JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS custom_avatar_url TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS additional_photo_urls TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS photo_captions TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS intro_video_url TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS intro_audio_url TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS profile_anthem_url TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS profile_anthem_video_id TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS age INTEGER;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS personality TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS pronouns TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS zodiac_sign TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS timezone TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS avatar_selection TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS profile_anthem TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS conversation_styles TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS relationship_intent TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS smoking TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS drinking TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS fitness_level TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS sleep_schedule TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS work_study_status TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS preferred_event_times TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS preferred_session_types TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS comfortable_age_min INTEGER;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS comfortable_age_max INTEGER;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS selfie_verified BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS community_rules_accepted BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS is_discoverable BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS is_complete BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS timezone TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS usual_free_window TEXT;
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS vibe_tags TEXT[] DEFAULT '{}';
      ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS connection_intent TEXT;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'public_profiles_user_id_key'
        ) THEN
          ALTER TABLE public_profiles ADD CONSTRAINT public_profiles_user_id_key UNIQUE (user_id);
        END IF;
      END $$;
      CREATE INDEX IF NOT EXISTS idx_public_profiles_user_id ON public_profiles(user_id);
      CREATE INDEX IF NOT EXISTS idx_public_profiles_is_complete ON public_profiles(is_complete);
    `).catch((error) => {
      publicProfileSchemaReadyPromise = null;
      throw error;
    });
  }

  await publicProfileSchemaReadyPromise;
}

function cleanText(value, maxLength = 255) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function cleanStringArray(value, limit = 10, itemMax = 80) {
  if (!Array.isArray(value)) return [];
  const unique = [];

  for (const item of value) {
    const cleaned = cleanText(item, itemMax);
    if (!cleaned || unique.includes(cleaned)) continue;
    unique.push(cleaned);
    if (unique.length >= limit) break;
  }

  return unique;
}

function cleanFixedStringArray(value, limit = 3, itemMax = 120) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, limit).map((item) => cleanText(item, itemMax) || '');
}

function cleanInterestGenres(value, allowedInterests = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  const allowedSet = new Set(Array.isArray(allowedInterests) ? allowedInterests : []);
  const next = {};

  for (const [interest, genres] of Object.entries(value)) {
    const cleanInterest = cleanText(interest, 40);
    if (!cleanInterest || !allowedSet.has(cleanInterest)) continue;
    const cleanGenres = cleanStringArray(genres, 5, 40);
    if (cleanGenres.length) {
      next[cleanInterest] = cleanGenres;
    }
  }

  return next;
}

function parseInteger(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseCityRegion(value) {
  const cleanedRegion = cleanText(value, 120);
  if (!cleanedRegion) {
    return { cityRegion: null, city: null, country: null };
  }

  const parts = cleanedRegion
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (!parts.length) {
    return { cityRegion: null, city: null, country: null };
  }

  const city = cleanText(parts[0], 80);
  const country = parts.length > 1 ? cleanText(parts[parts.length - 1], 80) : null;
  return {
    cityRegion: city && country ? `${city}, ${country}` : city,
    city,
    country,
  };
}

function normalizeLocationFields(cityRegionValue, cityValue, countryValue) {
  const parsedRegion = parseCityRegion(cityRegionValue);
  const city = cleanText(cityValue, 80) || parsedRegion.city;
  const country = cleanText(countryValue, 80) || parsedRegion.country;
  return {
    cityRegion: city && country ? `${city}, ${country}` : (parsedRegion.cityRegion || city),
    city,
    country,
  };
}

function computeAgeFromDateOfBirth(dateOfBirth) {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;

  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDelta = now.getUTCMonth() - dob.getUTCMonth();
  const dayDelta = now.getUTCDate() - dob.getUTCDate();

  if (monthDelta < 0 || (monthDelta === 0 && dayDelta < 0)) {
    age -= 1;
  }

  return age;
}

function computeIsComplete(profile) {
  if (!profile) return false;

  const hasDisplayName = Boolean(cleanText(profile.display_name, 40));
  const hasDateOfBirth = Boolean(profile.date_of_birth);
  const hasGender = VALID_GENDERS.includes(profile.gender);
  const hasInterestedIn = Array.isArray(profile.interested_in) && profile.interested_in.length > 0;
  const hasCityRegion = Boolean(cleanText(profile.city_region, 120));
  const hasAvatar = Boolean(cleanText(profile.avatar_url, 500000));
  const hasBio = Boolean(cleanText(profile.bio, 120));
  const hasPersonality = Boolean(cleanText(profile.personality, 40));
  const hasRelationshipIntent = Boolean(cleanText(profile.relationship_intent, 80));
  const hasInterests = Array.isArray(profile.interests) && profile.interests.length >= 3;
  const acceptedRules = profile.community_rules_accepted === true;

  return (
    hasDisplayName &&
    hasDateOfBirth &&
    hasGender &&
    hasInterestedIn &&
    hasCityRegion &&
    hasAvatar &&
    hasBio &&
    hasPersonality &&
    hasRelationshipIntent &&
    hasInterests &&
    acceptedRules
  );
}

const PROFILE_COLS = `
  id,
  user_id,
  display_name,
  bio,
  gender,
  date_of_birth::text AS date_of_birth,
  interested_in,
  city_region,
  city,
  country,
  timezone,
  pronouns,
  zodiac_sign,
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
  is_complete,
  is_discoverable,
  usual_free_window,
  vibe_tags,
  connection_intent,
  created_at,
  updated_at
`;

export async function getProfile(userId) {
  await ensurePublicProfileSchema();
  const { rows } = await query(
    `SELECT ${PROFILE_COLS} FROM public_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0] ?? null;
}

export async function upsertProfile(userId, payload = {}) {
  await ensurePublicProfileSchema();
  const existingProfile = await getProfile(userId);
  const hasOwn = (key) => Object.prototype.hasOwnProperty.call(payload, key) && payload[key] !== undefined;
  const valueFor = (key) => (hasOwn(key) ? payload[key] : existingProfile?.[key]);

  const cleanDateOfBirth = cleanText(valueFor('date_of_birth'), 20);
  const inferredAge = computeAgeFromDateOfBirth(cleanDateOfBirth);
  const cleanAge = parseInteger(valueFor('age')) ?? inferredAge;
  const rawGender = valueFor('gender');
  const cleanGender = VALID_GENDERS.includes(rawGender) ? rawGender : null;
  const cleanInterests = cleanStringArray(valueFor('interests'), 5, 40);
  const cleanInterestGenresValue = cleanInterestGenres(valueFor('interest_genres'), cleanInterests);
  const normalizedLocation = normalizeLocationFields(
    valueFor('city_region'),
    valueFor('city'),
    valueFor('country')
  );

  const { rows } = await query(
    `INSERT INTO public_profiles (
       user_id,
       display_name,
       bio,
       gender,
       date_of_birth,
       interested_in,
       city_region,
       city,
       country,
       timezone,
       pronouns,
       zodiac_sign,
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
       updated_at
     )
     VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb,
       $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
       $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, NOW()
     )
     ON CONFLICT (user_id) DO UPDATE SET
       display_name = EXCLUDED.display_name,
       bio = EXCLUDED.bio,
       gender = EXCLUDED.gender,
       date_of_birth = EXCLUDED.date_of_birth,
       interested_in = EXCLUDED.interested_in,
       city_region = EXCLUDED.city_region,
       city = EXCLUDED.city,
       country = EXCLUDED.country,
       timezone = EXCLUDED.timezone,
       pronouns = EXCLUDED.pronouns,
       zodiac_sign = EXCLUDED.zodiac_sign,
       languages = EXCLUDED.languages,
       interests = EXCLUDED.interests,
       interest_genres = EXCLUDED.interest_genres,
       avatar_url = EXCLUDED.avatar_url,
       custom_avatar_url = EXCLUDED.custom_avatar_url,
       additional_photo_urls = EXCLUDED.additional_photo_urls,
       photo_captions = EXCLUDED.photo_captions,
       intro_video_url = EXCLUDED.intro_video_url,
       intro_audio_url = EXCLUDED.intro_audio_url,
       profile_anthem = EXCLUDED.profile_anthem,
       profile_anthem_url = EXCLUDED.profile_anthem_url,
       profile_anthem_video_id = EXCLUDED.profile_anthem_video_id,
       avatar_selection = EXCLUDED.avatar_selection,
       age = EXCLUDED.age,
       personality = EXCLUDED.personality,
       conversation_styles = EXCLUDED.conversation_styles,
       relationship_intent = EXCLUDED.relationship_intent,
       smoking = EXCLUDED.smoking,
       drinking = EXCLUDED.drinking,
       fitness_level = EXCLUDED.fitness_level,
       sleep_schedule = EXCLUDED.sleep_schedule,
       work_study_status = EXCLUDED.work_study_status,
       preferred_event_times = EXCLUDED.preferred_event_times,
       preferred_session_types = EXCLUDED.preferred_session_types,
       comfortable_age_min = CASE WHEN $42 THEN EXCLUDED.comfortable_age_min ELSE public_profiles.comfortable_age_min END,
       comfortable_age_max = CASE WHEN $43 THEN EXCLUDED.comfortable_age_max ELSE public_profiles.comfortable_age_max END,
       phone_verified = EXCLUDED.phone_verified,
       selfie_verified = EXCLUDED.selfie_verified,
       community_rules_accepted = EXCLUDED.community_rules_accepted,
       updated_at = NOW()
     RETURNING ${PROFILE_COLS}`,
    [
      userId,
      cleanText(valueFor('display_name'), 40),
      cleanText(valueFor('bio'), 120),
      cleanGender,
      cleanDateOfBirth,
      cleanStringArray(valueFor('interested_in'), 4, 50),
      normalizedLocation.cityRegion,
      normalizedLocation.city,
      normalizedLocation.country,
      cleanText(valueFor('timezone'), 80),
      cleanText(valueFor('pronouns'), 40),
      cleanText(valueFor('zodiac_sign'), 20),
      cleanStringArray(valueFor('languages'), 6, 40),
      cleanInterests,
      JSON.stringify(cleanInterestGenresValue),
      cleanText(valueFor('avatar_url'), 2000000),
      cleanText(valueFor('custom_avatar_url'), 2000000),
      cleanStringArray(valueFor('additional_photo_urls'), 3, 2000000),
      cleanFixedStringArray(valueFor('photo_captions'), 3, 120),
      cleanText(valueFor('intro_video_url'), 500),
      cleanText(valueFor('intro_audio_url'), 800000),
      cleanText(valueFor('profile_anthem'), 140),
      cleanText(valueFor('profile_anthem_url'), 500),
      cleanText(valueFor('profile_anthem_video_id'), 64),
      cleanText(valueFor('avatar_selection'), 40),
      cleanAge,
      cleanText(valueFor('personality'), 40),
      cleanStringArray(valueFor('conversation_styles'), 6, 40),
      cleanText(valueFor('relationship_intent'), 80),
      cleanText(valueFor('smoking'), 40),
      cleanText(valueFor('drinking'), 40),
      cleanText(valueFor('fitness_level'), 40),
      cleanText(valueFor('sleep_schedule'), 40),
      cleanText(valueFor('work_study_status'), 180),
      cleanStringArray(valueFor('preferred_event_times'), 3, 30),
      cleanStringArray(valueFor('preferred_session_types'), 3, 40),
      parseInteger(valueFor('comfortable_age_min')),
      parseInteger(valueFor('comfortable_age_max')),
      valueFor('phone_verified') === true,
      valueFor('selfie_verified') === true,
      valueFor('community_rules_accepted') === true,
      hasOwn('comfortable_age_min'),
      hasOwn('comfortable_age_max'),
    ]
  );

  const profile = rows[0];
  const complete = computeIsComplete(profile);

  if (complete !== profile.is_complete) {
    const { rows: updated } = await query(
      `UPDATE public_profiles
       SET is_complete = $2, updated_at = NOW()
       WHERE user_id = $1
       RETURNING ${PROFILE_COLS}`,
      [userId, complete]
    );
    return updated[0];
  }

  return profile;
}

export async function isProfileComplete(userId) {
  await ensurePublicProfileSchema();
  const { rows } = await query(
    `SELECT is_complete FROM public_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0]?.is_complete === true;
}

export async function getLobbyEligibility(userId) {
  await ensurePublicProfileSchema();
  const { rows } = await query(
    `SELECT is_complete, date_of_birth, community_rules_accepted FROM public_profiles WHERE user_id = $1`,
    [userId]
  );
  const profile = rows[0];
  if (!profile || !profile.is_complete) {
    return { eligible: false, reason: 'profile_incomplete' };
  }
  if (!profile.community_rules_accepted) {
    return { eligible: false, reason: 'rules_not_accepted' };
  }
  const age = computeAgeFromDateOfBirth(profile.date_of_birth);
  if (age === null || age < 18) {
    return { eligible: false, reason: 'age_too_young' };
  }
  return { eligible: true };
}

export async function toggleLikeUser(likerId, likedId, { forceLike = false } = {}) {
  await ensurePublicProfileSchema();
  
  if (forceLike) {
    await query("INSERT INTO profile_likes (liker_id, liked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [likerId, likedId]);
  } else {
    const { rowCount } = await query("DELETE FROM profile_likes WHERE liker_id = $1 AND liked_id = $2", [likerId, likedId]);
    if (rowCount === 0) {
      await query("INSERT INTO profile_likes (liker_id, liked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [likerId, likedId]);
    }
  }

  const { rows } = await query(`
    SELECT 
      COUNT(*) AS likes_count,
      EXISTS(SELECT 1 FROM profile_likes WHERE liker_id = $1 AND liked_id = $2) AS is_liked
    FROM profile_likes 
    WHERE liked_id = $2
  `, [likerId, likedId]);

  return {
    likesCount: parseInt(rows[0].likes_count, 10),
    isLiked: rows[0].is_liked,
  };
}

