# Neon Snake

Snake, made new: a glowing snake that glides between cells instead of jumping, with combos for quick bites, timed bonus stars and particle bursts, on a board that fits any window, phones included. Made in Godot 4 for the web.

It lives at <https://icelander.net/games/retro/snake/>. Like every game on icelander.net/games it needs a sign-in, with Google or GitHub, through icelander.net's login service.

## How to play

- **Steer** with the arrow keys or WASD, a gamepad's D-pad, or by swiping. Turns are buffered, so a quick up-then-left is not lost.
- **Space**, Enter or a tap starts and restarts; **P** or Esc pauses.
- **Pink orbs** score 10 and make you one longer and a little faster.
- **Combos:** eat the next orb within 2.6 seconds to multiply its score, up to ×5.
- **Gold stars** appear after every fifth orb and last six seconds (the ring counts down): 50 × your multiplier, and three longer.
- **Walls and your own body** end the game. Chasing your own tail is fine: it moves out of the way.
- Your **best score** is kept in your browser, and when a run ends with a score you can put it on the shared **high-score table** with a name (Enter or Save; Esc or Skip to leave it off; on a gamepad, A saves and B skips). The table is at <https://icelander.net/games/retro/snake/scores/>.

A wide window gets a 28 × 15 board, a tall one (a phone held upright) a 15 × 24 board.

## How it works

```
godot/                     the game (Godot 4.7, GDScript, Compatibility renderer for WebGL 2)
  main.tscn                one node; its script builds everything else in code
  scripts/main.gd          rules on a fixed tick, drawing interpolated between ticks, the hand-drawn
                           bloom (an additive layer of soft halos), particles, HUD, layout, input, best score
  scripts/sfx.gd           every sound, synthesised into WAVs at start-up: no audio files
  scripts/scores.gd        the shared high-score table, in the browser only: a ticket per run, the score, the top ten
  shaders/background.gdshader   the drifting aurora behind the board
  fonts/                   Inter (SIL Open Font License, Inter-OFL.txt)
  web_shell/shell.html     the page the web export runs in
  tests/test_game.gd       the rules, driven tick by tick
bridge/boot.ts             the page's script: starts the engine and fills the loading bar (the CSP allows no inline script)
web/                       the page's styles, icon and _headers (Content-Security-Policy)
worker/index.ts            the Cloudflare Worker: the page for signed-in players only, the engine joined from its parts,
                           and the high-score routes
worker/scores.ts           the high-score table over D1: tickets, the plausibility bound, names, the top
worker/scores-page.ts      the public high-score page; worker/look.ts gives it icelander.net's look
worker/schema.sql          the D1 database snake-scores: its tables (and its first migration)
test/worker.test.ts        the Worker's tests: the sign-in and the engine file
test/scores.test.ts        the high-score table, its API and page, over an in-memory stand-in for D1
```

- **The game runs in the browser.** The only server-side state is the high-score table.
- **The engine file.** Godot's WebAssembly engine is about 39 MB and Cloudflare serves static files of at most 25 MiB, so the build stores it as `index.wasm.0` and `index.wasm.1` and the Worker streams them back as one `index.wasm` (as Gambit's does).

## High scores

A shared, public table of the best runs, like MEG's. Godot's simulation can't be replayed on the server, so, unlike the replay-checked tables of Rally or Hivestorm, a score is **trusted within limits the server can check** (the owner's decision, `.zazzcat-com/parts/games/snake/decisions.json`, `trusted-scores`):

- When a run starts in the browser the game asks for a **ticket** (`POST api/run`). A ticket takes one score, expires after a day, and the run must have lasted at least five seconds.
- The game sends the score and the **length** the snake reached (4 + orbs + 3 × gold stars, counting growth still owed). The score must fit both: at most 62.5 points per cell of growth (five ×5 orbs and a ×5 star, 500 points for 8 cells, is the most any growth can earn) and at most 1,600 points per second of the run (the fastest tick eats at most 18 things a second). `worker/scores.ts` works this out from `godot/scripts/main.gd`.
- The trade-off: a determined cheater can still post a score that fits those limits. Nothing else is trusted, and a ticket can't be reused.
- Names are 12 characters at most (letters and digits of any alphabet, space . ' _ -), "Anonymous" if none is left; no email or other personal data is kept. The game remembers the last name entered (in `user://neon_snake.cfg`, beside the best score).
- Desktop and headless runs make no network calls. A request that fails just says the score couldn't be saved.

Routes (the POSTs need the sign-in with `games:play`; the reads are public):

| Route | |
|---|---|
| `POST /games/retro/snake/api/run` | → `{ id }`, a ticket for a new run |
| `POST /games/retro/snake/api/score` | ← `{ id, name, score, length }` → `{ score, rank, name }` |
| `GET /games/retro/snake/api/scores` | → `{ scores: [{ name, score, length, created }] }`, the top 10 |
| `GET /games/retro/snake/scores/` | the top 25 as a web page in icelander.net's look |

**The database** is the D1 database `snake-scores` (binding `DB` in `wrangler.jsonc`), with two tables: `runs` (tickets) and `scores` (every score is kept; the index `scores_by_score` orders them). The database is new, so `worker/schema.sql` is its first migration: apply it once to the new database (`npx wrangler d1 execute snake-scores --remote --file worker/schema.sql`) before the first deploy that uses it. Later changes go in `worker/migrations/`, numbered from `0002`, as [`docs/database-migrations.md`](../../docs/database-migrations.md) says. Try it locally with `npx wrangler d1 execute snake-scores --local --file worker/schema.sql`.

## Develop

You need Node 22 and [Godot 4.7.2](https://godotengine.org/download) with its web export templates (set `GODOT` to its path if it isn't on the PATH as `godot`). To play it on the desktop, open `godot/project.godot` in Godot and press F5.

```bash
npm install
npm test                 # the Worker
npm run test:godot       # the rules, headless
npm run dev              # exports the game, then wrangler dev at http://localhost:8787/games/retro/snake/
```

## Deploy

Nothing deploys from GitHub any more: the owner deploys it from their own machine by running `npm run deploy` in this folder (tests, the Godot export, then `wrangler deploy`), with Godot 4.7.2 and its web export templates installed and wrangler logged in to icelander.net's Cloudflare account. The Worker needs no secrets; it needs the D1 database `snake-scores`, with `worker/schema.sql` applied (see High scores). It is listed on icelander.net/games from `site/games.json` in the icelander.net repository.
