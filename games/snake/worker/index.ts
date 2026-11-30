// The Neon Snake Worker at icelander.net/games/retro/snake: the static game (dist/), for anyone signed in to
// icelander.net (every game under icelander.net/games needs a sign-in), Godot's engine file joined from
// its parts, and the shared high-score table:
//
//   POST {PATH}/api/run     → { id }                            a ticket for a new run, issued when it starts
//   POST {PATH}/api/score   ← { id, name, score, length }       the run's score, once per ticket
//                           → { score, rank, name }
//   GET  {PATH}/api/scores  → { scores: [{ name, score, length, created }] }   the top 10, best first
//   GET  {PATH}/scores/                                          the top 25 as a web page (worker/scores-page.ts)
//
// The table lives in the D1 database snake-scores (worker/schema.sql). Scores are trusted within limits
// the server can check (worker/scores.ts says which). The game keeps its own best score in the browser too.
import { createAuth, type AuthEnv } from "../../../vendor/icelander-auth/index.js";
import { scoresPage } from "./scores-page";
import { BASE as API, MAX_BODY, PAGE_SIZE, PATH, SCORES_PAGE, ScoreBook, TABLE_SIZE, json, parseSubmission, type D1Database } from "./scores";

/** The game's path (its API is under {BASE}/api). */
export const BASE = PATH;
/** Cloudflare serves static files of at most 25 MiB; build.mjs stores the engine in parts under that. */
const MAX_PARTS = 8;

interface Fetcher { fetch(req: Request): Promise<Response> }
export interface Env extends AuthEnv { ASSETS: Fetcher; DB: D1Database }

/** The site's one sign-in: its cookie, checked with icelander.net's login service through the ACCOUNTS binding. */
const AUTH = createAuth({ app: "site", cookie: "site_session", home: "/games/", implicitRole: "reader", rolePrefixes: ["games"] });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === PATH) return Response.redirect(`${url.origin}${PATH}/${url.search}`, 301);
    if (url.pathname === `${PATH}/` || url.pathname === `${PATH}/index.html`) return gamePage(req, env);
    if (url.pathname === `${PATH}/index.wasm`) return joinedWasm(req, env, url);
    // The public high-score page.
    if (url.pathname === SCORES_PAGE) return Response.redirect(`${url.origin}${SCORES_PAGE}/`, 301);
    if (url.pathname === `${SCORES_PAGE}/`) {
      try {
        return scoresPage(await new ScoreBook(env.DB).top(PAGE_SIZE));
      } catch {
        return new Response("The high scores can't be read right now.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
      }
    }
    if (url.pathname.startsWith(`${API}/`)) return api(req, env, url);
    return env.ASSETS.fetch(req);
  },
};

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const route = `${req.method} ${url.pathname.slice(API.length)}`;
  // Playing, and so a run's ticket and a score, needs a sign-in; the table itself is public.
  if (req.method === "POST") {
    const { response } = await AUTH.requireRole(req, env, "games:play", { api: true });
    if (response) return response;
  }
  try {
    const book = new ScoreBook(env.DB);
    if (route === "POST /run") return json({ id: await book.issue() });
    if (route === "POST /score") return await submitScore(req, book);
    if (route === "GET /scores") return json({ scores: await book.top(TABLE_SIZE) });
    return json({ error: "not found" }, 404);
  } catch {
    return json({ error: "server error" }, 500);
  }
}

async function submitScore(req: Request, book: ScoreBook): Promise<Response> {
  if (Number(req.headers.get("Content-Length") ?? 0) > MAX_BODY) return json({ error: "too large" }, 413);
  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: "too large" }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "bad request" }, 400); }
  const sub = parseSubmission(body);
  if (typeof sub === "string") return json({ error: sub }, 400);
  const r = await book.submit(sub);
  return "error" in r ? json({ error: r.error }, r.status) : json(r);
}

/** The page, for anyone signed in; anyone else goes to sign in and comes back. */
async function gamePage(req: Request, env: Env): Promise<Response> {
  const { response } = await AUTH.requireRole(req, env, "games:play");
  if (response) return response;
  const page = await env.ASSETS.fetch(req);
  const out = new Response(page.body, page);
  out.headers.set("Cache-Control", "private, no-cache");
  return out;
}

/** The Godot engine, stored as index.wasm.0, .1, … and streamed back as one file. */
async function joinedWasm(req: Request, env: Env, url: URL): Promise<Response> {
  const parts: Response[] = [];
  for (let i = 0; i < MAX_PARTS; i++) {
    const r = await env.ASSETS.fetch(new Request(new URL(`${PATH}/index.wasm.${i}`, url), { headers: req.headers }));
    if (!r.ok || !r.body) break;
    parts.push(r);
  }
  if (!parts.length) return new Response("Not found", { status: 404 });
  const total = parts.reduce((n, r) => n + Number(r.headers.get("Content-Length") ?? NaN), 0);
  const { readable, writable } = new TransformStream();
  void (async () => {
    for (const p of parts) await p.body!.pipeTo(writable, { preventClose: true });
    await writable.close();
  })();
  const headers = new Headers({ "Content-Type": "application/wasm", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" });
  if (Number.isFinite(total)) headers.set("Content-Length", String(total));
  return new Response(readable, { headers });
}
