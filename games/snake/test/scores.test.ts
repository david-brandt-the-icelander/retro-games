// The shared high-score table (worker/scores.ts) and its API and page (worker/index.ts). Scores are trusted
// within limits: a ticket per run, used once, within a day, after a few seconds, and a score the run's time
// and the snake's length could have earned. D1 is stood in for by an in-memory fake that understands
// exactly the statements worker/scores.ts uses.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index";
import { ScoreBook, cleanName, maxScore, parseSubmission, MAX_SCORE, type D1Database } from "../worker/scores";
import { scoresPage } from "../worker/scores-page";

type Run = { created: number; used: number };
type Score = { id: string; name: string; score: number; length: number; created: number };

function fakeDB(): D1Database & { runs: Map<string, Run>; scores: Score[] } {
  const runs = new Map<string, Run>();
  const scores: Score[] = [];
  const done = (changes: number) => ({ results: [], meta: { changes } });
  return {
    runs,
    scores,
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...v: unknown[]) { args = v; return st; },
        async first<T>() {
          if (sql.startsWith("SELECT created, used FROM runs")) { const r = runs.get(args[0] as string); return (r ? { ...r } : null) as T; }
          if (sql.startsWith("SELECT COUNT(*) AS n FROM scores WHERE score >= ?")) return { n: scores.filter((s) => s.score >= (args[0] as number)).length } as T;
          throw new Error(sql);
        },
        async all<T>() {
          if (!sql.startsWith("SELECT name, score, length, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")) throw new Error(sql);
          const sorted = [...scores].sort((a, b) => b.score - a.score || a.created - b.created);
          return { results: sorted.slice(0, args[0] as number).map(({ name, score, length, created }) => ({ name, score, length, created })) as T[], meta: { changes: 0 } };
        },
        async run() {
          if (sql.startsWith("DELETE FROM runs WHERE used = 0 AND created < ?")) {
            let n = 0;
            for (const [id, r] of runs) if (!r.used && r.created < (args[0] as number)) { runs.delete(id); n++; }
            return done(n);
          }
          if (sql.startsWith("INSERT INTO runs")) { runs.set(args[0] as string, { created: args[1] as number, used: 0 }); return done(1); }
          if (sql.startsWith("UPDATE runs SET used = 1 WHERE id = ? AND used = 0")) {
            const r = runs.get(args[0] as string);
            if (!r || r.used) return done(0);
            r.used = 1;
            return done(1);
          }
          if (sql.startsWith("INSERT INTO scores")) {
            const [id, name, score, length, created] = args as [string, string, number, number, number];
            if (scores.some((s) => s.id === id)) throw new Error("UNIQUE constraint failed");
            scores.push({ id, name, score, length, created });
            return done(1);
          }
          throw new Error(sql);
        },
      };
      return st;
    },
  };
}

const clock = () => { const c = { t: 1_000_000, now: () => c.t }; return c; };
const sub = (id: string, score: number, length = 40, name = "Viper") => ({ id, name, score, length });

test("scores: a ticket takes one score, after five seconds, if the run could have earned it", async () => {
  const c = clock(), db = fakeDB(), book = new ScoreBook(db, c.now);
  const id = await book.issue();
  c.t += 2_000;
  assert.deepEqual(await book.submit(sub(id, 100)), { error: "too soon", status: 422 });
  c.t += 58_000; // a minute in
  assert.deepEqual(await book.submit(sub(id, maxScore(60_000, 40) + 1)), { error: "not a score that run could reach", status: 422 });
  assert.deepEqual(await book.submit(sub(id, 1_500)), { score: 1_500, rank: 1, name: "Viper" });
  assert.deepEqual(await book.submit(sub(id, 1_500)), { error: "unknown or used run", status: 409 });
  assert.deepEqual(await book.submit(sub("00000000-0000-0000-0000-000000000000", 10)), { error: "unknown or used run", status: 409 });
  assert.equal(db.scores.length, 1);
});

test("scores: the bound is the length the snake reached, and the time the run took", () => {
  // 5 orbs at ×5 and a star at ×5: 500 points, 8 cells longer. Nothing scores more per cell.
  assert.equal(maxScore(600_000, 12), 500);
  assert.equal(maxScore(600_000, 4), 0);
  // Ten seconds can't earn more than 16,000, however long the snake claims to be.
  assert.equal(maxScore(10_000, 430), 16_000);
  assert.equal(MAX_SCORE, 26_625);
});

test("scores: an implausible score for the snake's length is refused and keeps the ticket", async () => {
  const c = clock(), book = new ScoreBook(fakeDB(), c.now);
  const id = await book.issue();
  c.t += 120_000;
  assert.equal(((await book.submit(sub(id, 501, 12))) as { status: number }).status, 422);
  assert.deepEqual(await book.submit(sub(id, 500, 12)), { score: 500, rank: 1, name: "Viper" });
});

test("scores: a ticket expires after a day, and unused old tickets are cleared", async () => {
  const c = clock(), db = fakeDB(), book = new ScoreBook(db, c.now);
  const id = await book.issue();
  c.t += 24 * 60 * 60 * 1000 + 1;
  assert.equal(((await book.submit(sub(id, 10))) as { status: number }).status, 409);
  await book.issue();
  assert.equal(db.runs.has(id), false);
});

