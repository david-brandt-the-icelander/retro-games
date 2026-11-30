// The shared high-score table (worker/scores.ts) and its API and page (worker/index.ts), on an in-memory
// D1 (test/fake-d1.ts). Scores are trusted within limits: a ticket per run, used once, within a day,
// after five seconds, and a score the run's time and level could have earned.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index";
import { cleanName, issueRun, loadTop, maxLevel, maxScore, parseSubmission, submitScore, wardenBonusUpTo } from "../worker/scores";
import { fakeD1 } from "./fake-d1";

const T0 = 1_800_000_000_000;
const MIN = 60_000;
const sub = (id: string, score: number, level = 1, name = "Ace") => ({ id, name, score, level });

test("scores: a ticket takes one score, after five seconds", async () => {
  const db = fakeD1();
  const id = await issueRun(db, T0);
  assert.deepEqual(await submitScore(db, sub(id, 100), T0 + 2_000), { error: "too soon", status: 422 });
  assert.deepEqual(await submitScore(db, sub(id, 5_000), T0 + MIN), { score: 5_000, rank: 1, name: "Ace" });
  assert.deepEqual(await submitScore(db, sub(id, 5_000), T0 + MIN), { error: "unknown or used run", status: 409 });
  assert.deepEqual(await submitScore(db, sub("00000000-0000-0000-0000-000000000000", 10), T0 + MIN), { error: "unknown or used run", status: 409 });
});

test("scores: a score or level the run's time could not reach is refused, and the ticket stays usable", async () => {
  const db = fakeD1();
  const id = await issueRun(db, T0);
  // A minute in: 150,000 for time, 10,000 for luck and 5,000 for the first Warden.
  assert.equal(maxScore(MIN, 1), 165_000);
  assert.deepEqual(await submitScore(db, sub(id, maxScore(MIN, 1) + 1), T0 + MIN), { error: "not a score that run could reach", status: 422 });
  // A minute is too short to reach level 4 (30 s a level at the least).
  assert.equal(maxLevel(MIN), 3);
  assert.deepEqual(await submitScore(db, sub(id, 1_000, 4), T0 + MIN), { error: "not a score that run could reach", status: 422 });
  assert.deepEqual(await submitScore(db, sub(id, maxScore(MIN, 3), 3), T0 + MIN), { score: maxScore(MIN, 3), rank: 1, name: "Ace" });
  assert.equal(wardenBonusUpTo(3), 5_000 + 10_000 + 15_000);
});

test("scores: a ticket expires after a day, and stale unused tickets are cleared", async () => {
  const db = fakeD1();
  const id = await issueRun(db, T0);
  const day = 24 * 60 * MIN;
  assert.deepEqual(await submitScore(db, sub(id, 10), T0 + day + 1), { error: "unknown or used run", status: 409 });
  await issueRun(db, T0 + day + 1);
  assert.equal((db.sqlite.prepare("SELECT COUNT(*) AS n FROM runs").get() as { n: number }).n, 1);
});

test("scores: best first, ties oldest first, every score kept", async () => {
  const db = fakeD1();
  let t = T0;
  const play = async (score: number, name: string) => { const id = await issueRun(db, t); t += 10 * MIN; return submitScore(db, sub(id, score, 2, name), t); };
  assert.equal(((await play(3_000, "a")) as { rank: number }).rank, 1);
  assert.equal(((await play(9_000, "b")) as { rank: number }).rank, 1);
  assert.equal(((await play(3_000, "c")) as { rank: number }).rank, 3);
  assert.deepEqual((await loadTop(db, 10)).map((r) => r.name), ["b", "a", "c"]);
  for (let i = 0; i < 30; i++) await play(100 + i, `p${i}`);
  assert.equal((await loadTop(db, 100)).length, 33);
  assert.equal((await loadTop(db, 10)).length, 10);
  assert.deepEqual(Object.keys((await loadTop(db, 1))[0]), ["name", "score", "level", "created"]);
});

