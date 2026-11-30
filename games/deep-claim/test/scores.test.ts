// The shared high-score table (worker/scores.ts) and its API and page (worker/index.ts), over an in-memory
// stand-in for D1. Scores are trusted within limits: a ticket per run, used once within a day, and a
// score the run's time and shaft could have earned.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { type Env } from "../worker/index";
import { scoresPage } from "../worker/scores-page";
import { cleanName, issueRun, loadTop, maxScore, parseSubmission, submitScore, type D1Database } from "../worker/scores";

interface RunRow { created: number; used: number }
interface ScoreRow { id: string; name: string; score: number; shaft: number; created: number }

/** A stand-in for D1 that understands exactly the statements worker/scores.ts uses. */
function fakeDb(): D1Database & { runs: Map<string, RunRow>; scores: ScoreRow[] } {
  const runs = new Map<string, RunRow>();
  const scores: ScoreRow[] = [];
  const done = (changes: number) => ({ results: [], meta: { changes } });
  return {
    runs, scores,
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...v: unknown[]) { args = v; return st; },
        async first<T>() {
          if (sql.startsWith("SELECT created, used FROM runs")) { const r = runs.get(args[0] as string); return (r ? { ...r } : null) as T; }
          if (sql.startsWith("SELECT COUNT")) return { n: scores.filter((s) => s.score >= (args[0] as number) && s.id !== args[1]).length } as T;
          throw new Error(sql);
        },
        async all<T>() {
          if (!sql.startsWith("SELECT name, score, shaft, created FROM scores ORDER BY score DESC, created ASC LIMIT")) throw new Error(sql);
          const sorted = [...scores].sort((a, b) => b.score - a.score || a.created - b.created);
          return { results: sorted.slice(0, args[0] as number).map(({ name, score, shaft, created }) => ({ name, score, shaft, created })) as T[], meta: { changes: 0 } };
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
            const [id, name, score, shaft, created] = args as [string, string, number, number, number];
            if (scores.some((s) => s.id === id)) throw new Error("UNIQUE constraint failed");
            scores.push({ id, name, score, shaft, created });
            return done(1);
          }
          throw new Error(sql);
        },
      };
      return st;
    },
  };
}

const sub = (id: string, score: number, shaft = 1, name = "Vera") => ({ id, name, score, shaft });

test("scores: a ticket takes one score, after five seconds, if the time could have earned it", async () => {
  const db = fakeDb();
  let t = 1_000_000;
  const id = await issueRun(db, t);
  t += 2_000;
  assert.deepEqual(await submitScore(db, sub(id, 100), t), { error: "too soon", status: 422 });
  t += 58_000; // a minute in
  assert.deepEqual(await submitScore(db, sub(id, maxScore(60_000, 1) + 1), t), { error: "not a score that run could reach", status: 422 });
  // A refused score leaves the ticket for the right one.
  assert.deepEqual(await submitScore(db, sub(id, 5_000), t), { score: 5_000, rank: 1, name: "Vera" });
  assert.deepEqual(await submitScore(db, sub(id, 5_000), t), { error: "unknown or used run", status: 409 });
  assert.deepEqual(await submitScore(db, sub("00000000-0000-0000-0000-000000000000", 10), t), { error: "unknown or used run", status: 409 });
  assert.equal(db.scores.length, 1);
});

test("scores: a ticket expires after a day, and old unused tickets are cleared out", async () => {
  const db = fakeDb();
  const id = await issueRun(db, 0);
  const late = 24 * 60 * 60 * 1000 + 1;
  assert.equal(((await submitScore(db, sub(id, 10), late)) as { status: number }).status, 409);
  await issueRun(db, late);
  assert.equal(db.runs.has(id), false);
  assert.equal(db.runs.size, 1);
});

test("scores: the bound follows the game's scoring", () => {
  // A whole game played well (all ore, half of each collapse timer, three miners) is well within it.
  const good = 121_900 + 20 * 600 + 3_000;
  assert.ok(good <= maxScore(25 * 60_000, 20));
  // Ore can't come faster than 600 credits a second, nor from more than two shafts beyond the one reached.
  assert.equal(maxScore(10_000, 1), 6_000 + 1_500 + 3_000);
  assert.equal(maxScore(3_600_000, 1), 3 * 8_000 + 1_500 + 3_000);
  assert.equal(maxScore(3_600_000, 20), 209_000);
});

test("scores: best first, ties oldest first, and the rank says where", async () => {
  const db = fakeDb();
  let t = 1_000_000;
  const play = async (score: number, name: string) => { const id = await issueRun(db, t); t += 600_000; return submitScore(db, sub(id, score, 20, name), t); };
  assert.equal(((await play(3_000, "a")) as { rank: number }).rank, 1);
  assert.equal(((await play(9_000, "b")) as { rank: number }).rank, 1);
  assert.equal(((await play(3_000, "c")) as { rank: number }).rank, 3);
  assert.equal(((await play(1_000, "d")) as { rank: number }).rank, 4);
  assert.deepEqual((await loadTop(db, 10)).map((r) => r.name), ["b", "a", "c", "d"]);
  assert.deepEqual((await loadTop(db, 2)).map((r) => [r.name, r.score, r.shaft]), [["b", 9_000, 20], ["a", 3_000, 20]]);
});

