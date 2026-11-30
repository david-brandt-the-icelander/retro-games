# Rampart

An original isometric fortress-run shooter (the fortress runs up and to the right), made in Godot 4 and played in the browser at
[icelander.net/games/retro/rampart](https://icelander.net/games/retro/rampart/) by anyone signed in to icelander.net.
Everything in it is made in code: the models, the shaders and the sound effects, so the project has no binary assets.

## How it plays

- The ship flies forward on its own; you steer it sideways and up and down. **Altitude** is the skill: a cyan ring on the deck sits under the ship and the ALT gauge gives its height.
- **Walls** are either tall, with a green-framed window to thread, or low enough to fly over. **Force fields** block the bottom or the top, and from level 2 some blink on and off.
- **Fuel** drains all the time; shooting **fuel tanks** refuels. Ground targets can only be hit when flying low. **Turrets** aim ahead of you, **silos** launch missiles straight up, and **radar dishes** are worth 1000.
- **Open space** has no deck, so no ring: interceptors weave toward you at altitudes of their own, dive to your height for an attack run, peel away after it, and jink up or down when you line up on one and shoot. They attack and dodge more often on later levels.
- **The citadel** holds the Warden. Its armour petals open from time to time; hit the core while it is exposed.
- **Twelve levels** ramp up from a gentle start: level 1 is short and slow, with wide windows, low walls, half the stretches empty, few turrets, no silos and two or three interceptors that rarely fire. Each level after that is longer and faster, with narrower gaps, more and quicker-firing enemies, silos from level 3, blinking fields from level 3 and a tougher Warden. `Game.ramp` in `game.gd` sets every value from level 1 to level 12; after 12 the game goes on at the hardest setting.
- The best score is kept in the browser, and in the browser every run can go in the shared [high-score table](https://icelander.net/games/retro/rampart/scores/) (below).

Controls: arrows or WASD to steer and climb, Space to fire, P to pause, Enter to start. A gamepad works too.

## High scores

A shared, public table of the best runs, at [icelander.net/games/retro/rampart/scores/](https://icelander.net/games/retro/rampart/scores/).

- **How it works.** When a run starts in the browser, the game asks the Worker for a ticket (`scripts/scores.gd`). When the run ends with a score above 0 and a ticket, the game-over screen offers a name (the last one used is filled in; Enter or SAVE saves, Esc or SKIP skips; with a gamepad SAVE takes the name already there), sends the score with the level reached, shows the rank it got and then the best ten. A failed request just says the score couldn't be saved. Desktop and headless runs make no requests.
- **The trust trade-off.** Rampart's Godot simulation can't be replayed on the server, so, as for MEG, scores are trusted within limits the server checks (`worker/scores.ts`; the owner's decision `trusted-scores` in `.zazzcat-com/parts/games/rampart/decisions.json`): a ticket is used once and expires after a day, the run must have lasted at least 5 seconds, the level must be one the time could reach (30 seconds a level at the least; a level really takes 45 or more), and the score at most 2,500 a second of play + 10,000 + every Warden bonus up to the level reached (5,000 × each level). The best sustained rate the targets allow is about 1,100 a second, so no real run is refused; a determined cheater can still send a plausible score.
- **Names.** At most 12 letters or digits of any alphabet, spaces and `. ' _ -`; "Anonymous" when nothing is left. No email or other personal data is kept.
- **The database.** The D1 database `rampart-scores` (binding `DB` in `wrangler.jsonc`): `runs` (the tickets) and `scores` (name, score, level, time), every score kept. `worker/schema.sql` is its first migration, applied by hand once (`npx wrangler d1 execute rampart-scores --remote --file worker/schema.sql`); later changes go in `worker/migrations/`, numbered from 0002 (`docs/database-migrations.md` at the repository root).
- **Routes**, under `/games/retro/rampart`:

  | Route | What it does |
  | --- | --- |
  | `POST /api/run` | A ticket for a new run: `{ id }`. Needs the sign-in (`games:play`). |
  | `POST /api/score` | `{ id, name, score, level }` → `{ score, rank, name }`. Needs the sign-in. |
  | `GET /api/scores` | The best ten, public: `{ scores: [{ name, score, level, created }] }`. |
  | `GET /scores/` | The best 25 as a public web page in icelander.net's look (`/scores` redirects there). |

## Code

| Path | What it is |
| --- | --- |
| `godot/` | The Godot 4.7 project. `scripts/main.gd` (scene root, camera, game flow), `game.gd`, `sfx.gd` and `scores.gd` (autoloads: state and input, synthesised sound, the shared high-score table), `level.gd` (streams the fortress in 40-unit chunks from a section plan), `player.gd`, `target.gd` and the targets that extend it, `boss.gd` (the Warden), `hud.gd` (with the name entry and the table on the game-over screen); `tests/scores_check.gd` (a headless check of the name cleaning and the score's request); `shaders/` (deck grid, force field, additive glow, sky with a gas giant); `web_shell/shell.html` (the export's page) |
| `web/` | `boot.ts` (starts the engine with a progress bar; the page allows no inline script), `shell.css`, `favicon.svg`, `_headers` (the Content-Security-Policy) |
| `worker/index.ts` | The Worker: the page for anyone holding `games:play`, the engine's parts joined into `index.wasm`, the high-score API and page, everything else static |
| `worker/scores.ts` | The high-score table: tickets, the plausibility bound (with how it is worked out from the scoring code), name cleaning, the D1 queries |
| `worker/scores-page.ts`, `worker/look.ts` | The public page `scores/`, in icelander.net's look (copied from MEG's) |
| `worker/schema.sql` | The D1 database `rampart-scores`: `runs` and `scores`; its first migration |
| `test/` | The Worker's tests (`npm test`): the page and engine (`worker.test.ts`), the table, API and page on node:sqlite standing in for D1 (`scores.test.ts`, `fake-d1.ts`) |
| `scripts/smoke.sh` | Runs the game headless on autopilot, through the fortress and the boss fight, fails on any script error, then runs `godot/tests/scores_check.gd` (`npm run test:godot`) |
| `build.mjs` | The Godot web export into `dist/games/retro/rampart/`, the engine split into 20 MiB parts (Cloudflare serves files of at most 25 MiB), and the page's files |

Collision layers in the game: 1 ship, 2 player shots, 3 targets, 4 walls, fields and armour, 5 enemy shots.

## Develop

Needs Node 22 and Godot 4.7.2 with its web export templates (`GODOT` names the binary if it isn't `godot` on the PATH).

```sh
npm install
npm test               # the Worker's tests
npm run test:godot     # the headless smoke run
npm run build          # dist/
```

Open `godot/project.godot` in the Godot editor to play it on the desktop (the Forward+ renderer, with SSAO; the web build uses the Compatibility renderer).
The developer flags `godot --path godot -- --autoplay [--level=N] [--goto=N] [--shots=DIR]` start an invulnerable autopilot run, start on level N, jump to chunk N of the level plan (13 is the citadel on level 1, 29 on level 12), and save screenshots to DIR.

## Deploy

Nothing deploys from GitHub any more: the owner deploys it from their own machine by running `npm run deploy` in this folder (tests, the Godot export, then `wrangler deploy`), with Godot as above and wrangler logged in to icelander.net's Cloudflare account. The Worker has no secrets; its one database is the D1 `rampart-scores` (above), whose schema is applied by hand before the first deploy that uses it. Its route is `icelander.net/games/retro/rampart*`. The games page lists it from `site/games.json` in the icelander.net repository.
