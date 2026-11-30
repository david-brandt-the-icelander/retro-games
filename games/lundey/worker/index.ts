// The Gobble Gobble Worker at icelander.net/games/lundey: the game for signed-in players holding games:play (every
// player), and its high-score table, backed by the D1 database gobble-gobble-scores (schema: worker/schema.sql).
//
//   GET  /games/lundey/…            the game's page and files                 signed-in players
//   POST /games/lundey/api/game   → { id, seed }                              signed-in players: a new game's seed
//   POST /games/lundey/api/score  ← { id, runs, name } → { entry }           signed-in players: a finished game
//   GET  /games/lundey/api/scores → { scores: [{ name, score, level }] }    anyone: the table, best first
//   GET  /games/lundey/scores/                                              anyone: the table as a web page
//
// Scores are never trusted from the browser: the server plays the game again with the same engine, from the seed it
// issued and the controls the player used on every step (src/engine/replay.ts), and records the score that replay
// reaches. Each seed can be submitted once. Players give only a name for the table (cleaned by src/name.ts); no email
// or other personal data is asked for or kept. Sign-in is icelander.net's (vendor/icelander-auth, through its login
// service): a visitor who isn't signed in is sent to the site's sign-in and back; a signed-in player without the role
// gets a page saying so.
import { createAuth, type AuthEnv } from "../../../vendor/icelander-auth/index.js";
import { replay } from "../src/engine/replay";
import { cleanName } from "../src/name";
import { API, BASE, MAX_BODY_BYTES, PAGE_SIZE, ROLE, SCORES_PAGE, SEED_LIFETIME_MS, TABLE_SIZE } from "./config";
import { scoresPage } from "./scores-page";

/** The subset of Cloudflare's D1 and Fetcher types this Worker uses. */
interface D1Result<T> { results: T[]; meta: { changes: number } }
interface D1Statement { bind(...v: unknown[]): D1Statement; first<T>(): Promise<T | null>; all<T>(): Promise<D1Result<T>>; run(): Promise<D1Result<unknown>> }
interface D1Database { prepare(sql: string): D1Statement }
interface Fetcher { fetch(req: Request): Promise<Response> }
export interface Env extends AuthEnv { ASSETS: Fetcher; DB: D1Database; DEV_LOGIN?: string }

const AUTH = createAuth({ app: "site", cookie: "site_session", home: `${BASE}/`, implicitRole: "reader", rolePrefixes: ["games"] });

/** The library's env: DEV_LOGIN "1" turns on its stand-in sign-in (which works on localhost only). */
const shared = (env: Env): Env => (env.DEV_LOGIN === "1" ? { ...env, DEV_SIGN_IN: "true" } : env);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" },
  });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    if (path === BASE) return Response.redirect(`${url.origin}${BASE}/${url.search}`, 301);
    if (!path.startsWith(`${BASE}/`)) return new Response("Not found", { status: 404 });

    // The table is public: the web page and the list.
    if (path === SCORES_PAGE) return Response.redirect(`${url.origin}${SCORES_PAGE}/`, 301);
    if (path === `${SCORES_PAGE}/`) {
      if (req.method !== "GET" && req.method !== "HEAD") return notAllowed("GET, HEAD");
      try { return scoresPage(await top(env, PAGE_SIZE)); } catch { return new Response("The table could not be read.", { status: 503 }); }
    }
    if (path === `${API}/scores`) {
      if (req.method !== "GET") return notAllowed("GET");
      try { return json({ scores: (await top(env, TABLE_SIZE)).map(({ name, score, level }) => ({ name, score, level })) }); } catch { return json({ error: "server error" }, 500); }
    }

    // Everything else is for signed-in players.
    const api = path.startsWith(`${API}/`);
    const { response, user } = await AUTH.requireRole(req, shared(env), ROLE, api ? { api: true } : undefined);
    if (response) return user && !api ? notInvited() : response;

    if (api) {
      const route = `${req.method} ${path.slice(API.length)}`;
      try {
        if (route === "POST /game") return await issueGame(env);
        if (route === "POST /score") return await submitScore(req, env);
      } catch {
        return json({ error: "server error" }, 500);
      }
      return json({ error: "not found" }, 404);
    }

    if (req.method !== "GET" && req.method !== "HEAD") return notAllowed("GET, HEAD");
    const asset = await env.ASSETS.fetch(req);
    const out = new Response(asset.body, asset);
    const page = (out.headers.get("Content-Type") ?? "").startsWith("text/html");
    out.headers.set("Cache-Control", page ? "private, no-cache" : "private, max-age=3600");
    return out;
  },
};

