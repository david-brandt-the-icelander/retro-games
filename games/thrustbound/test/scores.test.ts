// The shared high-score table (worker/scores.ts) and its API and page (worker/index.ts), with D1 stood in
// for by an in-memory fake that understands exactly the statements the Worker uses. Scores are trusted
// within limits: a ticket per run, used once, within a day, after a few seconds, and a score (and level)
// the run's time could have earned.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index";
import { scoresPage } from "../worker/scores-page";
import {
  MIN_RUN_MS, RUN_LIFETIME_MS, cleanName, issueRun, loadTop, maxLevel, maxScore, parseSubmission, submitRun, type D1Database,
} from "../worker/scores";

interface RunRow { id: string; created: number; used: number }
interface ScoreRow { id: string; name: string; score: number; level: number; created: number }

function fakeDb(): D1Database & { runs: Map<string, RunRow>; scores: ScoreRow[] } {
  const runs = new Map<string, RunRow>();
  const scores: ScoreRow[] = [];
  const ok = (changes: number) => ({ results: [], meta: { changes } });
  return {
    runs,
    scores,
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...v: unknown[]) { args = v; return st; },
        async first<T>() {
          if (sql.startsWith("SELECT created, used FROM runs")) {
            const r = runs.get(args[0] as string);
            return (r ? { created: r.created, used: r.used } : null) as T;
          }
          if (sql.startsWith("SELECT COUNT")) return { n: scores.filter((s) => s.score >= (args[0] as number) && s.id !== args[1]).length } as T;
          throw new Error(sql);
        },
        async all<T>() {
          if (!sql.startsWith("SELECT name, score, level, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")) throw new Error(sql);
          const sorted = [...scores].sort((a, b) => b.score - a.score || a.created - b.created);
          return { results: sorted.slice(0, args[0] as number).map(({ name, score, level, created }) => ({ name, score, level, created })) as T[], meta: { changes: 0 } };
        },
        async run() {
          if (sql.startsWith("DELETE FROM runs WHERE used = 0 AND created < ?")) {
            let n = 0;
            for (const [id, r] of runs) if (!r.used && r.created < (args[0] as number)) { runs.delete(id); n++; }
            return ok(n);
          }
          if (sql.startsWith("INSERT INTO runs")) { runs.set(args[0] as string, { id: args[0] as string, created: args[1] as number, used: 0 }); return ok(1); }
          if (sql.startsWith("UPDATE runs SET used = 1")) {
            const r = runs.get(args[0] as string);
            if (!r || r.used) return ok(0);
            r.used = 1;
            return ok(1);
          }
          if (sql.startsWith("INSERT INTO scores")) {
            const [id, name, score, level, created] = args as [string, string, number, number, number];
            if (scores.some((s) => s.id === id)) throw new Error("UNIQUE constraint failed");
            scores.push({ id, name, score, level, created });
            return ok(1);
          }
          throw new Error(sql);
        },
      };
      return st;
    },
  };
}

const T0 = 1_800_000_000_000;
const sub = (id: string, score: number, level = 1, name = "Pilot") => ({ id, name, score, level });

test("scores: a ticket takes one score, after five seconds, if the time could have earned it", async () => {
  const db = fakeDb();
  const id = await issueRun(db, T0);
  assert.deepEqual(await submitRun(db, sub(id, 100), T0 + 2_000), { error: "too soon", status: 422 });
  const t = T0 + 60_000; // a minute in
  assert.deepEqual(await submitRun(db, sub(id, maxScore(60_000, 1) + 1), t), { error: "not a score that run could reach", status: 422 });
  assert.deepEqual(await submitRun(db, sub(id, 500, maxLevel(60_000) + 1), t), { error: "not a score that run could reach", status: 422 });
  assert.deepEqual(await submitRun(db, sub(id, 2_400, 2), t), { score: 2_400, rank: 1, name: "Pilot" });
  assert.deepEqual(await submitRun(db, sub(id, 2_400, 2), t + 1), { error: "unknown or used run", status: 409 });
  assert.deepEqual(await submitRun(db, sub("00000000-0000-0000-0000-000000000000", 10), t), { error: "unknown or used run", status: 409 });
  assert.equal(db.scores.length, 1);
});

test("scores: a ticket expires after a day, and old unused tickets are cleared", async () => {
  const db = fakeDb();
  const id = await issueRun(db, T0);
  assert.equal(((await submitRun(db, sub(id, 10), T0 + RUN_LIFETIME_MS + 1)) as { status: number }).status, 409);
  await issueRun(db, T0 + RUN_LIFETIME_MS + 1);
  assert.equal(db.runs.has(id), false);
  assert.equal(db.runs.size, 1);
});

test("scores: the bound follows the game's scoring", () => {
  assert.equal(MIN_RUN_MS, 5_000);
  // A minute on level 1: aliens 60 × 150 × 2.1 = 18,900, seven crystals 7,000, one level 800 + 500.
  assert.equal(maxScore(60_000, 1), 18_900 + 7_000 + 1_300);
  assert.equal(maxLevel(7_999), 1);
  assert.equal(maxLevel(16_000), 3);
  // A strong ten-minute run to level 12 (about 100,000) is well inside the bound.
  assert.ok(maxScore(600_000, 12) > 200_000);
});

