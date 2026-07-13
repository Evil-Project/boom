ALTER TABLE artwork_upload_reservations
  ADD COLUMN artwork_id TEXT;

CREATE INDEX IF NOT EXISTS idx_artwork_upload_reservations_artwork_expires
  ON artwork_upload_reservations(artwork_id, expires_at);
