-- D1 schema for Swarmhold's high-score table (database swarmhold-scores). This is the database's
-- first migration: a fresh database is created with
--   npx wrangler d1 execute swarmhold-scores --remote --file worker/schema.sql
-- and later changes go in worker/migrations/ (docs/database-migrations.md at the repository root).
-- Scores are trusted from the browser within checked limits (worker/scores.ts).
-- Issued tickets: one per run started in the browser; each can be submitted once, within a day.
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
-- Accepted scores, with the name the player typed for the table. No email or other personal data is kept.
CREATE TABLE IF NOT EXISTS scores (
  id TEXT PRIMARY KEY REFERENCES runs(id),
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,        -- the level the run reached (the HUD's LEVEL)
  created INTEGER NOT NULL       -- ms since epoch
);
CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC, created ASC);
