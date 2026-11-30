# Thrustbound

An original jetpack arcade game, made in Godot 4 for the web and served at
<https://icelander.net/games/retro/thrustbound/> to anyone signed in to icelander.net.

Fly a jetpack, find the rocket's two loose parts and stack them on the launch pad, catch six fuel
pods as they fall, then board the rocket and lift off. A new kind of alien arrives each level, and every
fourth level the rocket is scrap and a new model has to be built. Every level has its own layout
(platforms, rocket pad and start position); there are eleven in `world.gd`, and they repeat after the last. Crystals that fall from the sky are
bonus points; there is an extra life every 10,000 points.

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | A/D or ←/→ | Left stick / D-pad |
| Jetpack | W or ↑ | A |
| Fire | Space, J or Ctrl | X / RB |
| Pause | Esc or P | Back |

## Provenance

The game loop (jetpack, rocket assembly, fuel, waves of aliens) is a well-known arcade genre. Everything
in this folder was written from scratch: the name, the astronaut, the aliens, the rocket, the
backgrounds and the HUD are drawn in code (`godot/scripts/gfx.gd` and each entity's `_draw`), and every
sound is synthesised at startup (`godot/scripts/sfx.gd`). There are no image, sound or font files, and
no text, graphics, sound or code from any earlier game.

## Code

- `godot/`: the Godot 4.7 project (Compatibility renderer, for the web). `scripts/main.gd` runs the game
  (states, spawning, collisions, scoring, levels); `player.gd`, `alien.gd`, `rocket.gd`, `item.gd`,
  `laser.gd` and `explosion.gd` are the things on screen; `background.gd` and `hud.gd` draw the world and
  the overlays; `world.gd` holds the level layouts and the wrap-around helpers. `web_shell/shell.html`
  is the page the export is built into.
- `web/`: the page's loader script (`boot.js`), styles, icon and `_headers` (a strict Content-Security-Policy).
- `worker/index.ts`: the Worker. It asks for icelander.net's sign-in (role `games:play`) before serving the
  page, joins the engine's parts back into `index.wasm`, runs the high-score API and page, and serves
  everything else as static assets.
- `test/`: the Worker's tests (`npm test`). `npm run test:godot` plays the game headless with the
  `--selftest` argument, which drives the controls and fast-forwards through building, fuelling, a
  launch and a death, checks the high-score client's name cleaning and request body offline, and fails
  on any script error.

| File | What it does |
|---|---|
| `godot/scripts/online.gd` | The high-score client (browser only): a ticket per run, the score, the top ten; keeps the last name entered in `user://thrustbound.cfg` |
| `godot/scripts/score_entry.gd` | The name field with Save and Skip on the game-over screen |
| `godot/scripts/hud.gd` | Also draws the game-over screen's rank and top ten |
| `worker/index.ts` | Routes: the signed-in page, the joined engine, the API and the scores page |
| `worker/scores.ts` | The table's rules: tickets, the plausibility bound, name cleaning, the D1 queries |
| `worker/scores-page.ts`, `worker/look.ts` | The public scores page, in icelander.net's look (`look.ts` is a copy of MEG's) |
| `worker/schema.sql` | The D1 database `thrustbound-scores`: its first migration |
| `test/worker.test.ts`, `test/scores.test.ts` | The Worker's tests; D1 is an in-memory fake |

## High scores

The player's own best score is kept in the browser (`user://thrustbound.save`), as before. There is also a
shared table, public at <https://icelander.net/games/retro/thrustbound/scores/>.

In the browser, when a run starts the game asks the Worker for a ticket. When the run ends with a score,
the game-over screen offers a name field (prefilled with the last name used): Enter, Save or the gamepad's
A sends the score; Esc, Skip or B skips. The screen then shows the rank the score got and the top ten. On
the desktop and in headless runs the game makes no network calls.

**Trust.** Godot's simulation can't be replayed on the server, so unlike the TypeScript games the score is
trusted from the browser within limits the server checks (the owner's decision, `.zazzcat-com/parts/games/thrustbound/decisions.json`,
`trusted-scores`, as for MEG): a ticket is used once and expires after a day, a run must last at least five
seconds, the level must be one the time allows (one level per 8 seconds at most), and the score at most
what the time and level could earn: aliens at 150 points each at the fastest spawn rate, a 1,000-point
crystal every 10 seconds, 800 for deliveries per level and every lift-off bonus (`worker/scores.ts`,
`maxScore`). A determined cheater can still post a plausible score.

**Database.** D1 `thrustbound-scores` (binding `DB`), two tables: `runs` (tickets) and `scores` (name, score,
level, time). Only the name the player types is kept. The database is new, so `worker/schema.sql` is its
first migration: apply it once by hand before the first deploy that uses it
(`npx wrangler d1 execute thrustbound-scores --remote -y --file worker/schema.sql`); later changes go in
`worker/migrations/` (`docs/database-migrations.md` at the repository root).

| Route | |
|---|---|
| `POST /games/retro/thrustbound/api/run` → `{ id }` | A ticket for a new run (signed in, `games:play`) |
| `POST /games/retro/thrustbound/api/score` ← `{ id, name, score, level }` → `{ score, rank, name }` | The run's score, once per ticket (signed in) |
| `GET /games/retro/thrustbound/api/scores` → `{ scores: [{ name, score, level, created }] }` | The top ten (public) |
| `GET /games/retro/thrustbound/scores/` | The top 25 as a web page (public) |

## Build and deploy

Needs Godot 4.7.2 with its web export templates on the PATH as `godot` (or set `GODOT`).

```bash
npm install
npm test && npm run test:godot
npm run build      # dist/games/retro/thrustbound/, with the engine split under Cloudflare's 25 MiB limit
```

Nothing deploys from GitHub any more: the owner deploys it from their own machine by running `npm run deploy` in this folder (the tests, the build, then `wrangler deploy`), with Godot as above and wrangler logged in to icelander.net's Cloudflare account.
It has no secrets; its one database, `thrustbound-scores`, has to exist with `worker/schema.sql` applied before that deploy (see High scores).