test("scores: best first, ties oldest first, and the rank says so", async () => {
  const c = clock(), book = new ScoreBook(fakeDB(), c.now);
  const play = async (score: number, name: string) => { const id = await book.issue(); c.t += 600_000; return book.submit(sub(id, score, 400, name)); };
  assert.equal(((await play(300, "a")) as { rank: number }).rank, 1);
  assert.equal(((await play(900, "b")) as { rank: number }).rank, 1);
  assert.equal(((await play(300, "c")) as { rank: number }).rank, 3);
  assert.equal(((await play(50, "d")) as { rank: number }).rank, 4);
  assert.deepEqual((await book.top(10)).map((r) => r.name), ["b", "a", "c", "d"]);
  assert.deepEqual((await book.top(2)).map((r) => [r.name, r.score, r.length]), [["b", 900, 400], ["a", 300, 400]]);
});

test("scores: names are cleaned; a submission is checked before the table sees it", () => {
  assert.equal(cleanName("  Davíð  Þór!! <b> "), "Davíð Þór b");
  assert.equal(cleanName("Sssslithering Sam"), "Sssslitherin");
  assert.equal(cleanName("<>!!"), "");
  const id = "12345678-1234-1234-1234-123456789abc";
  assert.equal(parseSubmission({ id, score: 0, length: 10 }), "bad score");
  assert.equal(parseSubmission({ id, score: MAX_SCORE + 1, length: 10 }), "bad score");
  assert.equal(parseSubmission({ id, score: 10, length: 3 }), "bad length");
  assert.equal(parseSubmission({ id, score: 10, length: 431 }), "bad length");
  assert.equal(parseSubmission({ id: "x", score: 10, length: 5 }), "bad id");
  assert.deepEqual(parseSubmission({ id, score: 10, length: 5, name: "<>" }), { id, name: "Anonymous", score: 10, length: 5 });
});

// The Worker.
const ALICE = "session-alice-xxxxxxxxxxxxxxxxxxxxxxxxxxxx";
const JWKS = JSON.stringify({ keys: [{ kty: "OKP", crv: "Ed25519", kid: "test", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" }] });
const makeEnv = (db = fakeDB()) => ({
  ASSETS: { fetch: async () => new Response("asset") },
  DB: db,
  ACCOUNTS: { session: async (v: string, app: string) => (v === ALICE && app === "site" ? { id: "a-1", email: "alice@example.com", roles: ["games:play"] } : null) },
  ACCOUNTS_JWKS: JWKS,
});
const signedIn = { Cookie: `site_session=${ALICE}` };

test("api: tickets and scores need a sign-in; the table and its page are public", async () => {
  const db = fakeDB(), env = makeEnv(db) as never;
  const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request("https://icelander.net/games/retro/snake" + path, init), env);
  assert.equal((await call("/api/run", { method: "POST" })).status, 401);
  assert.equal((await call("/api/score", { method: "POST", body: "{}" })).status, 401);
  assert.equal(db.runs.size, 0);
  const run = await call("/api/run", { method: "POST", headers: signedIn });
  assert.equal(run.status, 200);
  const { id } = await run.json() as { id: string };
  assert.match(id, /^[0-9a-f-]{36}$/);
  // Too soon for any score: the ticket is checked by the table.
  const early = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: "Alice", score: 50, length: 6 }) });
  assert.equal(early.status, 422);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: "not json" })).status, 400);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, score: 50 }) })).status, 400);
  // A minute later the same ticket takes the score.
  db.runs.get(id)!.created -= 60_000;
  const ok = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: "Alice <3", score: 250, length: 20 }) });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { score: 250, rank: 1, name: "Alice 3" });
  const scores = await call("/api/scores");
  assert.equal(scores.status, 200);
  const table = (await scores.json()) as { scores: { name: string; score: number; length: number; created: number }[] };
  assert.deepEqual(table.scores.map((s) => [s.name, s.score, s.length]), [["Alice 3", 250, 20]]);
  assert.equal(typeof table.scores[0].created, "number");
  const page = await call("/scores/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("Content-Security-Policy")!, /default-src 'none'/);
  assert.match(await page.text(), /<td>Alice 3<\/td><td class="num">250<\/td><td class="num">20<\/td>/);
  const bare = await call("/scores");
  assert.equal(bare.status, 301);
  assert.equal(bare.headers.get("Location"), "https://icelander.net/games/retro/snake/scores/");
  assert.equal((await call("/api/nope")).status, 404);
});

test("api: the table shows the top ten, the page the top 25", async () => {
  const db = fakeDB(), env = makeEnv(db) as never;
  for (let i = 0; i < 30; i++) db.scores.push({ id: `id-${i}`, name: `p${i}`, score: 100 + i, length: 10, created: i });
  const api = (await (await worker.fetch(new Request("https://icelander.net/games/retro/snake/api/scores"), env)).json()) as { scores: { name: string }[] };
  assert.equal(api.scores.length, 10);
  assert.equal(api.scores[0].name, "p29");
  const html = await (await worker.fetch(new Request("https://icelander.net/games/retro/snake/scores/"), env)).text();
  assert.equal(html.match(/<tr><td>/g)!.length, 25);
});

test("page: names are escaped, and an empty table says so", async () => {
  const html = await scoresPage([{ name: "<b>x</b>", score: 1234, length: 30, created: 0 }]).text();
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(html, /1,234/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(html, /href="\/games\/retro\/snake\/"/);
  assert.match(await scoresPage([]).text(), /No score recorded yet/);
});
