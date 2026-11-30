# Gobble Gobble

> **To be served at [icelander.net/games/lundey](https://icelander.net/games/lundey/)** (the game was called Lundey and keeps its address), for every signed-in player (role `games:play`). `worker/index.ts` is a Cloudflare Worker that serves the built page behind the site's sign-in, and the shared high-score table from the D1 database `gobble-gobble-scores`. `npm test` checks the game and the Worker, and the owner publishes it from their own machine with `npm run deploy` (nothing deploys from GitHub). It has not been deployed yet, and its database has not been created yet ("High scores", below).

An arcade maze chase for one player. You are a puffin in its burrow on a night-time island, gobbling sand eels while a fox, a mink, a skua and a raven hunt you. It plays by the rules and timing of the 1980 arcade maze games: a fixed, symmetric maze with tunnels off both sides, four power-ups, four hunters who each aim in their own way and take turns to scatter and hunt, points that double for each hunter routed on one power-up, treats twice a level, levels that speed up, an extra life at 10,000, and short interludes between some levels. The maze, the characters, the pictures, the tunes and every word on the screen were made for this game.

Inspired by *Pac-Man* (1980) by Toru Iwatani, published by Namco (Midway in North America). This is an independent game, not affiliated with or endorsed by the original rights holders (`docs/PROVENANCE.md`).

## Playing

| | Keyboard | Touch | Gamepad |
|---|---|---|---|
| Start | `Enter` or `Space` | tap the screen, or **PLAY** | A, or Start |
| Steer | arrows or `W` `A` `S` `D` | swipe, or the arrow buttons | d-pad or left stick |
| Pause | `P` or `Esc` | **PAUSE** | Start |
| Sound | `M` | **SOUND** | |

- **Eels** are 10 points, **tern feathers** 50. A feather brings the arctic terns: for a few seconds they mob the hunters, who turn pale, slow down and wander, and touching one routs it back to the den for 200, then 400, 800 and 1,600.
- **The hunters.** Refur the fox makes straight for you. Minkur the mink heads you off, aiming four tiles ahead of you. Skúmur the skua works with the fox, aiming as far beyond a point just ahead of you as the fox is behind it. Hrafn the raven hunts you from afar but keeps its distance when close. They scatter to their corners now and then, and when few eels are left the fox speeds up.
- **Treats** (herring, crab, mussel, starfish, urchin, lobster, pearl, golden egg: 100 to 5,000) appear under the den twice a level.
- Three puffins, and one more at 10,000 points.
- Each level the hunters are quicker and the terns stay for less time, until they stop coming at all.

Left alone, the title screen shows the cast, then a demo, then the table of the best scores.

## High scores

When a game ends with a score that makes the top ten, the player signs the table with a name of up to 10 letters (typed, or chosen with up and down). The table is shared by everyone who plays: the game shows it between title screens, and [/games/lundey/scores/](https://icelander.net/games/lundey/scores/) lists the top 25 for anyone. Only the name, the score, the level reached and the day are kept.

Scores are checked the way Hivestorm's are. The browser never reports a score: before a game it asks the server for a seed (`POST api/game`), records the controls on every step as runs of the same input, and when the game ends sends them with the name (`POST api/score`). The server plays the whole game again with the same engine from that seed (`src/engine/replay.ts`) and records the score the replay reaches, if the controls start a game on their first step and end it on their last. Each seed counts once. The engine uses only whole-number arithmetic and its own seeded random numbers, so the replay is exact. Without a seed (the server unreachable), the game still plays, but can't be entered.

**The database is not created yet.** Before the first deploy, in this folder:

```bash
npx wrangler d1 create gobble-gobble-scores          # then put the database_id it prints into wrangler.jsonc
npx wrangler d1 execute gobble-gobble-scores --remote -y --file worker/schema.sql
npx wrangler d1 execute gobble-gobble-scores --remote -y --file worker/migrations/0002-first-rows.sql
```

`0002-first-rows.sql` puts fourteen made-up scores on the table, as the owner asked, so it does not open empty. From then on the database changes only through files in `worker/migrations/` (`docs/database-migrations.md` at the repository root).

## Developing

```bash
npm install
npm test        # type-check, then the game, replay, art and Worker tests
npm run build   # dist/games/lundey/
npm run dev     # rebuild the bundle as the source changes
npm run deploy  # owner only: test, build, wrangler deploy
```

To look at it without the sign-in, build it and serve `dist/` with any static server, then open `/games/lundey/` (the table says it is offline).

## Layout

- `docs/RULES.md`: the rules, timings and targeting in full. `docs/PROVENANCE.md`: where every part comes from, and the clean-room checks.
- `src/engine/`: the game with no page and no clock. `rules.ts` (every number), `maze.ts` (the burrow), `game.ts` (`Game.step`: one sixtieth of a second), `rng.ts` (the seeded generator), `replay.ts` (recording and replaying a game), `autopilot.ts` (the demo's player).
- `src/ui/`: `art.ts` (every picture, as pixel maps in a 16-colour palette), `font.ts`, `render.ts` (the 224 × 288 screen: score lines, board, title, table, name entry, interludes), `input.ts` (keyboard, swipes, buttons, gamepad, name entry), `sound.ts` (Web Audio; no sound files).
- `src/main.ts`: the page's loop: 60 steps a second, the attract cycle, recording a game and signing the table. `src/scores.ts` and `src/name.ts`: the browser's side of the table.
- `public/`: the page, its styles, its icon and the response headers (`_headers`: everything from this origin, no inline script or style). The canvas is scaled with nearest-neighbour sampling, in whole multiples where the screen allows.
- `worker/`: the Worker (`index.ts`), its address and limits (`config.ts`), the public scores page (`scores-page.ts`, in icelander.net's look from `look.ts`), the database (`schema.sql`, `migrations/`).
- `test/`: `game.test.ts` (the board and every rule), `replay.test.ts` (recorded games replay to the same score; bad recordings are refused), `art.test.ts` (the pictures and font, and a guard against the original's names), `worker.test.ts` (who may fetch what, and the API).
