-- D1 schema for Gobble Gobble's high-score table (database gobble-gobble-scores). It describes a fresh database;
-- the live one changes only through files in worker/migrations/ (docs/database-migrations.md at the repository root).
-- Issued seeds: one per game started in the browser; each can be submitted once.
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  seed INTEGER NOT NULL,
  created INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
-- Replayed, verified scores: one row per game whose player signed the table (src/name.ts).
-- No email or other personal data is kept.
CREATE TABLE IF NOT EXISTS scores (
  game TEXT PRIMARY KEY REFERENCES games(id),
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC, created ASC);
