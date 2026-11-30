// The Gobble Gobble Worker: who may fetch what, and the high-score API.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BASE, ROLE } from "../worker/config";
import worker, { type Env } from "../worker/index";
import { scoresPage } from "../worker/scores-page";
import { playRecorded } from "./helpers";

const ORIGIN = "https://icelander.net";

/** Static assets as the build writes them. */
const FILES: Record<string, { body: string; type: string }> = {
  [`${BASE}/`]: { body: "<!doctype html><title>Gobble Gobble</title>", type: "text/html" },
  [`${BASE}/game.js`]: { body: "js", type: "text/javascript" },
  [`${BASE}/icon.svg`]: { body: "svg", type: "image/svg+xml" },
};

const USERS: Record<string, { roles: string[] }> = {
  member: { roles: ["site:reader", "games:play"] },
  player: { roles: ["site:reader"] },
};

type Rows = { games: Map<string, { seed: number; created: number; used: number }>; scores: Record<string, unknown>[] };

/** A stand-in for D1 that understands exactly the statements worker/index.ts uses. */
function fakeEnv(): Env & { rows: Rows } {
  const games: Rows["games"] = new Map();
  const scores: Rows["scores"] = [];
  const DB = {
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...v: unknown[]) { args = v; return st; },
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
          if (sql.startsWith("INSERT INTO games")) { games.set(args[0] as string, { seed: args[1] as number, created: args[2] as number, used: 0 }); return { results: [], meta: { changes: 1 } }; }
          if (sql.startsWith("UPDATE games")) {
            const g = games.get(args[0] as string);
            if (!g || g.used) return { results: [], meta: { changes: 0 } };
            g.used = 1;
            return { results: [], meta: { changes: 1 } };
          }
          if (sql.startsWith("INSERT INTO scores")) {
            const [game, name, score, level, created] = args;
            scores.push({ game, name, score, level, created });
            return { results: [], meta: { changes: 1 } };
          }
          throw new Error(sql);
        },
      };
      return st;
    },
  };
  return {
    // The login service's real public key set (wrangler.jsonc): the library counts sign-in as configured only with one.
    ACCOUNTS_JWKS: '{"keys":[{"kty":"OKP","crv":"Ed25519","kid":"k2026a","x":"WIEomi0LTalJvQndhD7abl8ty3YcliQ0vEz4XjLXayc"}]}',
    ACCOUNTS: {
      async session(value: string) {
        const u = USERS[value];
        return u ? ({ id: `a-${value}`, email: `${value}@example.com`, emails: [`${value}@example.com`], name: value, picture: null, roles: u.roles, supporter: false, accountIds: {}, via: "provider" } as const) : null;
      },
    } as unknown as Env["ACCOUNTS"],
    ASSETS: {
      async fetch(req: Request) {
        const f = FILES[new URL(req.url).pathname];
        if (!f) return new Response("Not found", { status: 404 });
        return new Response(f.body, { headers: { "Content-Type": f.type, "Cache-Control": "public, max-age=14400" } });
      },
    },
    DB: DB as never,
    rows: { games, scores },
  };
}

const env = fakeEnv();
const get = (path: string, who?: string, method = "GET", e: Env = env) =>
  worker.fetch(new Request(ORIGIN + path, { method, headers: who ? { Cookie: `site_session=${who}` } : {} }), e);
const post = (e: Env, path: string, body: unknown, who = "member") =>
  worker.fetch(new Request(`${ORIGIN}${BASE}/api/${path}`, { method: "POST", body: JSON.stringify(body), headers: { Cookie: `site_session=${who}` } }), e);

test("the game keeps its address, /games/lundey, for every signed-in player", () => {
  assert.equal(BASE, "/games/lundey");
  assert.equal(ROLE, "games:play");
});

test("a visitor who isn't signed in is sent to sign in and back", async () => {
  for (const path of [`${BASE}/`, `${BASE}/game.js`, `${BASE}/icon.svg`]) {
    const r = await get(path);
    assert.equal(r.status, 302, path);
    assert.equal(r.headers.get("location"), `/auth/sign-in?return=${encodeURIComponent(path)}`, path);
  }
  assert.equal((await post(env, "game", {}, "nobody")).status, 401);
});

