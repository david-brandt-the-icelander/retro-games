-- D1 schema for Thrustbound's high-score table (database thrustbound-scores). It is the database's
-- first migration: a fresh database is made with it, once, by whoever has Cloudflare access:
--   npx wrangler d1 execute thrustbound-scores --remote --file worker/schema.sql
-- Later changes go in worker/migrations/0002-….sql and here as well (docs/database-migrations.md).
-- Run tickets: one per run started in the browser; each can take one score, within a day.
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
-- Scores, trusted within checked limits (worker/scores.ts): one row per run whose player gave a name
-- (or "Anonymous"). No email or other personal data is kept.
CREATE TABLE IF NOT EXISTS scores (
  id TEXT PRIMARY KEY REFERENCES runs(id),
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,        -- the level the run reached (the HUD's LEVEL)
  created INTEGER NOT NULL       -- ms since epoch
);
CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC, created ASC);
