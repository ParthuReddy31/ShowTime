-- Refresh tokens for the httpOnly session cookie. Only a SHA-256 hash of each token is stored,
-- so a database leak does not hand out live sessions.
-- A "family" is one login: every refresh replaces the token with a new one in the same family.
-- Presenting an already-used token again means it was stolen, and the whole family is revoked.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGSERIAL PRIMARY KEY,
  account_id  BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  family_id   UUID NOT NULL,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_refresh_family ON refresh_tokens (family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_account_expiry ON refresh_tokens (account_id, expires_at);
