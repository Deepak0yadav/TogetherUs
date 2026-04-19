-- TogetherOS Database Schema
-- Run via: psql $DATABASE_URL -f src/db/schema.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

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
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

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

-- Indexes
CREATE INDEX IF NOT EXISTS idx_couples_invite_code ON couples(invite_code);
CREATE INDEX IF NOT EXISTS idx_rooms_couple_id ON rooms(couple_id);
CREATE INDEX IF NOT EXISTS idx_sessions_room_id ON sessions(room_id);
CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON sessions(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_id ON chat_messages(room_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_read_by ON chat_messages USING GIN (read_by);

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

