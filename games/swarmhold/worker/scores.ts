// Swarmhold's shared high-score table, in the D1 database swarmhold-scores (worker/schema.sql).
//
// The game cannot be replayed on the server (Godot's physics and the ants' pathing are not
// deterministic), so a score is trusted from the browser, within limits the server can check, as
// for MEG: each run has a ticket issued by the server when it starts, a ticket is used once and
// expires after a day, the run must have lasted a few seconds, and the score and level must be ones
// the time since the ticket could have reached. The owner chose this (.zazzcat-com/parts/games/swarmhold/
// decisions.json, trusted-scores); a cheater can still fake a plausible score.

export const PATH = "/games/retro/swarmhold";
export const BASE = `${PATH}/api`;
export const SCORES_PAGE = `${PATH}/scores`;
/** The table the game shows. */
export const TABLE_SIZE = 10;
/** The public page. */
export const PAGE_SIZE = 25;
export const NAME_MAX = 12;
/** A run shorter than this can't have scored. */
export const MIN_RUN_MS = 5_000;
export const RUN_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_BODY = 2_000;
export const MAX_LEVEL = 999;

// The bound, from godot/scripts/main.gd:
//   - an ant killed is 50 points (on_ant_killed). Ants only come out of the nests while a level is
//     being played, at most one every 1.5 s (_spawn_t ≥ max(1.5, 4.5 − 0.4 × level), the first after
//     2.5 s), and a new level clears them, so a run kills at most (seconds played) / 1.5 + one per
//     level: about 33 points a second. We allow 50.
//   - a rescue is 500 + 5 × whole seconds left + 2 × the hostage's health (_level_complete). A level
//     has at most 160 s (time_left = max(90, 160 − 10 × (level − 1))) and the hostage at most 100
//     health, so a rescue is worth at most 1,500. A run on level L has rescued L − 1 times; we allow
//     2,000 per level reached, which also covers the ants of the level's first seconds.
//   - every rescue is followed by 4 s of "RESCUED" before the next level starts (_state_t = 4.0),
//     so a run that reached level L lasted at least 4 × (L − 1) seconds.
/** The most points a second of play can earn, generously. */
export const POINTS_PER_SECOND = 50;
/** The most a level's rescue (and its first ants) can add, generously. */
export const POINTS_PER_LEVEL = 2_000;
/** The shortest a level can take: the 4 s pause after each rescue. */
export const MIN_LEVEL_MS = 4_000;

/** The highest level a run that lasted `ms` could have reached. */
export const maxLevel = (ms: number) => 1 + Math.floor(ms / MIN_LEVEL_MS);

/** The most a run that lasted `ms` and reached level `level` could score. */
export const maxScore = (ms: number, level: number) => Math.floor((ms / 1000) * POINTS_PER_SECOND) + POINTS_PER_LEVEL * level;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** A name as the table shows it: letters and digits of any alphabet, spaces and . ' _ -, at most 12 characters (MEG's rule). */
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
  if (!Number.isInteger(b.score) || (b.score as number) < 1 || (b.score as number) > 10_000_000) return "bad score";
  if (!Number.isInteger(b.level) || (b.level as number) < 1 || (b.level as number) > MAX_LEVEL) return "bad level";
  return { id: b.id, name: cleanName(b.name) || "Anonymous", score: b.score as number, level: b.level as number };
}

export interface Row { name: string; score: number; level: number; created: number }

/** The subset of Cloudflare's D1 this table uses. */
interface D1Result<T> { results: T[]; meta: { changes: number } }
export interface D1Statement { bind(...v: unknown[]): D1Statement; first<T>(): Promise<T | null>; all<T>(): Promise<D1Result<T>>; run(): Promise<D1Result<unknown>> }
export interface D1Database { prepare(sql: string): D1Statement }

/** A ticket for a new run. Unused tickets older than a day are cleared on the way. */
export async function issueRun(db: D1Database, now: number): Promise<string> {
  const id = crypto.randomUUID();
  await db.prepare("DELETE FROM runs WHERE used = 0 AND created < ?").bind(now - RUN_LIFETIME_MS).run();
  await db.prepare("INSERT INTO runs (id, created, used) VALUES (?, ?, 0)").bind(id, now).run();
  return id;
}

export type Outcome = { score: number; rank: number; name: string } | { error: string; status: number };

/** Records a run's score if its ticket is fresh and unused and the run could have earned it. */
export async function submitRun(db: D1Database, sub: Submission, now: number): Promise<Outcome> {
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
  const ahead = await db.prepare("SELECT COUNT(*) AS n FROM scores WHERE score >= ? AND id <> ?").bind(sub.score, sub.id).first<{ n: number }>();
  return { score: sub.score, rank: (ahead?.n ?? 0) + 1, name: sub.name };
}

/** The best `n` scores, ties oldest first. */
export async function loadTop(db: D1Database, n: number): Promise<Row[]> {
  const { results } = await db.prepare("SELECT name, score, level, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")
    .bind(n).all<Row>();
  return results.map((r) => ({ name: r.name, score: r.score, level: r.level, created: r.created }));
}
