// Thrustbound's shared high-score table, in the D1 database thrustbound-scores (worker/schema.sql).
// The game runs in Godot and cannot be replayed on the server, so a score is trusted from the browser,
// within limits the server can check: each run has a ticket issued by the server when it starts, a
// ticket is used once and expires after a day, the run must have lasted a few seconds, and the score
// (and the level reached) must be one the time since the ticket could have earned. The owner chose
// this (.zazzcat-com/parts/games/thrustbound/decisions.json, trusted-scores); a cheater can still fake a plausible score.

export const PATH = "/games/retro/thrustbound";
export const BASE = `${PATH}/api`;
export const SCORES_PAGE = `${PATH}/scores`;
/** The table the game shows, and GET {BASE}/scores returns. */
export const TABLE_SIZE = 10;
/** The public page. */
export const PAGE_SIZE = 25;
export const NAME_MAX = 12;
/** A run shorter than this can't have scored. */
export const MIN_RUN_MS = 5_000;
export const RUN_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_BODY = 2_000;

// The plausibility bound, from the game's scoring (godot/scripts/main.gd), generously:
//
// - Aliens: at most 150 points each (ALIEN_SCORES), and they can't be shot faster than they arrive:
//   a new one spawns at most every 0.5 / (1 + 0.05 × level) seconds (_spawn_logic), so at most
//   2 + 0.1 × level a second. Taken at the highest level the run reached, for all of its time.
// - Crystals: 250 × min(level, 4), so at most 1,000 each; the first falls after 10 s at the earliest and
//   the next 14 s later at the earliest. Counted as one at the start and one every 10 s.
// - Deliveries: 100 for each rocket part and fuel pod; a level has at most 2 parts and 6 pods (800).
// - Lift-off: 500 × the level, for every level up to the one reached (250 × level × (level + 1)).
//
// A level takes well over 8 seconds (six fuel pods, each at least a second apart after the last is
// delivered, then the lift-off and the landing, about five seconds of animation), so a run that lasted
// `ms` reached at most level 1 + ms / 8 s.

export const ALIEN_POINTS_MAX = 150;
export const CRYSTAL_POINTS_MAX = 1_000;
export const CRYSTAL_EVERY_MS = 10_000;
export const DELIVERIES_PER_LEVEL = 800;
export const LEVEL_MIN_MS = 8_000;

/** The highest level a run that lasted `ms` could have reached. */
export const maxLevel = (ms: number) => 1 + Math.floor(ms / LEVEL_MIN_MS);

/** The most a run that lasted `ms` and reached level `level` could score. */
export function maxScore(ms: number, level: number): number {
  const secs = ms / 1000;
  const aliens = secs * ALIEN_POINTS_MAX * (2 + 0.1 * level);
  const crystals = (1 + Math.floor(ms / CRYSTAL_EVERY_MS)) * CRYSTAL_POINTS_MAX;
  const levels = DELIVERIES_PER_LEVEL * level + 250 * level * (level + 1);
  return Math.floor(aliens + crystals + levels);
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** A name as the table shows it: letters and digits of any alphabet, spaces and . ' _ -, at most 12 characters (as MEG's). */
export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const kept = raw.slice(0, 200).normalize("NFC").replace(/[^\p{L}\p{N} .'_-]/gu, "").replace(/\s+/g, " ").trim();
  const name = [...kept].slice(0, NAME_MAX).join("").trim();
  return /[\p{L}\p{N}]/u.test(name) ? name : "";
}

export interface Submission { id: string; name: string; score: number; level: number }

/** The submission, or why it is refused. */
export function parseSubmission(body: unknown): Submission | string {
  if (!body || typeof body !== "object") return "bad request";
  const b = body as Record<string, unknown>;
  if (typeof b.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id)) return "bad id";
  if (!Number.isInteger(b.score) || (b.score as number) < 1 || (b.score as number) > 100_000_000) return "bad score";
  if (!Number.isInteger(b.level) || (b.level as number) < 1 || (b.level as number) > 100_000) return "bad level";
  return { id: b.id, name: cleanName(b.name) || "Anonymous", score: b.score as number, level: b.level as number };
}

export interface Row { name: string; score: number; level: number; created: number }

/** The subset of Cloudflare's D1 types this Worker uses. */
export interface D1Result<T> { results: T[]; meta: { changes: number } }
export interface D1Statement { bind(...v: unknown[]): D1Statement; first<T>(): Promise<T | null>; all<T>(): Promise<D1Result<T>>; run(): Promise<D1Result<unknown>> }
export interface D1Database { prepare(sql: string): D1Statement }

/** A ticket for a new run. Tickets that were never used are cleared once they expire. */
export async function issueRun(db: D1Database, now = Date.now()): Promise<string> {
  const id = crypto.randomUUID();
  await db.prepare("DELETE FROM runs WHERE used = 0 AND created < ?").bind(now - RUN_LIFETIME_MS).run();
  await db.prepare("INSERT INTO runs (id, created, used) VALUES (?, ?, 0)").bind(id, now).run();
  return id;
}

/** Records a run's score, once, if the run's time could have earned it. */
export async function submitRun(db: D1Database, sub: Submission, now = Date.now()):
    Promise<{ score: number; rank: number; name: string } | { error: string; status: number }> {
  const run = await db.prepare("SELECT created, used FROM runs WHERE id = ?").bind(sub.id).first<{ created: number; used: number }>();
  const age = run ? now - run.created : -1;
  if (!run || run.used || age > RUN_LIFETIME_MS) return { error: "unknown or used run", status: 409 };
  if (age < MIN_RUN_MS) return { error: "too soon", status: 422 };
  if (sub.level > maxLevel(age) || sub.score > maxScore(age, sub.level)) return { error: "not a score that run could reach", status: 422 };
  const claim = await db.prepare("UPDATE runs SET used = 1 WHERE id = ? AND used = 0").bind(sub.id).run();
  if (claim.meta.changes !== 1) return { error: "unknown or used run", status: 409 };
  await db.prepare("INSERT INTO scores (id, name, score, level, created) VALUES (?, ?, ?, ?, ?)")
    .bind(sub.id, sub.name, sub.score, sub.level, now).run();
  // Ties list oldest first, so the new row comes after every row scoring as much.
  const ahead = await db.prepare("SELECT COUNT(*) AS n FROM scores WHERE score >= ? AND id != ?").bind(sub.score, sub.id).first<{ n: number }>();
  return { score: sub.score, rank: (ahead?.n ?? 0) + 1, name: sub.name };
}

/** The best `n` scores, best first, ties oldest first. */
export async function loadTop(db: D1Database, n: number): Promise<Row[]> {
  const { results } = await db.prepare("SELECT name, score, level, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")
    .bind(n).all<Row>();
  return results.map((r) => ({ name: r.name, score: r.score, level: r.level, created: r.created }));
}
