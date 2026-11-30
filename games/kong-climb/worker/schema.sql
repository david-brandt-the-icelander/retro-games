-- D1 schema for King Kong's high-score table (the database kong-climb-scores). A fresh database:
--   npx wrangler d1 execute kong-climb-scores --remote --file worker/schema.sql
-- The live database changes only through files in worker/migrations/ (docs/database-migrations.md).
-- Issued seeds: one per game started in the browser; each can be submitted once.
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  seed INTEGER NOT NULL,
  created INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
-- Replayed, verified scores: the name the player typed (src/client/name.ts), the score, the level and the
-- height in metres of the stage the game ended on. No email or other personal data is kept.
CREATE TABLE IF NOT EXISTS scores (
  game TEXT PRIMARY KEY REFERENCES games(id),
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER NOT NULL,
  height INTEGER NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS scores_by_score ON scores (score DESC, created ASC);
