import * as profileService from './publicProfile.service.js';

export async function getMyProfile(req, res, next) {
  try {
    const profile = await profileService.getProfile(req.user.id);
    res.json({ profile: profile ?? null });
  } catch (err) {
    next(err);
  }
}

const VALID_GENDERS = ['male', 'female', 'other'];

export async function upsertMyProfile(req, res, next) {
  try {
    const { display_name, bio, gender, interests, avatar_url, age } = req.body ?? {};

    if (display_name !== undefined && typeof display_name !== 'string') {
      return res.status(400).json({ error: 'display_name must be a string' });
    }
    if (age !== undefined && age !== null && !Number.isFinite(Number(age))) {
      return res.status(400).json({ error: 'age must be a number' });
    }
    if (gender !== undefined && !VALID_GENDERS.includes(gender)) {
      return res.status(400).json({ error: 'gender must be male, female, or other' });
    }
    if (interests !== undefined && !Array.isArray(interests)) {
      return res.status(400).json({ error: 'interests must be an array' });
    }

    const profile = await profileService.upsertProfile(req.user.id, {
      display_name,
      bio,
      gender,
      interests,
      avatar_url,
      age,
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
