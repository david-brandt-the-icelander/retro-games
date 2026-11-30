// The shared high-score table (worker/scores.ts) and its API (worker/index.ts), over an in-memory stand-in for D1.
// Scores are trusted within limits: a ticket per run, used once within a day, and a score and level the run's time
// could have reached.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { type Env } from "../worker/index";
import { cleanName, issueRun, loadTop, maxLevel, maxScore, parseSubmission, submitRun, type D1Database } from "../worker/scores";

interface RunRow { created: number; used: number }
interface ScoreRow { id: string; name: string; score: number; level: number; created: number }

/** A stand-in for D1 that understands exactly the statements worker/scores.ts uses. */
function fakeDb(): D1Database & { runs: Map<string, RunRow>; scores: ScoreRow[] } {
  const runs = new Map<string, RunRow>();
  const scores: ScoreRow[] = [];
  const done = (changes: number) => ({ results: [], meta: { changes } });
  return {
    runs,
    scores,
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...v: unknown[]) { args = v; return st; },
        async first<T>() {
          if (sql.startsWith("SELECT created, used FROM runs")) return (runs.get(args[0] as string) ?? null) as T;
          if (sql.startsWith("SELECT COUNT(*)")) return { n: scores.filter((s) => s.score >= (args[0] as number) && s.id !== args[1]).length } as T;
          throw new Error(sql);
        },
        async all<T>() {
          if (!sql.startsWith("SELECT name, score, level, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")) throw new Error(sql);
          const sorted = [...scores].sort((a, b) => b.score - a.score || a.created - b.created);
          return { results: sorted.slice(0, args[0] as number) as T[], meta: { changes: 0 } };
        },
        async run() {
          if (sql.startsWith("DELETE FROM runs WHERE used = 0 AND created < ?")) {
            let n = 0;
            for (const [id, r] of runs) if (!r.used && r.created < (args[0] as number)) { runs.delete(id); n++; }
            return done(n);
          }
          if (sql.startsWith("INSERT INTO runs")) { runs.set(args[0] as string, { created: args[1] as number, used: 0 }); return done(1); }
          if (sql.startsWith("UPDATE runs SET used = 1")) {
            const r = runs.get(args[0] as string);
            if (!r || r.used) return done(0);
            r.used = 1;
            return done(1);
          }
          if (sql.startsWith("INSERT INTO scores")) {
            const [id, name, score, level, created] = args as [string, string, number, number, number];
            if (!runs.has(id) || scores.some((s) => s.id === id)) throw new Error("constraint");
            scores.push({ id, name, score, level, created });
            return done(1);
          }
          throw new Error(sql);
        },
      };
      return st;
    },
  };
}

const sub = (id: string, score: number, level = 1, name = "Rescuer") => ({ id, name, score, level });

test("scores: a ticket takes one score, after five seconds, if the time could have earned it", async () => {
  const db = fakeDb();
  let t = 1_000_000;
  const id = await issueRun(db, t);
  t += 2_000;
  assert.deepEqual(await submitRun(db, sub(id, 100), t), { error: "too soon", status: 422 });
  t += 58_000; // a minute in
  assert.deepEqual(await submitRun(db, sub(id, maxScore(60_000, 1) + 1), t), { error: "not a score that run could reach", status: 422 });
  assert.deepEqual(await submitRun(db, sub(id, 500, maxLevel(60_000) + 1), t), { error: "not a score that run could reach", status: 422 });
  assert.deepEqual(await submitRun(db, sub(id, 1_200, 2), t), { score: 1_200, rank: 1, name: "Rescuer" });
  assert.deepEqual(await submitRun(db, sub(id, 1_200, 2), t), { error: "unknown or used run", status: 409 });
  assert.deepEqual(await submitRun(db, sub("00000000-0000-0000-0000-000000000000", 10), t), { error: "unknown or used run", status: 409 });
  assert.deepEqual(db.scores.map((s) => [s.score, s.level]), [[1_200, 2]]);
});

test("scores: the bound follows the game's scoring", () => {
  // A minute on level 1: 50 a second and 2,000 for the level.
  assert.equal(maxScore(60_000, 1), 5_000);
  // Ten minutes, level 6: five rescues of at most 1,500 and some 400 ants are well inside it.
  assert.ok(5 * 1_500 + 400 * 50 <= maxScore(600_000, 6));
  // Each rescue is followed by 4 s of "RESCUED".
  assert.equal(maxLevel(3_999), 1);
  assert.equal(maxLevel(40_000), 11);
});

test("scores: a ticket expires after a day, and stale unused tickets are cleared", async () => {
  const db = fakeDb();
  let t = 1_000_000;
  const id = await issueRun(db, t);
  t += 24 * 60 * 60 * 1000 + 1;
  assert.equal(((await submitRun(db, sub(id, 10), t)) as { status: number }).status, 409);
  await issueRun(db, t);
  assert.equal(db.runs.has(id), false);
  assert.equal(db.runs.size, 1);
});

