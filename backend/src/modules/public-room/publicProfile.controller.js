import * as profileService from './publicProfile.service.js';
import { verifyDescriptors } from './selfie-verify.service.js';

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

export async function upsertMyProfile(req, res, next) {
  try {
    const {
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
    if (avatar_url !== undefined && avatar_url !== null && typeof avatar_url !== 'string') {
      return res.status(400).json({ error: 'avatar_url must be a string' });
    }
    if (intro_video_url !== undefined && intro_video_url !== null && typeof intro_video_url !== 'string') {
      return res.status(400).json({ error: 'intro_video_url must be a string' });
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

    const profile = await profileService.upsertProfile(req.user.id, {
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
      email_verified: Boolean(req.user?.is_verified),
    });
    res.json({ profile });
  } catch (err) {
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
