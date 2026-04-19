import { query } from '../../db/client.js';

const REQUIRED_FIELDS = ['display_name', 'age', 'gender'];
const VALID_GENDERS   = ['male', 'female', 'other'];

function computeIsComplete(profile) {
  if (!profile) return false;
  const hasRequired = REQUIRED_FIELDS.every((f) => {
    const v = profile[f];
    return v !== null && v !== undefined && String(v).trim() !== '';
  });
  const hasGender    = VALID_GENDERS.includes(profile.gender);
  const hasInterests = Array.isArray(profile.interests) && profile.interests.length > 0;
  return hasRequired && hasGender && hasInterests;
}

const PROFILE_COLS = 'id, user_id, display_name, bio, gender, interests, avatar_url, age, is_complete, created_at, updated_at';

export async function getProfile(userId) {
  const { rows } = await query(
    `SELECT ${PROFILE_COLS} FROM public_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0] ?? null;
}

export async function upsertProfile(userId, { display_name, bio, gender, interests, avatar_url, age }) {
  const cleanInterests = Array.isArray(interests) ? interests.map(String).filter(Boolean) : [];
  const cleanAge       = age != null ? parseInt(age, 10) : null;
  const cleanGender    = VALID_GENDERS.includes(gender) ? gender : null;

  const { rows } = await query(
    `INSERT INTO public_profiles (user_id, display_name, bio, gender, interests, avatar_url, age, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       display_name = EXCLUDED.display_name,
       bio          = EXCLUDED.bio,
       gender       = EXCLUDED.gender,
       interests    = EXCLUDED.interests,
       avatar_url   = EXCLUDED.avatar_url,
       age          = EXCLUDED.age,
       updated_at   = NOW()
     RETURNING ${PROFILE_COLS}`,
    [userId, display_name ?? null, bio ?? null, cleanGender, cleanInterests, avatar_url ?? null, cleanAge]
  );

  const profile = rows[0];
  const complete = computeIsComplete(profile);

  if (complete !== profile.is_complete) {
    const { rows: updated } = await query(
      `UPDATE public_profiles SET is_complete = $2, updated_at = NOW()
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
