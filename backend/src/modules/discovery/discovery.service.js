import { pool, query } from '../../db/client.js';

// Use the same eligibility checks for both sides and on every page of results.
// Age comes from the stored birth date, never the cached profile age.
const eligibility = `
  CASE
    WHEN u.is_verified IS NOT TRUE THEN 'unverified'
    WHEN p.is_complete IS NOT TRUE OR p.community_rules_accepted IS NOT TRUE THEN 'incomplete'
    WHEN p.date_of_birth IS NULL OR p.date_of_birth > CURRENT_DATE - INTERVAL '18 years' THEN 'underage'
    WHEN p.gender IS NULL OR p.gender NOT IN ('male', 'female', 'other') OR NOT EXISTS (
      SELECT FROM unnest(p.interested_in) pref
      WHERE lower(trim(pref)) IN ('men','male','women','female','other','everyone')
    ) THEN 'preferences'
    WHEN p.relationship_intent IS NULL OR p.relationship_intent NOT IN
      ('Serious relationship','Casual dating','New friends first','Open to see where it goes')
      THEN 'preferences'
    ELSE NULL
  END`;

const settingsFields = `
  p.is_discoverable AS "isDiscoverable",
  p.interested_in AS "interestedIn", p.relationship_intent AS "relationshipIntent",
  p.comfortable_age_min AS "ageMin", p.comfortable_age_max AS "ageMax",
  ${eligibility} AS reason`;

export async function getSettings(userId) {
  const { rows } = await query(`
    SELECT ${settingsFields}
    FROM public_profiles p JOIN users u ON u.id = p.user_id
    WHERE p.user_id = $1`, [userId]);
  return rows[0] ?? { isDiscoverable: false, ageMin: null, ageMax: null, reason: 'incomplete' };
}

// Both age bounds are sent together, or both omitted. A pause is always allowed.
export async function updateSettings(userId, { isDiscoverable, ageMin, ageMax }) {
  const { rows } = await query(`
    UPDATE public_profiles p SET
      is_discoverable = COALESCE($2, p.is_discoverable),
      discovery_enabled_at = CASE WHEN $2 AND NOT p.is_discoverable
        THEN NOW() ELSE p.discovery_enabled_at END,
      last_active_at = CASE WHEN $2 THEN NOW() ELSE p.last_active_at END,
      comfortable_age_min = CASE WHEN $3 THEN $4 ELSE p.comfortable_age_min END,
      comfortable_age_max = CASE WHEN $3 THEN $5 ELSE p.comfortable_age_max END
    FROM users u
    WHERE p.user_id = $1 AND u.id = p.user_id
      AND ($2 IS NOT TRUE OR (${eligibility}) IS NULL)
    RETURNING ${settingsFields}`,
    [userId, isDiscoverable, ageMin !== undefined, ageMin, ageMax]);
  return rows[0];
}

// Refresh on authenticated visits, including returning users who never open a socket.
export async function recordActivity(userId) {
  await query(`UPDATE public_profiles SET last_active_at = NOW()
    WHERE user_id = $1 AND is_discoverable
      AND (last_active_at IS NULL OR last_active_at < NOW() - INTERVAL '1 hour')`, [userId]);
}

const profileFields = `
  p.user_id, p.gender, p.relationship_intent, p.interests, p.languages,
  p.conversation_styles, p.last_active_at,
  EXTRACT(YEAR FROM age(CURRENT_DATE, p.date_of_birth))::int AS years,
  GREATEST(18, p.comfortable_age_min) AS age_min, p.comfortable_age_max AS age_max,
  ARRAY(SELECT CASE lower(trim(pref))
    WHEN 'men' THEN 'male' WHEN 'women' THEN 'female' ELSE lower(trim(pref)) END
    FROM unnest(p.interested_in) pref) AS genders`;

export const eligibleProfiles = `
  FROM public_profiles p JOIN users u ON u.id = p.user_id
  WHERE p.is_discoverable AND p.is_complete AND p.community_rules_accepted
    AND (${eligibility}) IS NULL`;

