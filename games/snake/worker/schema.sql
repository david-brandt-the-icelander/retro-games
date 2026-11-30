-- D1 schema for Neon Snake's high-score table (database snake-scores). This is the database's first
-- migration: a fresh database is made from it; later changes go in worker/migrations/ (docs/database-migrations.md).
-- Apply with:
--   npx wrangler d1 execute snake-scores --remote --file worker/schema.sql
-- Run tickets: one per run started in the browser; each can be submitted once, within a day (worker/scores.ts).
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
-- Scores trusted within checked limits, with the name the player typed for the table (cleanName in worker/scores.ts).
-- No email or other personal data is kept.
CREATE TABLE IF NOT EXISTS scores (
  id TEXT PRIMARY KEY REFERENCES runs(id),
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  length INTEGER NOT NULL,       -- the length the snake reached: 4 + orbs + 3 × gold stars
  created INTEGER NOT NULL       -- ms since epoch
);
CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC, created ASC);
