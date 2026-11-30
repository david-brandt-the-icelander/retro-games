# King Kong

An arcade climber for the browser, on desktop and phone, after the 1981 arcade original. A giant ape has carried a photographer to the top of a building site. Climb the girders, jump the drums he throws, dodge the sparks, and reach the top, stage after stage, level after level.

It plays by the original's rules: four kinds of stage in the original's order, a fixed jump you can't steer and a fall that kills, broken ladders, a hammer that lasts ten seconds, 100 / 300 / 800 for clearing one, two or more things in a jump, a bonus clock that counts down, three lives and an extra one at 7000, and a game that gets faster the longer you stay on a stage and the higher you climb. Everything you see and hear is made for this game: the characters, the stage layouts, the pixel art, the music, the sounds and the text (`docs/PROVENANCE.md`). It is an independent remake, not affiliated with or endorsed by the original's makers.

The folder and the address keep the game's first name, Kong Climb.

## Play

At <https://icelander.net/games/recreations/arcade/kong-climb/>, for every player signed in to icelander.net (the role `games:play`, which every player holds; the Worker checks it with `vendor/icelander-auth/`). The high-score table is public at <https://icelander.net/games/recreations/arcade/kong-climb/scores/>.

| Action | Keyboard | Phone |
|---|---|---|
| Start | Space or Enter | JUMP, or tap the screen |
| Walk | ← → or A D | on-screen arrows |
| Climb a ladder | ↑ ↓ or W S, at the ladder | on-screen arrows |
| Jump | Space, Z or X | JUMP |
| Pause | P or Esc | Pause |
| Sound on/off | M | Sound |

## The stages

| Stage | What is in your way | How you win |
|---|---|---|
| 25 m, girders | Drums rolling down the slopes and taking ladders, wild drums bouncing across, sparks from the furnace | Reach the photographer's perch |
| 50 m, belts | Paint pails riding belts that turn round, telescoping ladders, sparks from the furnace, the pacing ape | Reach the perch |
| 75 m, lifts | A rising and a sinking lift (don't ride to the top), springs dropping from the ape's ledge, sparks | Reach the perch |
| 100 m, rivets | Sparks; gaps where the rivets were | Pull all eight rivets |

Level 1 is girders and rivets; level 2 adds the lifts; level 3 the belts; level 4 a second girder stage; from level 5 on there are six stages. Between stages a tower shows how far up you are.

| Points | |
|---|---|
| Jump one drum, pail or spark | 100 |
| Two in one jump | 300 |
| Three or more | 800 |
| Smash a drum with the hammer | 300 |
| Smash a blue or wild drum, a pail or a spark | 300, 500 or 800 |
| Camera, satchel or scarf | 300 on level 1, 500 on level 2, 800 after |
| Pull a rivet | 100 |
| Win a stage | the bonus left on the clock (5000 to 8000 at the start) |

Every rule and number is in `docs/RULES.md` and `src/engine/rules.ts`.

## High scores

When a game ends with a score in the top ten, the game asks for a name (up to 10 characters). The browser never reports a score: when a game starts, the page asks the server for a seed (`POST api/game`), records the controls on every frame as runs of the same input, and sends them with the name when the game ends (`POST api/score`). The server plays the whole game again with the same engine from that seed (`src/engine/replay.ts`) and records the score, level and height the replay reaches. Each seed counts once. The engine draws every random number from its own seeded generator and uses only plain arithmetic, so the browser and the server reach exactly the same game. A replay takes about 3 ms of CPU per minute of play.

The table lives in the D1 database `kong-climb-scores` (schema: `worker/schema.sql`). Only the name is kept: no email or other personal data. The game shows the top ten between its title screens; the web page lists the top 25.

## How it works

```
src/engine/levels.ts    the four stages as data: girders, belts, lifts, ladders, rivets, where things start
src/engine/rules.ts     every number the rules use
src/engine/game.ts      the rules, stepped 60 times a second with no drawing; events for the sound
src/engine/rng.ts       the seeded random generator every random choice goes through
src/engine/replay.ts    a game as its recorded controls, and the replay the server scores
src/engine/autopilot.ts the climber in the attract-mode demo
src/client/main.ts      the page: attract cycle, fixed-rate loop, input, recording, name entry
src/client/render.ts    draws everything on a 224 × 256 canvas, scaled by whole numbers
src/client/art.ts       every sprite and the font, as pixel maps, and the palette
src/client/audio.ts     Web Audio music and effects
src/client/scores.ts    the browser's side of the table; name.ts cleans names
public/                 the page and its stylesheet
worker/                 the Cloudflare Worker: sign-in and files (handler.ts), the table (scores.ts, scores-page.ts, look.ts)
docs/                   the rules, the design and the provenance
test/                   the rules played frame by frame, replays, the API and the Worker
```

## Develop

You need Node 22.

```bash
npm install
npm test            # type-checks, then plays the rules headless and tests the replays, the API and the Worker
npm run dev         # builds at the root and runs wrangler dev, open to anyone, at http://localhost:8787/ (no table)
```

## Deploy

zizd deploys it, like every other game here: its pipeline, `david-brandt-the-icelander/retro-games:kong-climb` (`.zazzle/zizd/README.md`), builds, tests and deploys the Worker whenever a commit on `main` changes this folder, `vendor/` or the shared zizd steps. `npm run deploy` in this folder (tests, build, then `wrangler deploy`) is the by-hand fallback. The Worker needs no secrets. Its database, `kong-climb-scores`, changes only by hand (`docs/database-migrations.md` at the repository root). It is listed on icelander.net/games from `site/games.json` in the icelander.net repository, in the Recreations group.

## Credits

Inspired by the 1981 arcade game by Nintendo, designed by Shigeru Miyamoto. This is an independent remake, not affiliated with or endorsed by the original rights holders.