test("scores: best first, ties oldest first; the rank counts ties ahead", async () => {
  const db = fakeDb();
  let t = T0;
  const play = async (score: number, name: string) => { const id = await issueRun(db, t); t += 600_000; return submitRun(db, sub(id, score, 5, name), t); };
  assert.equal(((await play(3_000, "a")) as { rank: number }).rank, 1);
  assert.equal(((await play(9_000, "b")) as { rank: number }).rank, 1);
  assert.equal(((await play(3_000, "c")) as { rank: number }).rank, 3);
  assert.deepEqual((await loadTop(db, 10)).map((r) => r.name), ["b", "a", "c"]);
  assert.deepEqual(await loadTop(db, 1), [{ name: "b", score: 9_000, level: 5, created: T0 + 1_200_000 }]);
});

test("scores: names are cleaned; a submission is checked before the table sees it", () => {
  assert.equal(cleanName("  Davíð  Þór!! <b> "), "Davíð Þór b");
  assert.equal(cleanName("Rocketeer the Great"), "Rocketeer th");
  assert.equal(cleanName("<>!!"), "");
  assert.equal(cleanName(42), "");
  const id = "12345678-1234-1234-1234-123456789abc";
  assert.equal(parseSubmission(null), "bad request");
  assert.equal(parseSubmission({ id, score: 0, level: 1 }), "bad score");
  assert.equal(parseSubmission({ id, score: 1.5, level: 1 }), "bad score");
  assert.equal(parseSubmission({ id, score: 10, level: 0 }), "bad level");
  assert.equal(parseSubmission({ id: "x", score: 10, level: 1 }), "bad id");
  assert.deepEqual(parseSubmission({ id, score: 10, level: 2, name: "<>" }), { id, name: "Anonymous", score: 10, level: 2 });
});

test("the page lists the scores with their level and escapes names", async () => {
  const html = await scoresPage([{ name: "ace", score: 12_000, level: 5, created: T0 }, { name: "<b>x</b>", score: 70, level: 1, created: T0 }]).text();
  assert.match(html, /<td>1<\/td><td>ace<\/td><td class="num">12,000<\/td><td class="num">5<\/td>/);
  assert.match(html, /<th class="num">Level<\/th>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(html, /href="\/games\/retro\/thrustbound\/">Play Thrustbound/);
  assert.match(await scoresPage([]).text(), /No score recorded yet/);
});

// The Worker, with D1 stood in for by the fake.
const ALICE = "session-alice-xxxxxxxxxxxxxxxxxxxxxxxxxxxx";
const JWKS = JSON.stringify({ keys: [{ kty: "OKP", crv: "Ed25519", kid: "test", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" }] });
const makeEnv = () => {
  const DB = fakeDb();
  const env = {
    DB,
    ASSETS: { fetch: async () => new Response("asset") },
    ACCOUNTS: { session: async (v: string, app: string) => (v === ALICE && app === "site" ? { id: "a-1", email: "alice@example.com", roles: ["games:play"] } : null) },
    ACCOUNTS_JWKS: JWKS,
  };
  return { DB, env: env as never };
};
const signedIn = { Cookie: `site_session=${ALICE}` };

test("api: tickets and scores need a sign-in; the table and its page are public", async () => {
  const { DB, env } = makeEnv();
  const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request("https://icelander.net/games/retro/thrustbound" + path, init), env);
  assert.equal((await call("/api/run", { method: "POST" })).status, 401);
  assert.equal((await call("/api/score", { method: "POST", body: "{}" })).status, 401);
  assert.equal(DB.runs.size, 0);
  const run = await call("/api/run", { method: "POST", headers: signedIn });
  assert.equal(run.status, 200);
  const { id } = await run.json() as { id: string };
  assert.match(id, /^[0-9a-f-]{36}$/);
  // Too soon for any score: the ticket was issued just now.
  const early = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: "Alice", score: 50, level: 1 }) });
  assert.equal(early.status, 422);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: "not json" })).status, 400);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, score: 50 }) })).status, 400);
  // A minute later (the ticket made older), the score goes in.
  DB.runs.get(id)!.created -= 60_000;
  const ok = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: " Alice! ", score: 2_000, level: 2 }) });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { score: 2_000, rank: 1, name: "Alice" });
  const scores = await call("/api/scores");
  assert.equal(scores.status, 200);
  const body = await scores.json() as { scores: { name: string; score: number; level: number; created: number }[] };
  assert.deepEqual(body.scores.map(({ name, score, level }) => ({ name, score, level })), [{ name: "Alice", score: 2_000, level: 2 }]);
  assert.equal(typeof body.scores[0].created, "number");
  const page = await call("/scores/");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Alice/);
  const bare = await call("/scores");
  assert.equal(bare.status, 301);
  assert.equal(bare.headers.get("Location"), "https://icelander.net/games/retro/thrustbound/scores/");
  assert.equal((await call("/api/nothing")).status, 404);
});

test("api: the table shows ten, the page twenty-five", async () => {
  const { DB, env } = makeEnv();
  for (let i = 0; i < 30; i++) DB.scores.push({ id: `r${i}`, name: `p${i}`, score: 1_000 + i, level: 1, created: T0 + i });
  const call = (path: string) => worker.fetch(new Request("https://icelander.net/games/retro/thrustbound" + path), env);
  const { scores } = await (await call("/api/scores")).json() as { scores: { name: string }[] };
  assert.equal(scores.length, 10);
  assert.equal(scores[0].name, "p29");
  const html = await (await call("/scores/")).text();
  assert.equal((html.match(/<tr><td>/g) ?? []).length, 25);
});
