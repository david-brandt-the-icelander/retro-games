// Deep Claim's shared high-score table, in the D1 database deep-claim-scores (worker/schema.sql).
// The game cannot be replayed on the server (its Godot simulation is not deterministic), so a score is
// trusted from the browser, within limits the server can check: each run has a ticket issued by the
// server when it starts, a ticket is used once and expires after a day, the run must have lasted a few
// seconds, and the score must be one the run's time and the shaft it reached could have earned. The
// owner chose this (.zazzcat-com/parts/games/deep-claim/decisions.json, trusted-scores); a cheater can still fake a
// plausible score.

export const PATH = "/games/retro/deep-claim";
export const BASE = `${PATH}/api`;
export const SCORES_PAGE = `${PATH}/scores`;
/** The table the game and the API show. */
export const TABLE_SIZE = 10;
/** The public page. */
export const PAGE_SIZE = 25;
export const NAME_MAX = 12;
/** A run shorter than this can't have scored. */
export const MIN_RUN_MS = 5_000;
export const RUN_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_BODY = 2_000;
export const SHAFTS = 20;

// How much a run can score (godot/scripts/main.gd and level.gd):
// - Ore: every piece pays its metal's credits (120 to 900). A shaft holds 9 to 15 pieces worth 3,770 to
//   7,670 credits (121,900 for all twenty). Dying reloads the shaft with its ore, and a run has three
//   miners, so a run collects ore from at most `shaft + 2` shaft attempts: at most (shaft + 2) × 8,000.
//   Picking ore up takes time too: even a perfect run on the richest shaft takes well over 15 s for its
//   7,670 credits (about 500 a second), so ore is also at most 600 credits for every second of the run.
// - Collapse bonus: the time left on a cleared shaft's collapse timer, 10 credits a second; the longest
//   timer is 140 s, so at most 1,500 a shaft, for every shaft cleared (at most `shaft`).
// - Miner bonus: 1,000 for each of at most three miners alive after the last shaft.
// A whole game played well comes to about 135,000; the bound for a whole game is 209,000,
// and no run can claim more than 600 credits of ore for each second it lasted.
export const ORE_PER_SECOND = 600;
export const ORE_PER_SHAFT = 8_000;
export const COLLAPSE_BONUS_PER_SHAFT = 1_500;
export const MINER_BONUS = 3 * 1_000;

/** The most a run that lasted `ms` and reached shaft `shaft` could score. */
export const maxScore = (ms: number, shaft: number) =>
  Math.min(Math.floor((ms / 1000) * ORE_PER_SECOND), (shaft + 2) * ORE_PER_SHAFT) + shaft * COLLAPSE_BONUS_PER_SHAFT + MINER_BONUS;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

/** A name as the table shows it: letters and digits of any alphabet, spaces and . ' _ -, at most 12 characters. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const kept = raw.slice(0, 200).normalize("NFC").replace(/[^\p{L}\p{N} .'_-]/gu, "").replace(/\s+/g, " ").trim();
  const name = [...kept].slice(0, NAME_MAX).join("").trim();
  return /[\p{L}\p{N}]/u.test(name) ? name : "";
}

export interface Submission { id: string; name: string; score: number; shaft: number }

/** The submission, or why it is refused. */
export function parseSubmission(body: unknown): Submission | string {
  if (!body || typeof body !== "object") return "bad request";
  const b = body as Record<string, unknown>;
  if (typeof b.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id)) return "bad id";
  if (!Number.isInteger(b.score) || (b.score as number) < 1 || (b.score as number) > 1_000_000) return "bad score";
  if (!Number.isInteger(b.shaft) || (b.shaft as number) < 1 || (b.shaft as number) > SHAFTS) return "bad shaft";
  return { id: b.id, name: cleanName(b.name) || "Anonymous", score: b.score as number, shaft: b.shaft as number };
}

export interface Row { name: string; score: number; shaft: number; created: number }

/** The subset of Cloudflare's D1 this Worker uses. */
interface D1Result<T> { results: T[]; meta: { changes: number } }
export interface D1Statement { bind(...v: unknown[]): D1Statement; first<T>(): Promise<T | null>; all<T>(): Promise<D1Result<T>>; run(): Promise<D1Result<unknown>> }
export interface D1Database { prepare(sql: string): D1Statement }

/** A ticket for a new run. Tickets nobody used within a day are cleared out first. */
export async function issueRun(db: D1Database, now = Date.now()): Promise<string> {
  const id = crypto.randomUUID();
  await db.prepare("DELETE FROM runs WHERE used = 0 AND created < ?").bind(now - RUN_LIFETIME_MS).run();
  await db.prepare("INSERT INTO runs (id, created, used) VALUES (?, ?, 0)").bind(id, now).run();
  return id;
}

/** Records a run's score, once per ticket, if its time could have earned it. A refused score leaves the ticket as it was. */
export async function submitScore(db: D1Database, sub: Submission, now = Date.now()):
  Promise<{ score: number; rank: number; name: string } | { error: string; status: number }> {
  const run = await db.prepare("SELECT created, used FROM runs WHERE id = ?").bind(sub.id).first<{ created: number; used: number }>();
  const age = run ? now - run.created : -1;
  if (!run || run.used || age > RUN_LIFETIME_MS) return { error: "unknown or used run", status: 409 };
  if (age < MIN_RUN_MS) return { error: "too soon", status: 422 };
  if (sub.score > maxScore(age, sub.shaft)) return { error: "not a score that run could reach", status: 422 };
  const claim = await db.prepare("UPDATE runs SET used = 1 WHERE id = ? AND used = 0").bind(sub.id).run();
  if (claim.meta.changes !== 1) return { error: "unknown or used run", status: 409 };
  await db.prepare("INSERT INTO scores (id, name, score, shaft, created) VALUES (?, ?, ?, ?, ?)").bind(sub.id, sub.name, sub.score, sub.shaft, now).run();
  // Ties list oldest first, so this score comes after every score at least as high.
  const ahead = await db.prepare("SELECT COUNT(*) AS n FROM scores WHERE score >= ? AND id != ?").bind(sub.score, sub.id).first<{ n: number }>();
  return { score: sub.score, rank: (ahead?.n ?? 0) + 1, name: sub.name };
}

/** The best `n` scores, best first, ties oldest first. */
export async function loadTop(db: D1Database, n: number): Promise<Row[]> {
  const { results } = await db.prepare("SELECT name, score, shaft, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")
    .bind(n).all<Row>();
  return results.map((r) => ({ name: r.name, score: r.score, shaft: r.shaft, created: r.created }));
}
