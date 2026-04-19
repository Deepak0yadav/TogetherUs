import { query } from '../../db/client.js';

const VALID_GENDERS = ['male', 'female', 'other'];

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

  const age = parseInteger(profile.age);
  const comfortableAgeMin = parseInteger(profile.comfortable_age_min);
  const comfortableAgeMax = parseInteger(profile.comfortable_age_max);

  const hasDisplayName = Boolean(cleanText(profile.display_name, 40));
  const hasDateOfBirth = Boolean(profile.date_of_birth);
  const hasGender = VALID_GENDERS.includes(profile.gender);
  const hasInterestedIn = Array.isArray(profile.interested_in) && profile.interested_in.length > 0;
  const hasCityRegion = Boolean(cleanText(profile.city_region, 120));
  const hasLanguages = Array.isArray(profile.languages) && profile.languages.length > 0;
  const hasAvatar = Boolean(cleanText(profile.avatar_url, 500000));
  const hasBio = Boolean(cleanText(profile.bio, 120));
  const hasPersonality = Boolean(cleanText(profile.personality, 40));
  const hasConversationStyles = Array.isArray(profile.conversation_styles) && profile.conversation_styles.length > 0;
  const hasRelationshipIntent = Boolean(cleanText(profile.relationship_intent, 80));
  const hasInterests = Array.isArray(profile.interests) && profile.interests.length > 0;
  const hasEventTimes = Array.isArray(profile.preferred_event_times) && profile.preferred_event_times.length > 0;
  const hasSessionTypes = Array.isArray(profile.preferred_session_types) && profile.preferred_session_types.length > 0;
  const hasComfortableAgeRange =
    Number.isFinite(age) &&
    age >= 18 &&
    Number.isFinite(comfortableAgeMin) &&
    Number.isFinite(comfortableAgeMax) &&
    comfortableAgeMin >= 18 &&
    comfortableAgeMin <= comfortableAgeMax;
  const acceptedRules = profile.community_rules_accepted === true;

  return (
    hasDisplayName &&
    hasDateOfBirth &&
    hasGender &&
    hasInterestedIn &&
    hasCityRegion &&
    hasLanguages &&
    hasAvatar &&
    hasBio &&
    hasPersonality &&
    hasConversationStyles &&
    hasRelationshipIntent &&
    hasInterests &&
    hasEventTimes &&
    hasSessionTypes &&
    hasComfortableAgeRange &&
    acceptedRules
  );
}

const PROFILE_COLS = `
  id,
  user_id,
  display_name,
  bio,
  gender,
  date_of_birth,
  interested_in,
  city_region,
  languages,
  interests,
  interest_genres,
  avatar_url,
  additional_photo_urls,
  intro_video_url,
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
  created_at,
  updated_at
`;

export async function getProfile(userId) {
  const { rows } = await query(
    `SELECT ${PROFILE_COLS} FROM public_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0] ?? null;
}

export async function upsertProfile(userId, payload = {}) {
  const cleanDateOfBirth = cleanText(payload.date_of_birth, 20);
  const inferredAge = computeAgeFromDateOfBirth(cleanDateOfBirth);
  const cleanAge = parseInteger(payload.age) ?? inferredAge;
  const cleanGender = VALID_GENDERS.includes(payload.gender) ? payload.gender : null;
  const cleanInterests = cleanStringArray(payload.interests, 5, 40);
  const cleanInterestGenresValue = cleanInterestGenres(payload.interest_genres, cleanInterests);

  const { rows } = await query(
    `INSERT INTO public_profiles (
       user_id,
       display_name,
       bio,
       gender,
       date_of_birth,
       interested_in,
       city_region,
       languages,
       interests,
       interest_genres,
       avatar_url,
       additional_photo_urls,
       intro_video_url,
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
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15,
       $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, NOW()
     )
     ON CONFLICT (user_id) DO UPDATE SET
       display_name = EXCLUDED.display_name,
       bio = EXCLUDED.bio,
       gender = EXCLUDED.gender,
       date_of_birth = EXCLUDED.date_of_birth,
       interested_in = EXCLUDED.interested_in,
       city_region = EXCLUDED.city_region,
       languages = EXCLUDED.languages,
       interests = EXCLUDED.interests,
       interest_genres = EXCLUDED.interest_genres,
       avatar_url = EXCLUDED.avatar_url,
       additional_photo_urls = EXCLUDED.additional_photo_urls,
       intro_video_url = EXCLUDED.intro_video_url,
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
       comfortable_age_min = EXCLUDED.comfortable_age_min,
       comfortable_age_max = EXCLUDED.comfortable_age_max,
       phone_verified = EXCLUDED.phone_verified,
       selfie_verified = EXCLUDED.selfie_verified,
       community_rules_accepted = EXCLUDED.community_rules_accepted,
       updated_at = NOW()
     RETURNING ${PROFILE_COLS}`,
    [
      userId,
      cleanText(payload.display_name, 40),
      cleanText(payload.bio, 120),
      cleanGender,
      cleanDateOfBirth,
      cleanStringArray(payload.interested_in, 4, 50),
      cleanText(payload.city_region, 120),
      cleanStringArray(payload.languages, 6, 40),
      cleanInterests,
      JSON.stringify(cleanInterestGenresValue),
      cleanText(payload.avatar_url, 500000),
      cleanStringArray(payload.additional_photo_urls, 3, 500000),
      cleanText(payload.intro_video_url, 500),
      cleanAge,
      cleanText(payload.personality, 40),
      cleanStringArray(payload.conversation_styles, 6, 40),
      cleanText(payload.relationship_intent, 80),
      cleanText(payload.smoking, 40),
      cleanText(payload.drinking, 40),
      cleanText(payload.fitness_level, 40),
      cleanText(payload.sleep_schedule, 40),
      cleanText(payload.work_study_status, 40),
      cleanStringArray(payload.preferred_event_times, 3, 30),
      cleanStringArray(payload.preferred_session_types, 3, 40),
      parseInteger(payload.comfortable_age_min),
      parseInteger(payload.comfortable_age_max),
      payload.phone_verified === true,
      payload.selfie_verified === true,
      payload.community_rules_accepted === true,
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
  const { rows } = await query(
    `SELECT is_complete FROM public_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0]?.is_complete === true;
}
