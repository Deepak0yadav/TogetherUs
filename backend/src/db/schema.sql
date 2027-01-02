-- TogetherOS Database Schema
-- Run via: psql $DATABASE_URL -f src/db/schema.sql

-- PostgreSQL 13+ provides gen_random_uuid() without installing pgcrypto.

-- Users (email or Google)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  gender TEXT,
  password_hash TEXT,
  google_id TEXT UNIQUE,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_token_hash TEXT,
  verification_expires_at TIMESTAMPTZ,
  verification_sent_at TIMESTAMPTZ,
  reset_token_hash TEXT,
  reset_expires_at TIMESTAMPTZ,
  reset_sent_at TIMESTAMPTZ,
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_token_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_expires_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_sent_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_expires_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_sent_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE users ADD COLUMN IF NOT EXISTS selected_character_id TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS has_selected_character BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_email_key'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_google_id_key'
  ) THEN
    ALTER TABLE users ADD CONSTRAINT users_google_id_key UNIQUE (google_id);
  END IF;
END $$;

-- Admin users (permission layer on top of existing users/auth)
CREATE TABLE IF NOT EXISTS admins (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Couples (unique 2-user binding)
CREATE TABLE IF NOT EXISTS couples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Couple members (exactly 2 per couple)
CREATE TABLE IF NOT EXISTS couple_members (
  couple_id UUID NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member',
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (couple_id, user_id),
  UNIQUE (user_id)
);

-- One room per couple (persistent virtual apartment)
CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID NOT NULL UNIQUE REFERENCES couples(id) ON DELETE CASCADE,
  layout_json JSONB NOT NULL DEFAULT '{"furniture":[],"theme":"night"}',
  empty_since TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE rooms ADD COLUMN IF NOT EXISTS empty_since TIMESTAMPTZ;

-- Sessions (watch/focus history)
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  duration INTEGER,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Room chat messages (persistent)
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT NOT NULL,
  text TEXT,
  media_kind TEXT,
  media_url TEXT,
  attachment_kind TEXT,
  attachment_name TEXT,
  attachment_mime_type TEXT,
  attachment_size INTEGER,
  attachment_url TEXT,
  attachment_data_url TEXT,
  attachment_storage TEXT,
  is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
  encrypted_payload JSONB,
  read_by JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_media_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  public_id TEXT NOT NULL,
  resource_type TEXT NOT NULL DEFAULT 'image',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (room_id, public_id, resource_type)
);

ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS media_kind TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS media_url TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_kind TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_name TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_mime_type TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_size INTEGER;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_url TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_data_url TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS attachment_storage TEXT;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS is_encrypted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS encrypted_payload JSONB;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS read_by JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE chat_media_uploads ADD COLUMN IF NOT EXISTS room_id UUID;
ALTER TABLE chat_media_uploads ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE chat_media_uploads ADD COLUMN IF NOT EXISTS public_id TEXT;
ALTER TABLE chat_media_uploads ADD COLUMN IF NOT EXISTS resource_type TEXT NOT NULL DEFAULT 'image';
ALTER TABLE chat_media_uploads ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- Indexes
CREATE INDEX IF NOT EXISTS idx_couples_invite_code ON couples(invite_code);
CREATE INDEX IF NOT EXISTS idx_rooms_couple_id ON rooms(couple_id);
CREATE INDEX IF NOT EXISTS idx_sessions_room_id ON sessions(room_id);
CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON sessions(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_id ON chat_messages(room_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_read_by ON chat_messages USING GIN (read_by);
CREATE INDEX IF NOT EXISTS idx_chat_media_uploads_room_id ON chat_media_uploads(room_id);

-- Constraint: max 2 members per couple
CREATE OR REPLACE FUNCTION check_couple_size()
RETURNS TRIGGER AS $$
BEGIN
  IF (SELECT COUNT(*) FROM couple_members WHERE couple_id = NEW.couple_id) >= 2 THEN
    RAISE EXCEPTION 'A couple can have at most 2 members';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS couple_size_trigger ON couple_members;
CREATE TRIGGER couple_size_trigger
  BEFORE INSERT ON couple_members
  FOR EACH ROW EXECUTE PROCEDURE check_couple_size();

-- User Sessions (join/leave tracking)
CREATE TABLE IF NOT EXISTS user_sessions (
  id SERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  room_id VARCHAR(100),
  join_time TIMESTAMPTZ,
  leave_time TIMESTAMPTZ,
  last_join_time TIMESTAMPTZ,
  last_leave_time TIMESTAMPTZ,
  total_duration INTERVAL NOT NULL DEFAULT INTERVAL '0 seconds',
  session_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS last_join_time TIMESTAMPTZ;
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS last_leave_time TIMESTAMPTZ;
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS total_duration INTERVAL NOT NULL DEFAULT INTERVAL '0 seconds';
ALTER TABLE user_sessions ADD COLUMN IF NOT EXISTS session_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE user_sessions DROP COLUMN IF EXISTS total_hms;
ALTER TABLE user_sessions DROP COLUMN IF EXISTS total_hours;
ALTER TABLE user_sessions DROP COLUMN IF EXISTS total_minutes;
ALTER TABLE user_sessions DROP COLUMN IF EXISTS total_seconds_part;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_sessions'
      AND column_name = 'total_seconds'
  ) THEN
    EXECUTE $q$
      UPDATE user_sessions
      SET total_duration = COALESCE(total_duration, INTERVAL '0 seconds')
        + make_interval(secs => COALESCE(total_seconds, 0)::double precision)
      WHERE COALESCE(total_seconds, 0) > 0
    $q$;
  END IF;
END $$;

UPDATE user_sessions
SET
  last_join_time = COALESCE(last_join_time, join_time),
  last_leave_time = COALESCE(last_leave_time, leave_time);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'user_sessions'
      AND column_name = 'user_id'
      AND data_type <> 'uuid'
  ) THEN
    ALTER TABLE user_sessions DROP CONSTRAINT IF EXISTS user_sessions_user_id_fkey;
    ALTER TABLE user_sessions
      ALTER COLUMN user_id TYPE UUID
      USING NULL;
    ALTER TABLE user_sessions
      ADD CONSTRAINT user_sessions_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Migrate historical multi-row session history into one summary row per user.
WITH per_user AS (
  SELECT
    user_id,
    MIN(id) AS keep_id,
    GREATEST(
      COALESCE(MAX(total_duration), INTERVAL '0 seconds'),
      COALESCE(
        SUM(
          CASE
            -- Only closed legacy sessions should contribute to persisted totals.
            WHEN join_time IS NOT NULL AND leave_time IS NOT NULL
              THEN GREATEST(INTERVAL '0 seconds', leave_time - join_time)
            ELSE INTERVAL '0 seconds'
          END
        ),
        INTERVAL '0 seconds'
      )
    ) AS agg_total_duration,
    COALESCE(
      SUM(
        CASE
          WHEN join_time IS NOT NULL AND leave_time IS NOT NULL THEN 1
          ELSE 0
        END
      )::int,
      0
    ) AS agg_session_count,
    MAX(join_time) AS agg_last_join_time,
    MAX(leave_time) AS agg_last_leave_time,
    MAX(room_id) FILTER (WHERE join_time IS NOT NULL AND leave_time IS NULL) AS active_room_id,
    MAX(join_time) FILTER (WHERE leave_time IS NULL) AS active_join_time,
    MAX(leave_time) AS last_leave_time
  FROM user_sessions
  WHERE user_id IS NOT NULL
  GROUP BY user_id
),
apply_summary AS (
  UPDATE user_sessions us
  SET
    room_id = COALESCE(p.active_room_id, us.room_id),
    total_duration = p.agg_total_duration,
    session_count = p.agg_session_count,
    last_join_time = COALESCE(p.agg_last_join_time, us.last_join_time),
    last_leave_time = COALESCE(p.agg_last_leave_time, us.last_leave_time),
    join_time = p.active_join_time,
    leave_time = CASE
      WHEN p.active_join_time IS NULL THEN p.last_leave_time
      ELSE NULL
    END
  FROM per_user p
  WHERE us.id = p.keep_id
  RETURNING us.id
)
DELETE FROM user_sessions d
USING per_user p
WHERE d.user_id = p.user_id
  AND d.id <> p.keep_id;

DROP INDEX IF EXISTS idx_user_sessions_user_unique;

-- ============================================================
-- PUBLIC ROOM FEATURE TABLES
-- ============================================================

-- Public profiles (required to enter Public Room)
CREATE TABLE IF NOT EXISTS public_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT,
  bio TEXT,
  gender TEXT CHECK (gender IN ('male','female','other')),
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
  profile_anthem TEXT,
  profile_anthem_url TEXT,
  profile_anthem_video_id TEXT,
  avatar_selection TEXT,
  timezone TEXT,
  pronouns TEXT,
  zodiac_sign TEXT,
  age INTEGER,
  personality TEXT,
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
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id)
);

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
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS profile_anthem TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS profile_anthem_url TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS profile_anthem_video_id TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS avatar_selection TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS timezone TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS pronouns TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS zodiac_sign TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS age INTEGER;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS personality TEXT;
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
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS is_complete BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_profiles_gender_check'
  ) THEN
    ALTER TABLE public_profiles ADD CONSTRAINT public_profiles_gender_check
      CHECK (gender IN ('male','female','other'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'user_sessions_user_id_unique'
      AND conrelid = 'user_sessions'::regclass
  ) THEN
    ALTER TABLE user_sessions
      ADD CONSTRAINT user_sessions_user_id_unique UNIQUE (user_id);
  END IF;
END $$;

ALTER TABLE user_sessions DROP COLUMN IF EXISTS total_seconds;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'public_profiles_user_id_key'
  ) THEN
    ALTER TABLE public_profiles ADD CONSTRAINT public_profiles_user_id_key UNIQUE (user_id);
  END IF;