const notAllowed = (allow: string) => new Response("Method not allowed", { status: 405, headers: { Allow: allow } });

async function top(env: Env, size: number) {
  const { results } = await env.DB.prepare("SELECT name, score, level, created FROM scores ORDER BY score DESC, created ASC LIMIT ?")
    .bind(size).all<{ name: string; score: number; level: number; created: number }>();
  return results;
}

async function issueGame(env: Env): Promise<Response> {
  const id = crypto.randomUUID();
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const now = Date.now();
  await env.DB.prepare("DELETE FROM games WHERE used = 0 AND created < ?").bind(now - SEED_LIFETIME_MS).run();
  await env.DB.prepare("INSERT INTO games (id, seed, created, used) VALUES (?, ?, ?, 0)").bind(id, seed, now).run();
  return json({ id, seed });
}

async function submitScore(req: Request, env: Env): Promise<Response> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return json({ error: "too large" }, 413);
  let body: { id?: unknown; runs?: unknown; name?: unknown };
  try { body = JSON.parse(text); } catch { return json({ error: "bad request" }, 400); }
  const { id, runs } = body;
  if (typeof id !== "string" || id.length > 64) return json({ error: "bad game id" }, 400);
  const name = cleanName(body.name);
  if (!name) return json({ error: "bad name" }, 400);

  const game = await env.DB.prepare("SELECT seed, created, used FROM games WHERE id = ?").bind(id).first<{ seed: number; created: number; used: number }>();
  if (!game || game.used || game.created < Date.now() - SEED_LIFETIME_MS) return json({ error: "unknown or used game" }, 409);

  const result = replay(game.seed >>> 0, runs);
  if (!result) return json({ error: "the controls do not replay a whole game" }, 422);
  if (result.score <= 0) return json({ error: "no score to record" }, 422);

  const claim = await env.DB.prepare("UPDATE games SET used = 1 WHERE id = ? AND used = 0").bind(id).run();
  if (claim.meta.changes !== 1) return json({ error: "unknown or used game" }, 409);

  await env.DB.prepare("INSERT INTO scores (game, name, score, level, created) VALUES (?, ?, ?, ?, ?)")
    .bind(id, name, result.score, result.level, Date.now()).run();
  const better = await env.DB.prepare("SELECT COUNT(*) AS n FROM scores WHERE score > ?").bind(result.score).first<{ n: number }>();
  return json({ entry: { name, score: result.score, level: result.level, rank: (better?.n ?? 0) + 1 } });
}

/** For a signed-in account without games:play (every player holds it). */
function notInvited(): Response {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gobble Gobble · signed-in players</title><meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000008;color:#f2f2ec;font:17px/1.5 system-ui,sans-serif}
main{max-width:30rem;padding:2rem 1.25rem}h1{font-size:1.6rem;margin:0 0 .75rem}a{color:#ffd84a}</style></head>
<body><main><p><a href="/games/">Games</a> / Gobble Gobble</p><h1>Gobble Gobble</h1>
<p>Gobble Gobble is open to signed-in players, and this account doesn't have the player role (games:play).</p>
<p>If you have another account, sign in with that one. <a href="/games/">Back to the games</a></p></main></body></html>`;
  return new Response(html, { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
