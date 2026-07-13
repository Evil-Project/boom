ALTER TABLE novels ADD COLUMN moderation_hidden_at TEXT;

CREATE TRIGGER IF NOT EXISTS prevent_moderation_hidden_novel_publish
BEFORE UPDATE OF is_draft ON novels
WHEN OLD.moderation_hidden_at IS NOT NULL
  AND NEW.moderation_hidden_at IS NOT NULL
  AND COALESCE(NEW.is_draft, 0) = 0
BEGIN
  SELECT RAISE(ABORT, 'Novel is hidden by moderation.');
END;