END $$;

-- Profile Likes (lobby functionality)
CREATE TABLE IF NOT EXISTS profile_likes (
  liker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  liked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (liker_id, liked_id)
);
CREATE INDEX IF NOT EXISTS idx_profile_likes_liked_id ON profile_likes(liked_id);

-- Live events (scheduled group sessions in Public Room)
-- Valid status values: scheduled | live | ended | cancelled
CREATE TABLE IF NOT EXISTS live_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  host_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  scheduled_at TIMESTAMPTZ NOT NULL,
  live_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  max_male_slots INTEGER NOT NULL DEFAULT 10,
  max_female_slots INTEGER NOT NULL DEFAULT 10,
  max_other_slots INTEGER NOT NULL DEFAULT 5,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  start_time TIMESTAMPTZ,
  total_rounds INTEGER NOT NULL DEFAULT 1,
  match_duration_sec INTEGER NOT NULL DEFAULT 60,
  state VARCHAR(20) DEFAULT 'scheduled',
  is_active BOOLEAN DEFAULT TRUE,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE live_events ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS host_user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS live_at TIMESTAMPTZ;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS max_male_slots INTEGER NOT NULL DEFAULT 10;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS max_female_slots INTEGER NOT NULL DEFAULT 10;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS max_other_slots INTEGER NOT NULL DEFAULT 5;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 60;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS total_rounds INTEGER NOT NULL DEFAULT 1;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS match_duration_sec INTEGER NOT NULL DEFAULT 60;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS state VARCHAR(20) DEFAULT 'scheduled';
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}';
ALTER TABLE live_events ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE live_events
SET start_time = COALESCE(start_time, scheduled_at)
WHERE start_time IS NULL;

