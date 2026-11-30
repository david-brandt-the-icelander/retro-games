-- D1 schema for Deep Claim's shared high-score table (database deep-claim-scores). This file is the
-- database's first migration: a fresh database is made from it, once, with
--   npx wrangler d1 execute deep-claim-scores --remote --file worker/schema.sql
-- and every later change goes in worker/migrations/, numbered from 0002 (docs/database-migrations.md).
--
-- Runs: one ticket per run started in the browser (POST .../api/run); each takes one score, within a day.
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
-- Scores the server found plausible for their run's time and shaft (worker/scores.ts), with the name the
-- player typed for the table. No email or other personal data is kept.
CREATE TABLE IF NOT EXISTS scores (
  id TEXT PRIMARY KEY REFERENCES runs(id),
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  shaft INTEGER NOT NULL,   -- the shaft the run reached, 1 to 20 (20 when the claim is worked out)
  created INTEGER NOT NULL  -- ms since epoch
);
CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC, created ASC);
