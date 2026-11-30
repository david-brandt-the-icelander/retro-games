// The high-score table: a game is scored only by replaying it from its seed and recorded controls.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { autopilot } from "../src/engine/autopilot";
import { Game, NO_INPUT, type Input } from "../src/engine/game";
import { MAX_FRAMES, Recorder, fromBits, replay, toBits } from "../src/engine/replay";
import { glyph } from "../src/client/art";
import { BASE, ROLE } from "../worker/config";
import { handle, type Env } from "../worker/handler";
import { scoresPage } from "../worker/scores-page";
import { cleanName } from "../worker/scores";

/** Plays a whole game the way the page does: every frame recorded, from the first to the one it ends on. */
function playRecorded(seed: number) {
  const g = new Game(seed);
  const rec = new Recorder();
  let t = 0;
  while (g.mode !== "over") {
    let input: Input = autopilot(g);
    if (t % 211 < 3) input = { ...input, left: true }; // a fumble now and then, as a player might
    t++;
    rec.push(input);
    g.step(input);
  }
  return { runs: rec.runs, frames: rec.frames, score: g.score, level: g.level, height: g.meters };
}

test("inputs pack into bits and back, and repeat as runs", () => {
  for (let b = 0; b < 32; b++) assert.equal(toBits(fromBits(b)), b);
  const r = new Recorder();
  for (const i of [NO_INPUT, NO_INPUT, { ...NO_INPUT, jump: true }, NO_INPUT]) r.push(i);
  assert.deepEqual(r.runs, [0, 2, 16, 1, 0, 1]);
  assert.equal(r.frames, 4);
});

test("a replay from the seed and the controls gives the same score, level and height", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const game = playRecorded(seed * 7919);
    assert.ok(game.score > 0);
    assert.deepEqual(replay(seed * 7919, game.runs), { score: game.score, level: game.level, height: game.height, frames: game.frames }, `seed ${seed}`);
  }
});

test("a replay is refused unless the controls play exactly one whole game", () => {
  const game = playRecorded(42);
  const runs = game.runs;
  const short = runs[runs.length - 1] > 1 ? [...runs.slice(0, -1), runs[runs.length - 1] - 1] : runs.slice(0, -2);
  assert.equal(replay(42, short), null, "one frame short");
  assert.equal(replay(42, [...runs, 0, 1]), null, "a frame left over");
  assert.equal(replay(43, runs), null, "another seed is another game");
  assert.equal(replay(42, []), null);
  assert.equal(replay(42, "nonsense"), null);
  assert.equal(replay(42, [4, 1.5]), null, "counts are whole numbers");
  assert.equal(replay(42, [32, 1]), null, "only known buttons");
  assert.equal(replay(42, [8, 1, 0, MAX_FRAMES]), null, "no longer than the limit");
});

test("a name is cleaned to what the game's font can draw, up to 10 characters", () => {
  assert.equal(cleanName("Davíð"), "David");
  assert.equal(cleanName("Þórður"), "Thordur");
  assert.equal(cleanName("Ace <b>"), "Ace b");
  assert.equal(cleanName("abcdefghijklmno"), "abcdefghij");
  for (const empty of ["", "   ", "!!!", 42, undefined]) assert.equal(cleanName(empty), "");
  for (const raw of ["Davíð", "Ærnöld Þrándur", "x".repeat(300), "a\u0000b\n<c>&d", "O'Neil-Smith_2"]) {
    for (const ch of cleanName(raw).toUpperCase()) assert.ok(glyph(ch), `${raw}: no glyph for ${ch}`);
  }
});