UPDATE live_events
SET state = status
WHERE state IS DISTINCT FROM status;

-- Guard: status must be a valid event state
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'live_events_status_check'
  ) THEN
    ALTER TABLE live_events
      ADD CONSTRAINT live_events_status_check
      CHECK (status IN ('scheduled', 'live', 'ended', 'cancelled'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'live_events_state_check'
  ) THEN
    ALTER TABLE live_events
      ADD CONSTRAINT live_events_state_check
      CHECK (state IN ('scheduled', 'live', 'ended', 'cancelled'));
  END IF;
END $$;

-- Event participants
-- Valid status values: waitlisted | confirmed | joined_live | left_live | no_show
CREATE TABLE IF NOT EXISTS event_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES live_events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gender VARCHAR(10) NOT NULL DEFAULT 'unknown',
  status TEXT NOT NULL DEFAULT 'waitlisted',
  gender_at_join TEXT,
  joined_waitlist_at TIMESTAMPTZ DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  joined_live_at TIMESTAMPTZ,
  left_live_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (event_id, user_id)
);

ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS gender_at_join TEXT;
ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS gender VARCHAR(10) NOT NULL DEFAULT 'unknown';
ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;
ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS joined_live_at TIMESTAMPTZ;
ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS left_live_at TIMESTAMPTZ;
ALTER TABLE event_participants ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE event_participants
SET gender = COALESCE(NULLIF(gender_at_join, ''), NULLIF(gender, ''), 'unknown')
WHERE gender IS NULL OR gender = '' OR gender = 'unknown';

