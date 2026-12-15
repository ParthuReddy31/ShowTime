CREATE TABLE IF NOT EXISTS accounts (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS profiles (
  id          BIGSERIAL PRIMARY KEY,
  account_id  BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  avatar      TEXT NOT NULL DEFAULT 'teal',
  is_kids     BOOLEAN NOT NULL DEFAULT false,
  language    TEXT NOT NULL DEFAULT 'en-US',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (account_id, name)
);

CREATE TABLE IF NOT EXISTS watchlist (
  profile_id  BIGINT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  media_type  TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  media_id    INTEGER NOT NULL,
  title       TEXT NOT NULL,
  poster_path TEXT,
  backdrop_path TEXT,
  added_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, media_type, media_id)
);

CREATE TABLE IF NOT EXISTS watch_progress (
  profile_id    BIGINT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  media_type    TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  media_id      INTEGER NOT NULL,
  title         TEXT NOT NULL,
  backdrop_path TEXT,
  position_sec  INTEGER NOT NULL DEFAULT 0,
  duration_sec  INTEGER NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, media_type, media_id)
);
CREATE INDEX IF NOT EXISTS idx_progress_recent ON watch_progress (profile_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ratings (
  profile_id  BIGINT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  media_type  TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
  media_id    INTEGER NOT NULL,
  rating      SMALLINT NOT NULL CHECK (rating IN (-1, 1)),
  rated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, media_type, media_id)
);
