// The Thrustbound Worker at icelander.net/games/retro/thrustbound: the static Godot web export (dist/),
// for anyone signed in to icelander.net, and its shared high-score table.
//
//   POST {API}/run     → { id }                          a ticket for a new run, issued when it starts
//   POST {API}/score   ← { id, name, score, level }      the run's score, once per ticket
//                      → { score, rank, name }
//   GET  {API}/scores  → { scores: [{ name, score, level, created }] }   the top 10, best first
//   GET  /games/retro/thrustbound/scores/                the top 25 as a web page (worker/scores-page.ts)
//
// The table lives in the D1 database thrustbound-scores (worker/schema.sql). Scores are trusted within
// limits the server can check (worker/scores.ts says which). The game keeps its own best score in the browser too.
import { createAuth, type AuthEnv } from "../../../vendor/icelander-auth/index.js";
import { scoresPage } from "./scores-page";
import { BASE as API, MAX_BODY, PAGE_SIZE, PATH, SCORES_PAGE, TABLE_SIZE, issueRun, json, loadTop, parseSubmission, submitRun, type D1Database } from "./scores";

export const BASE = PATH;

interface Fetcher { fetch(req: Request): Promise<Response> }
export interface Env extends AuthEnv { ASSETS: Fetcher; DB: D1Database }

/**
 * Every game under icelander.net/games needs a sign-in: the site's one cookie, site_session, checked with
 * icelander.net's login service through the ACCOUNTS binding. The site's Worker answers /auth/….
 */
const AUTH = createAuth({ app: "site", cookie: "site_session", home: "/games/", implicitRole: "reader", rolePrefixes: ["games"] });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === BASE) return Response.redirect(`${url.origin}${BASE}/${url.search}`, 301);
    if (url.pathname === `${BASE}/index.wasm`) return joinedWasm(req, env, url);
    // The public high-score page.
    if (url.pathname === SCORES_PAGE) return Response.redirect(`${url.origin}${SCORES_PAGE}/`, 301);
    if (url.pathname === SCORES_PAGE + "/") return scoresPage(await loadTop(env.DB, PAGE_SIZE));
    if (url.pathname.startsWith(API + "/")) return api(req, env, url);
    if (url.pathname === `${BASE}/` || url.pathname === `${BASE}/index.html`) {
      const { response } = await AUTH.requireRole(req, env, "games:play");
      if (response) return response;
      const page = await env.ASSETS.fetch(req);
      const out = new Response(page.body, page);
      out.headers.set("Cache-Control", "private, no-cache");
      return out;
    }
    return env.ASSETS.fetch(req);
  },
};

/** The high-score API. Playing, and so a run's ticket and a score, needs a sign-in; the table itself is public. */
async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const route = `${req.method} ${url.pathname.slice(API.length)}`;
  if (req.method === "POST") {
    const { response } = await AUTH.requireRole(req, env, "games:play", { api: true });
    if (response) return response;
  }
  try {
    if (route === "POST /run") return json({ id: await issueRun(env.DB) });
    if (route === "POST /score") return await submitScore(req, env);
    if (route === "GET /scores") return json({ scores: await loadTop(env.DB, TABLE_SIZE) });
    return json({ error: "not found" }, 404);
  } catch {
    return json({ error: "server error" }, 500);
  }
}

async function submitScore(req: Request, env: Env): Promise<Response> {
  if (Number(req.headers.get("Content-Length") ?? 0) > MAX_BODY) return json({ error: "too large" }, 413);
  const text = await req.text();
  if (text.length > MAX_BODY) return json({ error: "too large" }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "bad request" }, 400); }
  const sub = parseSubmission(body);
  if (typeof sub === "string") return json({ error: sub }, 400);
  const r = await submitRun(env.DB, sub);
  return "error" in r ? json({ error: r.error }, r.status) : json(r);
}

/** The Godot engine, stored as index.wasm.0, .1, … (each under Cloudflare's 25 MiB limit), streamed back as one file. */
async function joinedWasm(req: Request, env: Env, url: URL): Promise<Response> {
  const parts: Response[] = [];
  for (let i = 0; i < 8; i++) {
    const r = await env.ASSETS.fetch(new Request(new URL(`${BASE}/index.wasm.${i}`, url), { headers: req.headers }));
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
