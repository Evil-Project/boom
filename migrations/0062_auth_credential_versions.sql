ALTER TABLE users
  ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 1 CHECK (auth_version >= 1);

ALTER TABLE auth_sessions
  ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 1 CHECK (auth_version >= 1);

ALTER TABLE auth_mfa_challenges
  ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 1 CHECK (auth_version >= 1);

CREATE INDEX IF NOT EXISTS idx_user_totp_credentials_rotation
  ON user_totp_credentials(updated_at, user_id);
