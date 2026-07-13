UPDATE artworks
SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at)
WHERE strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS NOT NULL
  AND created_at <> strftime('%Y-%m-%dT%H:%M:%fZ', created_at);

UPDATE novels
SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at)
WHERE strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS NOT NULL
  AND created_at <> strftime('%Y-%m-%dT%H:%M:%fZ', created_at);

UPDATE activity_events
SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at)
WHERE strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS NOT NULL
  AND created_at <> strftime('%Y-%m-%dT%H:%M:%fZ', created_at);

UPDATE media_cleanup_jobs
SET not_before = strftime('%Y-%m-%dT%H:%M:%fZ', not_before)
WHERE strftime('%Y-%m-%dT%H:%M:%fZ', not_before) IS NOT NULL
  AND not_before <> strftime('%Y-%m-%dT%H:%M:%fZ', not_before);

UPDATE media_cleanup_jobs
SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at)
WHERE strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS NOT NULL
  AND created_at <> strftime('%Y-%m-%dT%H:%M:%fZ', created_at);

UPDATE media_cleanup_jobs
SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', updated_at)
WHERE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) IS NOT NULL
  AND updated_at <> strftime('%Y-%m-%dT%H:%M:%fZ', updated_at);