-- Guard: participant status must be a valid state
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_participants_status_check'
  ) THEN
    ALTER TABLE event_participants
      ADD CONSTRAINT event_participants_status_check
      CHECK (status IN ('waitlisted', 'confirmed', 'joined_live', 'left_live', 'no_show'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_participants_event_user_key'
  ) THEN
    ALTER TABLE event_participants ADD CONSTRAINT event_participants_event_user_key UNIQUE (event_id, user_id);
  END IF;
END $$;

-- Notification idempotency log
-- UNIQUE (event_id, user_id, notification_type) ensures each template is sent once
-- Valid notification_type values: waitlist_joined | seat_confirmed | reminder_24h |
--   reminder_1h | reminder_10m | event_live_now
CREATE TABLE IF NOT EXISTS event_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES live_events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent',
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 1,
  sent_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (event_id, user_id, notification_type)
);

ALTER TABLE event_notification_logs ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'sent';
ALTER TABLE event_notification_logs ADD COLUMN IF NOT EXISTS error_message TEXT;
ALTER TABLE event_notification_logs ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 1;

-- Guard: idempotency unique key
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_notification_logs_idempotency_key'
  ) THEN
    ALTER TABLE event_notification_logs
      ADD CONSTRAINT event_notification_logs_idempotency_key
      UNIQUE (event_id, user_id, notification_type);
  END IF;
END $$;

-- Guard: notification status must be valid
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'event_notification_logs_status_check'
  ) THEN
    ALTER TABLE event_notification_logs
      ADD CONSTRAINT event_notification_logs_status_check
      CHECK (status IN ('sent', 'failed', 'pending'));
  END IF;
END $$;

-- ============================================================
-- PUBLIC LOBBY SHARDS FEATURE TABLES
-- ============================================================

-- Public lobby metadata (user-created or system-generated shards)
CREATE TABLE IF NOT EXISTS public_lobbies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lobby_id TEXT NOT NULL UNIQUE,
  name TEXT,
  vibe_tag TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  capacity INTEGER NOT NULL DEFAULT 20,
  gender_balance_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_system_generated BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'full', 'expired')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_active_at TIMESTAMPTZ DEFAULT NOW(),
  expired_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_public_lobbies_status ON public_lobbies(status);
CREATE INDEX IF NOT EXISTS idx_public_lobbies_created_by ON public_lobbies(created_by);
CREATE INDEX IF NOT EXISTS idx_public_lobbies_last_active ON public_lobbies(last_active_at);
CREATE INDEX IF NOT EXISTS idx_public_lobbies_lobby_id ON public_lobbies(lobby_id);