export const notBlocked = `NOT EXISTS (SELECT FROM blocks b
        WHERE (b.blocker_id = $1 AND b.blocked_id = p.user_id)
           OR (b.blocker_id = p.user_id AND b.blocked_id = $1))`;

const sharedInterests = `ARRAY(SELECT DISTINCT item FROM unnest(c.interests) item
        WHERE item = ANY(v.interests) ORDER BY item)`;

const mutualPreferences = `(c.gender = ANY(v.genders) OR 'everyone' = ANY(v.genders))
      AND (v.gender = ANY(c.genders) OR 'everyone' = ANY(c.genders))
      AND c.years >= v.age_min AND (v.age_max IS NULL OR c.years <= v.age_max)
      AND v.years >= c.age_min AND (c.age_max IS NULL OR v.years <= c.age_max)
      AND (v.relationship_intent = c.relationship_intent OR (
        'Open to see where it goes' IN (v.relationship_intent, c.relationship_intent)
        AND 'New friends first' NOT IN (v.relationship_intent, c.relationship_intent)))`;

const publicFields = `p.user_id, p.display_name, p.gender, p.bio,
    p.city_region, p.avatar_url, p.additional_photo_urls, p.custom_avatar_url, p.avatar_selection,
    p.interests, p.relationship_intent, p.languages, p.conversation_styles, p.personality`;
const cardFields = `${publicFields}, page.years AS age, page.shared AS shared_interests`;

const activityField = `CASE WHEN p.last_active_at >= NOW() - INTERVAL '1 day' THEN 'active_today'
         ELSE 'recently_active' END AS activity`;

export async function getOwnCard(userId) {
  const { rows } = await query(`
    SELECT ${publicFields}, ${activityField},
      EXTRACT(YEAR FROM age(CURRENT_DATE, p.date_of_birth))::int AS age,
      ARRAY[]::text[] AS shared_interests
    FROM public_profiles p WHERE p.user_id = $1`, [userId]);
  return rows[0];
}

// Sort before fetching media. Each cursor resumes at the last (score, UUID) pair.
// Rotate the final ten points daily per viewer to give different profiles exposure.
const compatibleProfiles = `
  WITH viewer AS (
    SELECT ${profileFields} ${eligibleProfiles} AND p.user_id = $1
  ), candidates AS (
    SELECT ${profileFields} ${eligibleProfiles}
      AND p.user_id <> $1 AND p.last_active_at >= NOW() - INTERVAL '30 days'
      AND ${notBlocked}
      AND NOT EXISTS (SELECT FROM discovery_actions a
        WHERE a.actor_id = $1 AND a.target_id = p.user_id
          AND (a.action = 'like' OR (a.action = 'skip' AND a.created_at > NOW() - INTERVAL '7 days')))
      AND NOT EXISTS (SELECT FROM matches m
        WHERE m.user_low = LEAST($1, p.user_id) AND m.user_high = GREATEST($1, p.user_id))
  ), compatible AS (
    SELECT c.*, v.relationship_intent AS viewer_intent,
      v.languages AS viewer_languages, v.conversation_styles AS viewer_styles,
      ${sharedInterests} AS shared
    FROM viewer v CROSS JOIN candidates c
    WHERE ${mutualPreferences}
  )`;

