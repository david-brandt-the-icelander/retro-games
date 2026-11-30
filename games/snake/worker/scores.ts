// Neon Snake's shared high-score table, in the D1 database snake-scores (worker/schema.sql). The game is
// a Godot client whose run cannot be replayed on the server, so a score is trusted from the browser,
// within limits the server can check, as MEG's is (games/meg/worker/scores.ts): each run has a ticket the
// server issues when it starts, a ticket is used once and expires after a day, the run must have lasted
// a few seconds, and the score must be one the run's time and the length the snake reached could have
// earned. The owner chose this (.zazzcat-com/parts/games/snake/decisions.json, trusted-scores); a cheater can still
// fake a plausible score.

export const PATH = "/games/retro/snake";
export const BASE = `${PATH}/api`;
export const SCORES_PAGE = `${PATH}/scores`;
/** The table the game shows. */
export const TABLE_SIZE = 10;
/** The public page. */
export const PAGE_SIZE = 25;
export const NAME_MAX = 12;
/** A run shorter than this can't have scored much; it doesn't count. */
export const MIN_RUN_MS = 5_000;
export const RUN_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_BODY = 2_000;

// The plausibility bound, from godot/scripts/main.gd (_eat, _spawn_bonus, _step):
//
//   - An orb scores 10 × the combo multiplier (at most ×5), so at most 50, and makes the snake 1 longer.
//   - A gold star appears only after every fifth orb (BONUS_EVERY) and scores 50 × the multiplier, so at
//     most 250, and makes the snake 3 longer.
//   - The snake starts 4 long. The length the game sends is the length the snake reaches: its cells
//     plus the growth still owed (snake.size() + pending_grow), which is exactly 4 + orbs + 3 × stars.
//
// With n orbs and s ≤ n / 5 stars, score ≤ 50n + 250s and growth = n + 3s. A star is worth more per
// cell of growth (250 / 3) than an orb (50), so the ratio is highest with every star taken: 5 orbs and
// a star give at most 500 points for 8 cells, 62.5 a cell. So score ≤ 62.5 × (length − 4), exactly.
//
// Time: the snake eats at most one thing per tick, and the fastest tick is MIN_STEP = 0.055 s, so at
// most 18.2 things a second; six of them (5 orbs and a star) give at most 500 points, so at most
// 500 / 6 / 0.055 ≈ 1,515 points a second. 1,600 a second is that, rounded up. Real play is a small
// fraction of it (an orb is about a dozen cells away on average), so the time bound only stops
// impossible scores; the length bound does most of the work.
//
// The biggest board is 28 × 15 = 420 cells, so the length can't pass that (a few more for growth still
// owed when the board fills): a perfect game scores about 26,000.
export const POINTS_PER_CELL = 62.5;
export const POINTS_PER_SECOND = 1_600;
export const START_LENGTH = 4;
export const MAX_LENGTH = 430;
export const MAX_SCORE = Math.floor(POINTS_PER_CELL * (MAX_LENGTH - START_LENGTH));

/** The most a run that lasted `ms` and reached `length` could score. */
export const maxScore = (ms: number, length: number) =>
  Math.min(Math.floor((ms / 1000) * POINTS_PER_SECOND), Math.floor(POINTS_PER_CELL * (length - START_LENGTH)));

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** A name as the table shows it: letters and digits of any alphabet, spaces and . ' _ -, at most 12 characters. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const kept = raw.slice(0, 200).normalize("NFC").replace(/[^\p{L}\p{N} .'_-]/gu, "").replace(/\s+/g, " ").trim();
  const name = [...kept].slice(0, NAME_MAX).join("").trim();
  return /[\p{L}\p{N}]/u.test(name) ? name : "";
}

export interface Submission { id: string; name: string; score: number; length: number }

/** The submission, or why it is refused. */
export function parseSubmission(body: unknown): Submission | string {
  if (!body || typeof body !== "object") return "bad request";
  const b = body as Record<string, unknown>;
  if (typeof b.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id)) return "bad id";
  if (!Number.isInteger(b.score) || (b.score as number) < 1 || (b.score as number) > MAX_SCORE) return "bad score";
  if (!Number.isInteger(b.length) || (b.length as number) < START_LENGTH || (b.length as number) > MAX_LENGTH) return "bad length";
  return { id: b.id, name: cleanName(b.name) || "Anonymous", score: b.score as number, length: b.length as number };
}

export interface Row { name: string; score: number; length: number; created: number }

/** The subset of Cloudflare's D1 types the table uses. */
export interface D1Result<T> { results: T[]; meta: { changes: number } }
export interface D1Statement { bind(...v: unknown[]): D1Statement; first<T>(): Promise<T | null>; all<T>(): Promise<D1Result<T>>; run(): Promise<D1Result<unknown>> }
export interface D1Database { prepare(sql: string): D1Statement }

export type Outcome = { score: number; rank: number; name: string } | { error: string; status: number };

/** The table's logic over D1; the clock is a parameter so the tests can move it. */
export class ScoreBook {
  constructor(private db: D1Database, private now: () => number = Date.now) {}

  /** A ticket for a new run. Unused tickets older than a day are cleared as new ones are issued. */
  async issue(): Promise<string> {
    const id = crypto.randomUUID();
    const now = this.now();
    await this.db.prepare("DELETE FROM runs WHERE used = 0 AND created < ?").bind(now - RUN_LIFETIME_MS).run();
    await this.db.prepare("INSERT INTO runs (id, created, used) VALUES (?, ?, 0)").bind(id, now).run();
    return id;
  }

  /** Records a run's score once, if its ticket is live and the score is one the run could have reached. */
  async submit(sub: Submission): Promise<Outcome> {
    const run = await this.db.prepare("SELECT created, used FROM runs WHERE id = ?").bind(sub.id).first<{ created: number; used: number }>();
    const age = run ? this.now() - run.created : -1;
    if (!run || run.used || age > RUN_LIFETIME_MS) return { error: "unknown or used run", status: 409 };
    if (age < MIN_RUN_MS) return { error: "too soon", status: 422 };
    if (sub.score > maxScore(age, sub.length)) return { error: "not a score that run could reach", status: 422 };
    const claim = await this.db.prepare("UPDATE runs SET used = 1 WHERE id = ? AND used = 0").bind(sub.id).run();
    if (claim.meta.changes !== 1) return { error: "unknown or used run", status: 409 };
    await this.db.prepare("INSERT INTO scores (id, name, score, length, created) VALUES (?, ?, ?, ?, ?)")
      .bind(sub.id, sub.name, sub.score, sub.length, this.now()).run();
    // Ties list oldest first, so the new row comes after every row scoring as much: its rank counts them all, and itself.
    const ahead = await this.db.prepare("SELECT COUNT(*) AS n FROM scores WHERE score >= ?").bind(sub.score).first<{ n: number }>();
    return { score: sub.score, rank: ahead?.n ?? 1, name: sub.name };
  }

  async top(n: number): Promise<Row[]> {
    const { results } = await this.db.prepare("SELECT name, score, length, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")
      .bind(n).all<Row>();
    return results.map((r) => ({ name: r.name, score: r.score, length: r.length, created: r.created }));
  }
}