test("scores: best first, ties oldest first, and the rank says where a score landed", async () => {
  const db = fakeDb();
  let t = 1_000_000;
  const play = async (score: number, name: string) => { const id = await issueRun(db, t); t += 600_000; return submitRun(db, sub(id, score, 3, name), t); };
  assert.equal(((await play(300, "a")) as { rank: number }).rank, 1);
  assert.equal(((await play(900, "b")) as { rank: number }).rank, 1);
  assert.equal(((await play(300, "c")) as { rank: number }).rank, 3);
  assert.equal(((await play(500, "d")) as { rank: number }).rank, 2);
  assert.deepEqual((await loadTop(db, 10)).map((r) => r.name), ["b", "d", "a", "c"]);
  assert.deepEqual((await loadTop(db, 2)).map((r) => r.score), [900, 500]);
  assert.deepEqual(Object.keys((await loadTop(db, 1))[0]).sort(), ["created", "level", "name", "score"]);
});

test("scores: names are cleaned; a submission is checked before the table sees it", () => {
  assert.equal(cleanName("  Davíð  Þór!! <b> "), "Davíð Þór b");
  assert.equal(cleanName("Swarmbuster Supreme"), "Swarmbuster");
  assert.equal(cleanName("<>!!"), "");
  const id = "12345678-1234-1234-1234-123456789abc";
  assert.equal(parseSubmission({ id, score: 0, level: 1 }), "bad score");
  assert.equal(parseSubmission({ id, score: 10, level: 0 }), "bad level");
  assert.equal(parseSubmission({ id, score: 10, level: 1.5 }), "bad level");
  assert.equal(parseSubmission({ id: "x", score: 10, level: 1 }), "bad id");
  assert.deepEqual(parseSubmission({ id, score: 10, level: 2, name: "<>" }), { id, name: "Anonymous", score: 10, level: 2 });
});

// The Worker, with a signed-in player stood in for by a fake login service.
const ALICE = "session-alice-xxxxxxxxxxxxxxxxxxxxxxxxxxxx";
const JWKS = JSON.stringify({ keys: [{ kty: "OKP", crv: "Ed25519", kid: "test", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" }] });
const db = fakeDb();
const env = {
  DB: db,
  ASSETS: { fetch: async () => new Response("asset") },
  ACCOUNTS: { session: async (v: string, app: string) => (v === ALICE && app === "site" ? { id: "a-1", email: "alice@example.com", roles: ["games:play"] } : null) },
  ACCOUNTS_JWKS: JWKS,
} as unknown as Env;
const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request("https://icelander.net/games/retro/swarmhold" + path, init), env);
const signedIn = { Cookie: `site_session=${ALICE}` };

test("api: tickets and scores need a sign-in; the table and its page are public", async () => {
  assert.equal((await call("/api/run", { method: "POST" })).status, 401);
  assert.equal((await call("/api/score", { method: "POST", body: "{}" })).status, 401);
  assert.equal(db.runs.size, 0);
  const run = await call("/api/run", { method: "POST", headers: signedIn });
  assert.equal(run.status, 200);
  const { id } = await run.json() as { id: string };
  assert.match(id, /^[0-9a-f-]{36}$/);
  // Too soon for any score: the ticket is checked against the table.
  const early = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: "Alice", score: 50, level: 1 }) });
  assert.equal(early.status, 422);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: "not json" })).status, 400);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, score: 50 }) })).status, 400);
  // The run started a minute ago, as far as the table knows.
  db.runs.get(id)!.created -= 60_000;
  const ok = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: "Alice!", score: 1_250, level: 2 }) });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { score: 1_250, rank: 1, name: "Alice" });
  const scores = await call("/api/scores");
  assert.equal(scores.status, 200);
  const { scores: rows } = await scores.json() as { scores: { name: string; score: number; level: number; created: number }[] };
  assert.deepEqual(rows.map((r) => [r.name, r.score, r.level]), [["Alice", 1_250, 2]]);
  assert.equal(typeof rows[0].created, "number");
  assert.equal((await call("/api/nothing")).status, 404);
});

test("page: the public table, in icelander.net's look, with names escaped", async () => {
  const empty = fakeDb();
  const page = (d: D1Database) => worker.fetch(new Request("https://icelander.net/games/retro/swarmhold/scores/"), { ...env, DB: d } as Env);
  const none = await page(empty);
  assert.equal(none.status, 200);
  assert.match(none.headers.get("Content-Type") ?? "", /text\/html/);
  assert.match(await none.text(), /No score recorded yet/);
  empty.scores.push({ id: "x", name: "<Ant & Co>", score: 12_345, level: 4, created: 1 });
  const html = await (await page(empty)).text();
  assert.match(html, /<td>1<\/td><td>&lt;Ant &amp; Co&gt;<\/td><td class="num">12,345<\/td><td class="num">4<\/td>/);
  assert.match(html, /Swarmhold high scores/);
  const bare = await call("/scores");
  assert.equal(bare.status, 301);
  assert.equal(bare.headers.get("Location"), "https://icelander.net/games/retro/swarmhold/scores/");
});