-- Lobby analytics (track joins, leaves, duration)
CREATE TABLE IF NOT EXISTS lobby_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lobby_id TEXT NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('join', 'leave', 'create')),
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lobby_analytics_lobby_id ON lobby_analytics(lobby_id);
CREATE INDEX IF NOT EXISTS idx_lobby_analytics_user_id ON lobby_analytics(user_id);
CREATE INDEX IF NOT EXISTS idx_lobby_analytics_event_type ON lobby_analytics(event_type);
CREATE INDEX IF NOT EXISTS idx_lobby_analytics_created_at ON lobby_analytics(created_at);

-- Indexes for public room tables
CREATE INDEX IF NOT EXISTS idx_public_profiles_user_id ON public_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_public_profiles_is_complete ON public_profiles(is_complete);

CREATE INDEX IF NOT EXISTS idx_live_events_status ON live_events(status);
CREATE INDEX IF NOT EXISTS idx_live_events_scheduled_at ON live_events(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_live_events_status_scheduled ON live_events(status, scheduled_at);

CREATE INDEX IF NOT EXISTS idx_event_participants_event_id ON event_participants(event_id);
CREATE INDEX IF NOT EXISTS idx_event_participants_user_id ON event_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_event_participants_status ON event_participants(event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_participants_gender ON event_participants(event_id, gender_at_join, status);

CREATE INDEX IF NOT EXISTS idx_event_notification_logs_event_user ON event_notification_logs(event_id, user_id);

-- ============================================================
-- LOBBY DISCOVERY FEATURE TABLES
-- ============================================================

-- Tracks outcomes of trial rooms (for analytics, not exposed to users)
CREATE TABLE IF NOT EXISTS trial_room_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id TEXT NOT NULL,
  user1_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user2_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  extended BOOLEAN DEFAULT FALSE,
  resulted_in_couple BOOLEAN DEFAULT FALSE,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Single-row all-time matched pairs counter
CREATE TABLE IF NOT EXISTS matched_pairs_stats (
  id INTEGER PRIMARY KEY DEFAULT 1,
  total_pairs_matched BIGINT NOT NULL DEFAULT 0,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT only_one_row CHECK (id = 1)
);

-- Per-lobby all-time matched pairs (no FK so stats persist after lobby deletion)
CREATE TABLE IF NOT EXISTS public_room_pair_stats (
  lobby_id TEXT PRIMARY KEY,
  total_pairs_matched BIGINT NOT NULL DEFAULT 0,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO matched_pairs_stats (id, total_pairs_matched)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

-- One-time reset: start counting from zero going forward.
CREATE TABLE IF NOT EXISTS stats_resets (
  reset_name TEXT PRIMARY KEY,
  reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM stats_resets WHERE reset_name = 'pairs_reset_2026_05_29'
  ) THEN
    UPDATE matched_pairs_stats
    SET total_pairs_matched = 0,
        last_updated_at = NOW()
    WHERE id = 1;

    DELETE FROM public_room_pair_stats;

    INSERT INTO stats_resets (reset_name) VALUES ('pairs_reset_2026_05_29');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_trial_room_outcomes_room_id ON trial_room_outcomes(room_id);
CREATE INDEX IF NOT EXISTS idx_trial_room_outcomes_users ON trial_room_outcomes(user1_id, user2_id);
CREATE INDEX IF NOT EXISTS idx_event_notification_logs_status ON event_notification_logs(status);
CREATE INDEX IF NOT EXISTS idx_event_notification_logs_type ON event_notification_logs(notification_type);

-- Lobby-specific profile fields
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS timezone TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS usual_free_window TEXT;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS vibe_tags TEXT[] DEFAULT '{}';
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS connection_intent TEXT;

-- User blocks (bidirectional lobby enforcement)
CREATE TABLE IF NOT EXISTS blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (blocker_id, blocked_id)
);

ALTER TABLE blocks ADD COLUMN IF NOT EXISTS blocker_id UUID;
ALTER TABLE blocks ADD COLUMN IF NOT EXISTS blocked_id UUID;
ALTER TABLE blocks ADD COLUMN IF NOT EXISTS room_id TEXT;
ALTER TABLE blocks ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'blocks_pair_key'
  ) THEN
    ALTER TABLE blocks ADD CONSTRAINT blocks_pair_key UNIQUE (blocker_id, blocked_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_id);
CREATE INDEX IF NOT EXISTS idx_blocks_room_id ON blocks(room_id);

-- User reports
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  context TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS reporter_id UUID;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS reported_id UUID;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS details TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS context TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reports_status_check'
  ) THEN
    ALTER TABLE reports ADD CONSTRAINT reports_status_check
      CHECK (status IN ('pending', 'reviewed', 'dismissed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reports_reporter ON reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_reported ON reports(reported_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status);

-- ============================================================
-- PUBLIC LOBBY IMPROVEMENTS
-- ============================================================

-- Add is_default flag so the permanent lobby is never expired
ALTER TABLE public_lobbies ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE;

-- Permanent default lobby — fixed id, always active, never expired
INSERT INTO public_lobbies (lobby_id, name, vibe_tag, is_system_generated, is_default, status)
VALUES ('DEFAULT-LOBBY-001', 'Default Lobby', 'Chill Vibes', TRUE, TRUE, 'active')
ON CONFLICT (lobby_id) DO UPDATE
  SET is_default = TRUE,
      status     = 'active',
      name       = EXCLUDED.name;

-- ============================================================
-- LOBBY SLOT RESERVATION FEATURE
-- ============================================================

-- Persistent per-user lobby membership record.
-- status: 'active' = present in lobby; 'reserved' = in private room, slot held.
CREATE TABLE IF NOT EXISTS public_lobby_members (
  lobby_id        TEXT        NOT NULL,
  user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gender          TEXT,
  status          VARCHAR(20) NOT NULL DEFAULT 'active',
  private_room_id UUID        REFERENCES rooms(id) ON DELETE SET NULL,
  reserved_at     TIMESTAMPTZ,
  joined_at       TIMESTAMPTZ DEFAULT NOW(),
  last_seen       TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (lobby_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_lobby_members_status  ON public_lobby_members(lobby_id, status);
CREATE INDEX IF NOT EXISTS idx_lobby_members_priv_rm ON public_lobby_members(private_room_id);

-- Origin lobby tracking on couple rooms so users can return after private room.
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS origin_lobby_id   TEXT;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS origin_lobby_name VARCHAR(80);

-- Discovery is a separate opt-in. Never infer consent from old lobby profiles or likes.
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS is_discoverable BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS discovery_enabled_at TIMESTAMPTZ;
ALTER TABLE public_profiles ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_discovery_active ON public_profiles(last_active_at DESC, user_id)
  WHERE is_discoverable AND is_complete AND community_rules_accepted;

CREATE TABLE IF NOT EXISTS discovery_actions (
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('like', 'skip', 'save')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (actor_id, target_id, action),
  CHECK (actor_id <> target_id)
);
CREATE INDEX IF NOT EXISTS idx_discovery_incoming ON discovery_actions(target_id, action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discovery_outgoing ON discovery_actions(actor_id, action, created_at DESC);

-- An unordered pair has one row. Keep ended matches to prevent resurfacing.
CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  CHECK (user_low < user_high),
  UNIQUE (user_low, user_high)
);
CREATE INDEX IF NOT EXISTS idx_matches_high ON matches(user_high, created_at DESC);

CREATE TABLE IF NOT EXISTS match_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);
-- A match gets its own code-free room. The normal code-based membership stays intact.
ALTER TABLE couples ADD COLUMN IF NOT EXISTS match_id UUID REFERENCES matches(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_couple_match ON couples(match_id);
ALTER TABLE match_messages ADD COLUMN IF NOT EXISTS room_invite TEXT
  CHECK (room_invite IN ('pending', 'accepted', 'declined', 'cancelled', 'expired'));
CREATE UNIQUE INDEX IF NOT EXISTS idx_match_pending_room ON match_messages(match_id)
  WHERE room_invite = 'pending';

CREATE INDEX IF NOT EXISTS idx_match_history ON match_messages(match_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_match_unread ON match_messages(match_id, sender_id) WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_notification_history ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  push_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  email_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  settings JSONB NOT NULL DEFAULT '{}'
);
