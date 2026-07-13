CREATE TABLE IF NOT EXISTS artwork_upload_reservations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  image_count INTEGER NOT NULL CHECK (image_count > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_artwork_upload_reservations_user_expires
  ON artwork_upload_reservations(user_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_artwork_upload_reservations_expires
  ON artwork_upload_reservations(expires_at);