const feed = `${compatibleProfiles}, scored AS (
    SELECT user_id, years, shared, last_active_at,
      LEAST(30, 6 * cardinality(shared))
      + CASE WHEN relationship_intent = viewer_intent THEN 20 ELSE 10 END
      + CASE WHEN last_active_at >= NOW() - INTERVAL '1 day' THEN 20
             WHEN last_active_at >= NOW() - INTERVAL '7 days' THEN 10 ELSE 0 END
      + CASE WHEN languages && viewer_languages THEN 10 ELSE 0 END
      + CASE WHEN conversation_styles && viewer_styles THEN 10 ELSE 0 END
      + abs(hashtext(user_id::text || $1::uuid::text || CURRENT_DATE::text) % 11) AS score
    FROM compatible c
    WHERE ($5::text IS NULL OR c.gender = $5)
      AND ($6::text IS NULL OR c.relationship_intent = $6)
      AND $7::boolean = EXISTS (SELECT FROM discovery_actions a
        WHERE a.actor_id = $1 AND a.target_id = c.user_id AND a.action = 'save')
  ), page AS (
    SELECT * FROM scored
    WHERE $2::int IS NULL OR (score, user_id) < ($2, $3::uuid)
    ORDER BY score DESC, user_id DESC LIMIT $4
  )
  SELECT page.score, ${cardFields},
    ${activityField}
  FROM page JOIN public_profiles p ON p.user_id = page.user_id
  ORDER BY page.score DESC, page.user_id DESC`;

export async function getRecommendations(userId, limit, cursor, { gender, intent, saved = false } = {}) {
  const settings = await getSettings(userId);
  if (settings.reason || !settings.isDiscoverable) return null;
  await recordActivity(userId);
  const { rows } = await query(feed, [userId, cursor?.score, cursor?.id, limit + 1, gender, intent, saved]);
  const last = rows[limit - 1];
  return {
    profiles: rows.slice(0, limit).map(({ score, ...profile }) => profile),
    nextCursor: rows.length > limit ? last.score + '.' + last.user_id : null,
  };
}

// Only relationships involving the signed-in user enter the inbox. A skip
// affects the recipient's view only, so it never tells the sender they were skipped.
const inbox = `
  WITH viewer AS (
    SELECT ${profileFields} ${eligibleProfiles} AND p.user_id = $1
  ), relationships AS (
    SELECT CASE WHEN actor_id = $1 THEN target_id ELSE actor_id END AS user_id,
      CASE WHEN actor_id = $1 THEN 'sent' ELSE 'received' END AS kind, created_at
    FROM discovery_actions a
    WHERE (actor_id = $1 OR target_id = $1) AND action = 'like'
      AND NOT EXISTS (SELECT FROM matches m WHERE m.user_low = LEAST(a.actor_id, a.target_id)
        AND m.user_high = GREATEST(a.actor_id, a.target_id))
      AND (actor_id = $1 OR NOT EXISTS (SELECT FROM discovery_actions s
        WHERE s.actor_id = $1 AND s.target_id = a.actor_id AND s.action = 'skip'
          AND s.created_at > NOW() - INTERVAL '7 days'))
    UNION ALL
    SELECT CASE WHEN user_low = $1 THEN user_high ELSE user_low END, 'matches', created_at
    FROM matches WHERE (user_low = $1 OR user_high = $1) AND ended_at IS NULL
  ), candidates AS (
    SELECT ${profileFields} ${eligibleProfiles} AND ${notBlocked}
      AND p.user_id IN (SELECT user_id FROM relationships)
  ), visible AS (
    SELECT c.user_id, c.years, r.kind, r.created_at, ${sharedInterests} AS shared,
      (extract(epoch FROM r.created_at) * 1000000)::bigint AS stamp
    FROM candidates c JOIN relationships r USING (user_id) CROSS JOIN viewer v
    WHERE r.kind = 'matches' OR (
      c.last_active_at >= NOW() - INTERVAL '30 days' AND ${mutualPreferences})
  ), totals AS (
    SELECT count(*) FILTER (WHERE kind = 'received')::int AS received,
           count(*) FILTER (WHERE kind = 'sent')::int AS sent,
           count(*) FILTER (WHERE kind = 'matches')::int AS matches
    FROM visible
  ), page AS (
    SELECT * FROM visible WHERE kind = $2
      AND ($3::bigint IS NULL OR (stamp, user_id) < ($3, $4::uuid))
    ORDER BY stamp DESC, user_id DESC LIMIT $5
  )
  SELECT totals.*, page.stamp::text, page.created_at AS "connectedAt", ${cardFields}
  FROM totals LEFT JOIN page ON true LEFT JOIN public_profiles p ON p.user_id = page.user_id
  ORDER BY page.stamp DESC, page.user_id DESC`;

