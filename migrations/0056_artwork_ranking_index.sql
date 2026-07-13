CREATE INDEX IF NOT EXISTS idx_artwork_likes_created_artwork
  ON artwork_likes(created_at DESC, artwork_id);