test("the web page lists the scores, escapes names, and carries the site's footer", async () => {
  const html = await scoresPage([{ name: "ace", score: 12300, level: 3, height: 75 }, { name: "<b>x</b>", score: 700, level: 1, height: 25 }], BASE).text();
  assert.match(html, /<td>1<\/td><td>ace<\/td><td class="num">12300<\/td><td class="num">3<\/td><td class="num">75 m<\/td>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(html, /<a href="\/privacy">Privacy<\/a>/);
  assert.match(await scoresPage([], BASE).text(), /No score recorded yet/);
  assert.match(await scoresPage(null, BASE).text(), /can't be read just now/);
});

// A stand-in for D1 that understands exactly the statements worker/scores.ts uses.
function fakeEnv() {
  const games = new Map<string, { seed: number; created: number; used: number }>();
  const scores: Record<string, unknown>[] = [];
  const DB = {
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...v: unknown[]) {
          args = v;
          return st;
        },
        async first<T>() {
          if (sql.startsWith("SELECT seed")) return (games.get(args[0] as string) ?? null) as T;
          if (sql.startsWith("SELECT COUNT")) return { n: scores.filter((s) => (s.score as number) > (args[0] as number)).length } as T;
          throw new Error(sql);
        },
        async all<T>() {
          const sorted = [...scores].sort((a, b) => (b.score as number) - (a.score as number) || (a.created as number) - (b.created as number));
          return { results: sorted.slice(0, args[0] as number) as T[], meta: { changes: 0 } };
        },
        async run() {
          if (sql.startsWith("DELETE")) return { results: [], meta: { changes: 0 } };
          if (sql.startsWith("INSERT INTO games")) {
            games.set(args[0] as string, { seed: args[1] as number, created: args[2] as number, used: 0 });
            return { results: [], meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE games")) {
            const g = games.get(args[0] as string);
            if (!g || g.used) return { results: [], meta: { changes: 0 } };
            g.used = 1;
            return { results: [], meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO scores")) {
            const [game, name, score, level, height, created] = args;
            scores.push({ game, name, score, level, height, created });
            return { results: [], meta: { changes: 1 } };
          }
          throw new Error(sql);
        },
      };
      return st;
    },
  };
  const env: Env = {
    BASE,
    DB: DB as never,
    ACCOUNTS_JWKS: '{"keys":[{"kty":"OKP","crv":"Ed25519","kid":"k2026a","x":"WIEomi0LTalJvQndhD7abl8ty3YcliQ0vEz4XjLXayc"}]}',
    ACCOUNTS: {
      async session(value: string) {
        return value === "member"
          ? { id: "a-1", email: "m@example.com", emails: ["m@example.com"], name: "m", picture: null, roles: ["site:reader", ROLE], supporter: false, accountIds: {}, via: "provider" }
          : null;
      },
    } as unknown as Env["ACCOUNTS"],
    ASSETS: { fetch: async () => new Response("asset", { headers: { "Content-Type": "text/html" } }) },
  };
  return { env, games, scores };
}

const ORIGIN = "https://icelander.net";
const post = (env: Env, path: string, body: unknown, who: string | null = "member") =>
  handle(new Request(`${ORIGIN}${BASE}/api/${path}`, { method: "POST", body: JSON.stringify(body), headers: who ? { Cookie: `site_session=${who}` } : {} }), env);

test("the API issues a seed, scores a replayed game once, and lists it in public", async () => {
  const { env } = fakeEnv();
  const { id, seed } = (await (await post(env, "game", {})).json()) as { id: string; seed: number };
  const game = playRecorded(seed);
  const res = await post(env, "score", { id, runs: game.runs, name: "Ace" });
  assert.equal(res.status, 200);
  const { entry } = (await res.json()) as { entry: { name: string; score: number; level: number; height: number; rank: number } };
  assert.deepEqual(entry, { name: "Ace", score: game.score, level: game.level, height: game.height, rank: 1 });
  assert.equal((await post(env, "score", { id, runs: game.runs, name: "Ace" })).status, 409, "each game once");
  const table = (await (await handle(new Request(`${ORIGIN}${BASE}/api/scores`), env)).json()) as { scores: { name: string; score: number }[] };
  assert.deepEqual(table.scores.map((s) => [s.name, s.score]), [["Ace", game.score]]);
  const page = await handle(new Request(`${ORIGIN}${BASE}/scores/`), env);
  assert.equal(page.status, 200, "the scores page needs no sign-in");
  assert.match(await page.text(), /<td>Ace<\/td>/);
  assert.equal((await handle(new Request(`${ORIGIN}${BASE}/scores`), env)).status, 301);
});

test("the API needs a sign-in to play, refuses made-up controls and bad names, and keeps the seed usable", async () => {
  const { env, scores } = fakeEnv();
  assert.equal((await post(env, "game", {}, null)).status, 401);
  const { id, seed } = (await (await post(env, "game", {})).json()) as { id: string; seed: number };
  const game = playRecorded(seed);
  assert.equal((await post(env, "score", { id, runs: [8, 1, 4, 100], name: "Ace" })).status, 422);
  assert.equal((await post(env, "score", { id, runs: game.runs, name: "!!!" })).status, 400);
  assert.equal((await post(env, "score", { id: "nope", runs: game.runs, name: "Ace" })).status, 409);
  assert.equal((await post(env, "score", { id, runs: game.runs, name: "Ace" }, null)).status, 401);
  assert.equal(scores.length, 0);
  assert.equal((await post(env, "score", { id, runs: game.runs, name: "Ace" })).status, 200, "the real game still counts");
});

test("without a database (the standalone build) the game still plays, and the API says there is no table", async () => {
  const { env } = fakeEnv();
  const open: Env = { ...env, DB: undefined, OPEN: "1", BASE: "", ACCOUNTS: undefined, ACCOUNTS_JWKS: undefined };
  assert.equal((await handle(new Request(`${ORIGIN}/api/game`, { method: "POST" }), open)).status, 503);
  assert.equal((await handle(new Request(`${ORIGIN}/api/scores`), open)).status, 503);
  assert.equal((await handle(new Request(`${ORIGIN}/`), open)).status, 200);
});