test("a signed-in account without games:play gets the 403 page, and none of the game", async () => {
  for (const path of [`${BASE}/`, `${BASE}/game.js`, `${BASE}/icon.svg`]) {
    const r = await get(path, "player");
    assert.equal(r.status, 403, path);
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.match(await r.text(), /open to signed-in players/, path);
  }
  assert.equal((await post(env, "game", {}, "player")).status, 403);
});

test("a signed-in player gets the page and the files, privately", async () => {
  const page = await get(`${BASE}/`, "member");
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("cache-control"), "private, no-cache");
  const script = await get(`${BASE}/game.js`, "member");
  assert.equal(await script.text(), "js");
  assert.equal(script.headers.get("cache-control"), "private, max-age=3600");
  assert.equal((await get(`${BASE}/src/main.ts`, "member")).status, 404);
});

test("nothing outside the game is answered; no writes to files; the bare address gets its slash", async () => {
  assert.equal((await get("/games/retro/chess/", "member")).status, 404);
  assert.equal((await get("/games/lundeyx", "member")).status, 404);
  assert.equal((await get(`${BASE}/`, "member", "POST")).status, 405);
  const bare = await get(BASE, "member");
  assert.equal(bare.status, 301);
  assert.equal(bare.headers.get("location"), `${ORIGIN}${BASE}/`);
});

test("the API issues a seed, scores a replayed game once, and lists it; the table and its page are public", async () => {
  const e = fakeEnv();
  const { id, seed } = (await (await post(e, "game", {})).json()) as { id: string; seed: number };
  const game = playRecorded(seed);
  const res = await post(e, "score", { id, runs: game.runs, name: "Kolla <b>" });
  assert.equal(res.status, 200);
  const { entry } = (await res.json()) as { entry: { name: string; score: number; level: number; rank: number } };
  assert.deepEqual(entry, { name: "Kolla b", score: game.score, level: game.level, rank: 1 });
  assert.equal((await post(e, "score", { id, runs: game.runs, name: "Kolla" })).status, 409, "each game once");
  const table = (await (await get(`${BASE}/api/scores`, undefined, "GET", e)).json()) as { scores: { name: string; score: number; level: number }[] };
  assert.deepEqual(table.scores, [{ name: "Kolla b", score: game.score, level: game.level }]);
  const page = await get(`${BASE}/scores/`, undefined, "GET", e);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<td>Kolla b<\/td>/);
  assert.equal((await get(`${BASE}/scores`, undefined, "GET", e)).status, 301);
});

test("the API refuses made-up controls and bad names, and keeps the seed usable", async () => {
  const e = fakeEnv();
  const { id, seed } = (await (await post(e, "game", {})).json()) as { id: string; seed: number };
  const game = playRecorded(seed);
  assert.equal((await post(e, "score", { id, runs: [8, 1, 4, 100], name: "Ace" })).status, 422);
  assert.equal((await post(e, "score", { id, runs: game.runs, name: "!!!" })).status, 400);
  assert.equal((await post(e, "score", { id: "nope", runs: game.runs, name: "Ace" })).status, 409);
  assert.equal(e.rows.scores.length, 0);
  assert.equal((await post(e, "score", { id, runs: game.runs, name: "Ace" })).status, 200, "the real game still counts");
});

test("the scores page lists names escaped, with level and date", async () => {
  const html = await scoresPage([{ name: "ace", score: 12000, level: 5, created: Date.UTC(2026, 10, 20) }, { name: "<b>x</b>", score: 70, level: 1, created: 0 }]).text();
  assert.match(html, /<td>1<\/td><td>ace<\/td><td class="num">12000<\/td><td class="num">5<\/td><td><time datetime="2026-11-20">2026-11-20<\/time><\/td>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(await scoresPage([]).text(), /No score recorded yet/);
});
