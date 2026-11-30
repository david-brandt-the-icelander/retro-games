// King Kong's high-score table: seeds issued by the server, scores recorded only after the server has
// replayed the whole game from its seed and recorded controls (src/engine/replay.ts), and the table.
// The database is the D1 database kong-climb-scores (schema: worker/schema.sql).
import { replay } from "../src/engine/replay";
import { cleanName } from "../src/client/name";

export { replay, cleanName };

/** Rows in the game's own table screen. */
export const TABLE_SIZE = 10;
/** Rows on the web page. */
export const PAGE_SIZE = 25;
export const SEED_LIFETIME_MS = 24 * 60 * 60 * 1000;
/** A recorded game is a few kilobytes a minute; this allows hours. */
export const MAX_BODY_BYTES = 3_000_000;

/** The subset of Cloudflare's D1 types this Worker uses. */
interface D1Result<T> {
  results: T[];
  meta: { changes: number };
}
export interface D1Statement {
  bind(...v: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}
export interface D1Database {
  prepare(sql: string): D1Statement;
}

export interface Row {
  name: string;
  score: number;
  level: number;
  height: number;
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });

/** POST api/game: a fresh seed for a game about to start. */
export async function issueGame(db: D1Database): Promise<Response> {
  const id = crypto.randomUUID();
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const now = Date.now();
  await db.prepare("DELETE FROM games WHERE used = 0 AND created < ?").bind(now - SEED_LIFETIME_MS).run();
  await db.prepare("INSERT INTO games (id, seed, created, used) VALUES (?, ?, ?, 0)").bind(id, seed, now).run();
  return json({ id, seed });
}

/** POST api/score: { id, runs, name }. Replays the game and records the score the replay reaches. */
export async function submitScore(req: Request, db: D1Database): Promise<Response> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return json({ error: "too large" }, 413);
  let body: { id?: unknown; runs?: unknown; name?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "bad request" }, 400);
  }
  const { id, runs } = body;
  if (typeof id !== "string" || id.length > 64) return json({ error: "bad game id" }, 400);
  const name = cleanName(body.name);
  if (!name) return json({ error: "bad name" }, 400);

  const game = await db.prepare("SELECT seed, created, used FROM games WHERE id = ?").bind(id).first<{ seed: number; created: number; used: number }>();
  if (!game || game.used || game.created < Date.now() - SEED_LIFETIME_MS) return json({ error: "unknown or used game" }, 409);

  const result = replay(game.seed >>> 0, runs);
  if (!result) return json({ error: "the controls do not replay a whole game" }, 422);

  const claim = await db.prepare("UPDATE games SET used = 1 WHERE id = ? AND used = 0").bind(id).run();
  if (claim.meta.changes !== 1) return json({ error: "unknown or used game" }, 409);
  if (result.score <= 0) return json({ error: "no score to record" }, 422);

  const { score, level, height } = result;
  await db.prepare("INSERT INTO scores (game, name, score, level, height, created) VALUES (?, ?, ?, ?, ?, ?)").bind(id, name, score, level, height, Date.now()).run();
  const better = await db.prepare("SELECT COUNT(*) AS n FROM scores WHERE score > ?").bind(score).first<{ n: number }>();
  return json({ entry: { name, score, level, height, rank: (better?.n ?? 0) + 1 } });
}

export async function loadTop(db: D1Database, size: number): Promise<Row[]> {
  const { results } = await db
    .prepare("SELECT name, score, level, height FROM scores ORDER BY score DESC, created ASC LIMIT ?")
    .bind(size)
    .all<Row>();
  return results.map((r) => ({ name: r.name, score: r.score, level: r.level, height: r.height }));
}
