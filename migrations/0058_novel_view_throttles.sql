CREATE TABLE IF NOT EXISTS novel_view_throttles (
  novel_id TEXT NOT NULL REFERENCES novels(id) ON DELETE CASCADE,
  viewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_counted_epoch INTEGER NOT NULL,
  PRIMARY KEY (novel_id, viewer_user_id)
);

CREATE INDEX IF NOT EXISTS idx_novel_view_throttles_viewer
  ON novel_view_throttles(viewer_user_id, novel_id);

CREATE TRIGGER IF NOT EXISTS trg_novel_view_throttles_insert
AFTER INSERT ON novel_view_throttles
BEGIN
  UPDATE novels
  SET view_count = COALESCE(view_count, 0) + 1
  WHERE id = NEW.novel_id;
END;

CREATE TRIGGER IF NOT EXISTS trg_novel_view_throttles_update
AFTER UPDATE OF last_counted_epoch ON novel_view_throttles
WHEN NEW.last_counted_epoch > OLD.last_counted_epoch
BEGIN
  UPDATE novels
  SET view_count = COALESCE(view_count, 0) + 1
  WHERE id = NEW.novel_id;
END;