test("scores: names are cleaned; a submission is checked before the table sees it", () => {
  assert.equal(cleanName("  Davíð  Þór!! <b> "), "Davíð Þór b");
  assert.equal(cleanName("Halvard the Great"), "Halvard the");
  assert.equal(cleanName("<>!!"), "");
  const id = "12345678-1234-1234-1234-123456789abc";
  assert.equal(parseSubmission({ id, score: 0, shaft: 1 }), "bad score");
  assert.equal(parseSubmission({ id, score: 10, shaft: 21 }), "bad shaft");
  assert.equal(parseSubmission({ id, score: 10, shaft: 0 }), "bad shaft");
  assert.equal(parseSubmission({ id: "x", score: 10, shaft: 1 }), "bad id");
  assert.equal(parseSubmission({ id, score: 1.5, shaft: 1 }), "bad score");
  assert.deepEqual(parseSubmission({ id, score: 10, shaft: 2, name: "<>" }), { id, name: "Anonymous", score: 10, shaft: 2 });
});

test("the high-score page lists the hauls, escapes names, and carries the site's look", async () => {
  const html = await scoresPage([{ name: "ace", score: 120500, shaft: 20, created: 1 }, { name: "<b>x</b>", score: 70, shaft: 1, created: 2 }]).text();
  assert.match(html, /<td>1<\/td><td>ace<\/td><td class="num">120,500<\/td><td class="num">20<\/td>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(html, /<a href="\/privacy">Privacy<\/a> · <a href="\/terms">Terms<\/a>/);
  assert.match(html, /href="\/games\/retro\/deep-claim\/">Play Deep Claim/);
  assert.match(await scoresPage([]).text(), /No haul recorded yet/);
});

// The Worker, signed in through a stand-in login service (worker.test.ts covers the page's sign-in).
const ALICE = "session-alice-xxxxxxxxxxxxxxxxxxxxxxxxxxxx";
const JWKS = JSON.stringify({ keys: [{ kty: "OKP", crv: "Ed25519", kid: "test", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" }] });
const makeEnv = () => {
  const db = fakeDb();
  const env = {
    DB: db,
    ASSETS: { fetch: async () => new Response("asset") },
    ACCOUNTS: { session: async (v: string, app: string) => (v === ALICE && app === "site" ? { id: "a-1", email: "alice@example.com", roles: ["games:play"] } : null) },
    ACCOUNTS_JWKS: JWKS,
  } as unknown as Env;
  return { db, env };
};
const signedIn = { Cookie: `site_session=${ALICE}` };

test("api: tickets and scores need a sign-in; the table and its page are public", async () => {
  const { db, env } = makeEnv();
  const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request("https://icelander.net/games/retro/deep-claim" + path, init), env);
  assert.equal((await call("/api/run", { method: "POST" })).status, 401);
  assert.equal((await call("/api/score", { method: "POST", body: "{}" })).status, 401);
  assert.equal(db.runs.size, 0);
  const run = await call("/api/run", { method: "POST", headers: signedIn });
  assert.equal(run.status, 200);
  const { id } = await run.json() as { id: string };
  assert.match(id, /^[0-9a-f-]{36}$/);
  // Too soon for any score: the ticket is checked.
  const early = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: "Alice", score: 50, shaft: 1 }) });
  assert.equal(early.status, 422);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: "not json" })).status, 400);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, score: 50, shaft: 99 }) })).status, 400);
  // A minute later the score goes in.
  db.runs.get(id)!.created -= 60_000;
  const ok = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: " Alice! ", score: 4_000, shaft: 2 }) });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { score: 4_000, rank: 1, name: "Alice" });
  const again = await call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify({ id, name: "Alice", score: 4_000, shaft: 2 }) });
  assert.equal(again.status, 409);
  const scores = await call("/api/scores");
  assert.equal(scores.status, 200);
  const list = (await scores.json()) as { scores: Record<string, unknown>[] };
  assert.equal(list.scores.length, 1);
  assert.deepEqual(Object.keys(list.scores[0]).sort(), ["created", "name", "score", "shaft"]);
  assert.equal(list.scores[0].name, "Alice");
  const page = await call("/scores/");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<td>Alice<\/td><td class="num">4,000<\/td><td class="num">2<\/td>/);
  const bare = await call("/scores");
  assert.equal(bare.status, 301);
  assert.equal(bare.headers.get("Location"), "https://icelander.net/games/retro/deep-claim/scores/");
  assert.equal((await call("/api/nope")).status, 404);
});