export async function getLikes(userId, view, limit, cursor) {
  const settings = await getSettings(userId);
  if (settings.reason || !settings.isDiscoverable) return null;
  await recordActivity(userId);
  const { rows } = await query(inbox, [userId, view, cursor?.stamp, cursor?.id, limit + 1]);
  const { received, sent, matches } = rows[0];
  const last = rows[limit - 1];
  return {
    counts: { received, sent, matches },
    profiles: rows.filter(row => row.user_id).slice(0, limit)
      .map(({ received, sent, matches, stamp, ...profile }) => profile),
    nextCursor: rows.length > limit ? last.stamp + '.' + last.user_id : null,
  };
}

const MAX_DAILY_LIKES = 5;

export async function actOnProfile(userId, targetId, action, reason) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize daily limits and reciprocal likes, locking the pair in a fixed order.
    await client.query(
      'SELECT id FROM users WHERE id IN ($1, $2) ORDER BY id FOR UPDATE',
      [userId, targetId]);
    const result = await applyAction(client, userId, targetId, action, reason);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function applyAction(client, userId, targetId, action, reason) {
  const pair = [userId, targetId];
  if (action === 'unsave') {
    await client.query("DELETE FROM discovery_actions WHERE actor_id=$1 AND target_id=$2 AND action='save'", pair);
    return { action };
  }

  if (['unmatch', 'block', 'report'].includes(action)) {
    const ended = await client.query(
      `UPDATE matches SET ended_at = NOW()
       WHERE user_low = LEAST($1::uuid,$2::uuid) AND user_high = GREATEST($1::uuid,$2::uuid)
         AND ended_at IS NULL RETURNING id`, pair);
    let endedRoom;
    if (ended.rows.length) {
      const room = await client.query(
        'SELECT r.id FROM rooms r JOIN couples c ON c.id=r.couple_id WHERE c.match_id=$1', [ended.rows[0].id]);
      endedRoom = room.rows[0]?.id;
    }
    if (action === 'unmatch') return ended.rows.length ? { action, ended: true, endedRoom } : { unavailable: true };

    await client.query(
      `INSERT INTO blocks (blocker_id, blocked_id)
       SELECT $1, id FROM users WHERE id=$2 ON CONFLICT DO NOTHING`, pair);
    if (action === 'report') {
      const { rows } = await client.query(
        `INSERT INTO reports (reporter_id, reported_id, reason, context)
         SELECT $1, id, $3, 'discovery' FROM users WHERE id=$2 RETURNING id`,
        [...pair, reason]);
      if (!rows.length) return { unavailable: true };
    }
    return { action, ended: ended.rows.length > 0, endedRoom };
  }

  const { rows } = await client.query(
    `${compatibleProfiles} SELECT 1 FROM compatible WHERE user_id=$2`, pair);
  if (!rows.length) return { unavailable: true };

  if (action === 'like') {
    const count = await client.query(
      `SELECT COUNT(*)::int AS used FROM discovery_actions
       WHERE actor_id=$1 AND action='like' AND created_at >= date_trunc('day', NOW(), 'UTC')`, [userId]);
    if (count.rows[0].used >= MAX_DAILY_LIKES) return { limitReached: true };
  }

  await client.query(
    `DELETE FROM discovery_actions WHERE actor_id=$1 AND target_id=$2 AND action IN ('skip','save')`, pair);
  await client.query('INSERT INTO discovery_actions(actor_id,target_id,action) VALUES ($1,$2,$3)', [...pair, action]);

  if (action !== 'like') return { action };

  const match = await client.query(
    `INSERT INTO matches(user_low,user_high)
     SELECT LEAST($1::uuid,$2::uuid), GREATEST($1::uuid,$2::uuid)
     WHERE EXISTS (SELECT FROM discovery_actions WHERE actor_id=$2 AND target_id=$1 AND action='like')
     ON CONFLICT DO NOTHING RETURNING id`, pair);
  return { action, matched: match.rows.length > 0 };
}
