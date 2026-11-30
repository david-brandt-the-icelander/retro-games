// Rampart's shared high-score table, kept in the D1 database rampart-scores (worker/schema.sql).
// The game cannot be replayed on the server (its Godot simulation runs on frame times and its own
// random numbers), so a score is trusted from the browser, within limits the server can check: each
// run has a ticket issued by the server when it starts, a ticket is used once and expires after a day,
// the run must have lasted a few seconds, and the score must be one the run's time and the level it
// reached could have earned. The owner chose this (.zazzcat-com/parts/games/rampart/decisions.json, trusted-scores);
// a cheater can still fake a plausible score.

export const PATH = "/games/retro/rampart";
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
export const MAX_LEVEL = 99;

// How much a run can score (godot/scripts: target.gd and the targets that extend it, level.gd, boss.gd).
//
// Targets: a fuel tank is worth 300, a turret 150, a radar dish 1,000, a silo's missile 250, an
// interceptor 200; each hit on the Warden's core 25, and destroying the Warden 5,000 × the level.
// The ship flies forward on its own at 12 units a second on level 1, rising to 22 from level 12 on,
// and the fortress comes in 40-unit chunks, so at most one chunk passes every 1.8 seconds. The
// richest chunk, a fortress chunk on level 12 and beyond, holds at most 8 ground targets (5 + up to 3);
// a fair draw of them is worth about 1,900 if every one is shot, so the best possible sustained rate
// is about 1,100 points a second (and about 300 on level 1). The Warden's core takes hits at most every
// 0.11 seconds (the ship's rate of fire), 225 a second while it is open.
//
// The bound allows 2,500 a second of play (more than twice the best sustained rate), plus 10,000 for a
// lucky stretch at the start (two radar dishes in one chunk, say), plus every Warden bonus up to and
// including the level reached: the last Warden can fall just before the run ends, before the level
// counter moves on.
/** Points a second of play can earn, generously. */
export const POINTS_PER_SECOND = 2_500;
/** A lucky stretch on top of that. */
export const LUCKY_STRETCH = 10_000;
/** A level takes at least 45 seconds to fly through (15 to 29 chunks of 40 units at 12 to 22 units a second, then the Warden); this is generous. */
export const MIN_LEVEL_MS = 30_000;

/** The Warden bonuses a run that reached level `level` could have earned: 5,000 × l for every level l up to it. */
export const wardenBonusUpTo = (level: number) => 2_500 * level * (level + 1);

/** The most a run that lasted `ms` and reached level `level` could score. */
export const maxScore = (ms: number, level: number) => Math.floor((ms / 1000) * POINTS_PER_SECOND) + LUCKY_STRETCH + wardenBonusUpTo(level);

/** The highest level a run that lasted `ms` could have reached. */
export const maxLevel = (ms: number) => 1 + Math.floor(ms / MIN_LEVEL_MS);

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** A name as the table shows it: letters and digits of any alphabet, spaces and . ' _ -, at most 12 characters. */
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
export interface D1Result<T> { results: T[]; meta: { changes: number } }
export interface D1Statement { bind(...v: unknown[]): D1Statement; first<T>(): Promise<T | null>; all<T>(): Promise<D1Result<T>>; run(): Promise<D1Result<unknown>> }
export interface D1Database { prepare(sql: string): D1Statement }

/** A ticket for a new run. Tickets nobody used within a day are cleared out as new ones are issued. */
export async function issueRun(db: D1Database, now = Date.now()): Promise<string> {
  const id = crypto.randomUUID();
  await db.prepare("DELETE FROM runs WHERE used = 0 AND created < ?").bind(now - RUN_LIFETIME_MS).run();
  await db.prepare("INSERT INTO runs (id, created, used) VALUES (?, ?, 0)").bind(id, now).run();
  return id;
}

export type Outcome = { score: number; rank: number; name: string } | { error: string; status: number };

/** Records a run's score, if its ticket is unused, the run lasted long enough and the score is one it could reach. */
export async function submitScore(db: D1Database, sub: Submission, now = Date.now()): Promise<Outcome> {
  const run = await db.prepare("SELECT created, used FROM runs WHERE id = ?").bind(sub.id).first<{ created: number; used: number }>();
  const age = run ? now - run.created : -1;
  if (!run || run.used || age > RUN_LIFETIME_MS) return { error: "unknown or used run", status: 409 };
  if (age < MIN_RUN_MS) return { error: "too soon", status: 422 };
  if (sub.level > maxLevel(age) || sub.score > maxScore(age, sub.level)) return { error: "not a score that run could reach", status: 422 };
  const claim = await db.prepare("UPDATE runs SET used = 1 WHERE id = ? AND used = 0").bind(sub.id).run();
  if (claim.meta.changes !== 1) return { error: "unknown or used run", status: 409 };
  await db.prepare("INSERT INTO scores (id, name, score, level, created) VALUES (?, ?, ?, ?, ?)").bind(sub.id, sub.name, sub.score, sub.level, now).run();
  // Ties list oldest first, so the new row comes after every row scoring as much.
  const ahead = await db.prepare("SELECT COUNT(*) AS n FROM scores WHERE score >= ?").bind(sub.score).first<{ n: number }>();
  return { score: sub.score, rank: Number(ahead?.n ?? 1), name: sub.name };
}

/** The best `n` scores, best first, ties oldest first. */
export async function loadTop(db: D1Database, n: number): Promise<Row[]> {
  const { results } = await db.prepare("SELECT name, score, level, created FROM scores ORDER BY score DESC, created ASC LIMIT ?").bind(n).all<Row>();
  return results.map((r) => ({ name: r.name, score: r.score, level: r.level, created: r.created }));
}