test("scores: names are cleaned; a submission is checked before the table sees it", () => {
  assert.equal(cleanName("  Davíð  Þór!! <b> "), "Davíð Þór b");
  assert.equal(cleanName("Squadron Leader Smith"), "Squadron Lea");
  assert.equal(cleanName("<>!!"), "");
  const id = "12345678-1234-1234-1234-123456789abc";
  assert.equal(parseSubmission({ id, score: 0, level: 1 }), "bad score");
  assert.equal(parseSubmission({ id, score: 10, level: 0 }), "bad level");
  assert.equal(parseSubmission({ id, score: 10, level: 1.5 }), "bad level");
  assert.equal(parseSubmission({ id: "x", score: 10, level: 1 }), "bad id");
  assert.deepEqual(parseSubmission({ id, score: 10, level: 2, name: "<>" }), { id, name: "Anonymous", score: 10, level: 2 });
});

// The Worker, with the login service stood in for (test/worker.test.ts covers signing in to the page).
const ALICE = "session-alice-xxxxxxxxxxxxxxxxxxxxxxxxxxxx";
const JWKS = JSON.stringify({ keys: [{ kty: "OKP", crv: "Ed25519", kid: "test", x: "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" }] });
const makeEnv = () => {
  const DB = fakeD1();
  return {
    DB,
    env: {
      DB,
      ASSETS: { fetch: async () => new Response("asset") },
      ACCOUNTS: { session: async (v: string, app: string) => (v === ALICE && app === "site" ? { id: "a-1", email: "alice@example.com", roles: ["games:play"] } : null) },
      ACCOUNTS_JWKS: JWKS,
    } as never,
  };
};
const signedIn = { Cookie: `site_session=${ALICE}` };

test("api: tickets and scores need a sign-in; the table and its page are public", async () => {
  const { DB, env } = makeEnv();
  const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request("https://icelander.net/games/retro/rampart" + path, init), env);
  assert.equal((await call("/api/run", { method: "POST" })).status, 401);
  assert.equal((await call("/api/score", { method: "POST", body: "{}" })).status, 401);
  const run = await call("/api/run", { method: "POST", headers: signedIn });
  assert.equal(run.status, 200);
  const { id } = await run.json() as { id: string };
  assert.match(id, /^[0-9a-f-]{36}$/);
  const score = (body: unknown) => call("/api/score", { method: "POST", headers: signedIn, body: JSON.stringify(body) });
  // Too soon for any score.
  assert.equal((await score({ id, name: "Alice", score: 50, level: 1 })).status, 422);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: "not json" })).status, 400);
  assert.equal((await score({ id, name: "Alice", score: 50, level: 0 })).status, 400);
  assert.equal((await call("/api/score", { method: "POST", headers: signedIn, body: "x".repeat(3_000) })).status, 413);
  assert.deepEqual(await (await call("/api/scores")).json(), { scores: [] });
  // Back-date the ticket by a minute, as if the run had lasted that long.
  DB.sqlite.prepare("UPDATE runs SET created = created - 60000 WHERE id = ?").run(id);
  const ok = await score({ id, name: "  <Alice> ", score: 12_340, level: 2 });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { score: 12_340, rank: 1, name: "Alice" });
  assert.equal((await score({ id, name: "Alice", score: 12_340, level: 2 })).status, 409);
  const { scores } = await (await call("/api/scores")).json() as { scores: { name: string; score: number; level: number; created: number }[] };
  assert.equal(scores.length, 1);
  assert.deepEqual({ ...scores[0], created: 0 }, { name: "Alice", score: 12_340, level: 2, created: 0 });
  assert.equal((await call("/api/nothing")).status, 404);
});

test("page: the public table, in the site's look, escaped, with the level", async () => {
  const { DB, env } = makeEnv();
  const call = (path: string) => worker.fetch(new Request("https://icelander.net/games/retro/rampart" + path), env);
  const empty = await call("/scores/");
  assert.equal(empty.status, 200);
  assert.match(empty.headers.get("Content-Security-Policy") ?? "", /default-src 'none'/);
  assert.match(await empty.text(), /No score recorded yet/);
  const redirect = await call("/scores");
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get("Location"), "https://icelander.net/games/retro/rampart/scores/");
  const id = await issueRun(DB, T0);
  await submitScore(DB, sub(id, 23_456, 3, "<b>x</b>"), T0 + 5 * MIN);
  const html = await (await call("/scores/")).text();
  assert.match(html, /<th class="num">Level<\/th>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(html, /<td class="num">23,456<\/td><td class="num">3<\/td>/);
  assert.match(html, /href="\/games\/retro\/rampart\/">Play Rampart/);
});
