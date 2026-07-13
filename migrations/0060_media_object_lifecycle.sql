ALTER TABLE artwork_images ADD COLUMN object_key TEXT;
ALTER TABLE artworks ADD COLUMN media_operation_token TEXT NOT NULL DEFAULT '';

UPDATE artwork_images
SET object_key = CASE
    WHEN instr(image_url, '/media/') > 0
      AND substr(image_url, instr(image_url, '/media/') + length('/media/')) LIKE 'artworks/%'
      THEN substr(image_url, instr(image_url, '/media/') + length('/media/'))
    WHEN instr(image_url, '/media-thumbnail/') > 0
      AND substr(image_url, instr(image_url, '/media-thumbnail/') + length('/media-thumbnail/')) LIKE 'artworks/%'
      THEN substr(image_url, instr(image_url, '/media-thumbnail/') + length('/media-thumbnail/'))
    WHEN instr(image_url, '/media-preview/') > 0
      AND substr(image_url, instr(image_url, '/media-preview/') + length('/media-preview/')) LIKE 'artworks/%'
      THEN substr(image_url, instr(image_url, '/media-preview/') + length('/media-preview/'))
    WHEN image_url LIKE 'artworks/%' THEN image_url
    ELSE NULL
  END
WHERE object_key IS NULL;

CREATE INDEX IF NOT EXISTS idx_artwork_images_object_key
  ON artwork_images(object_key);

CREATE TABLE IF NOT EXISTS media_cleanup_jobs (
  object_key TEXT PRIMARY KEY,
  not_before TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_media_cleanup_jobs_due
  ON media_cleanup_jobs(not_before, created_at);
