-- D1 schema for Rampart's high-score table (database rampart-scores, binding DB). This file is the
-- database's first migration: it was new on 2026-11-30, so apply it once to create the tables:
--   npx wrangler d1 execute rampart-scores --remote --file worker/schema.sql
-- Later changes go in worker/migrations/, numbered from 0002 (docs/database-migrations.md).
-- Run tickets: one per run started in the browser; each takes one score, within a day.
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, created INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
-- Trusted scores, checked against the run's time and level (worker/scores.ts): one per run whose
-- player gave a name. No email or other personal data is kept. Every score is kept.
CREATE TABLE IF NOT EXISTS scores (
  id TEXT PRIMARY KEY REFERENCES runs(id),
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,   -- the level the run reached (1, 2, … as the HUD shows it)
  created INTEGER NOT NULL  -- ms since epoch
);
CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC, created ASC);
