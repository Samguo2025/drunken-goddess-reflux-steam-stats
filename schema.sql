CREATE TABLE IF NOT EXISTS samples (
  bucket INTEGER PRIMARY KEY,
  sampled_at INTEGER NOT NULL,
  players INTEGER NOT NULL CHECK (players >= 0)
);
CREATE INDEX IF NOT EXISTS samples_by_time ON samples(sampled_at);
