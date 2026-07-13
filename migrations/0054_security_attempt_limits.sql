ALTER TABLE auth_mfa_challenges
  ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE auth_mfa_challenges
  ADD COLUMN last_attempt_at TEXT;

CREATE INDEX IF NOT EXISTS idx_auth_mfa_challenges_active_user
  ON auth_mfa_challenges(user_id, consumed_at, expires_at);
