# Gobble Gobble: rules

The behaviour spec. It describes what the game does, in our own words, and it is what the engine in `src/engine/` implements; every number is in `src/engine/rules.ts`. The rules, timings and targeting follow the 1980 arcade maze chase that inspired the game, as publicly documented in players' and historians' write-ups of how that game behaves. Nothing here quotes the original's text, data layout or code, and the board, the cast, the art, the sound and the screens are this game's own (`PROVENANCE.md`).

## The clock and the board

- The game takes 60 steps a second. Everything below that is "seconds" is counted in steps.
- The screen is 224 × 288 pixels: three rows of 8-pixel text at the top, the board of 28 × 31 tiles of 8 × 8 pixels, two rows at the bottom.
- The board is one fixed burrow, designed for this game, mirrored left to right (`src/engine/maze.ts`). Every passage is one tile wide; there are no dead ends. It holds 266 sand eels and 4 tern feathers. Two rows (9 and 21) are tunnels that run off one side of the island and come back on the other.
- In the middle is the den, 8 × 5 tiles with a two-tile door at the top. The hunters start in and around it.
- Positions are whole pixels. A mover's middle is at pixel 4 of its tile. Its x runs a tile past each side (from −8 to 231) and wraps, for the tunnels.
- Speed is a percentage of the full speed, 75 pixels a second (1.25 pixels a step). Each step a mover banks its percentage × 5 and moves one pixel for every 400 banked.

## The puffin

- Starts on row 21, between columns 13 and 14, facing left, moving.
- The player points it one way at a time; a way it cannot take yet is remembered until it can, or until the player points another way.
- Turning round is allowed at any moment. A turn to the side is taken as soon as the tile beside the puffin's current tile in that way is open, even a few pixels before or after the tile's middle: the puffin then moves both forwards and back onto the new passage's middle line each pixel, so a well-timed turn cuts the corner and gains ground.
- It stops at the middle of a tile when the way ahead is turf.
- Eating an eel costs it one step standing still; a feather three.
- Speed, by level: 80% on level 1, 90% on levels 2–4, 100% on 5–20, 90% from 21. While the terns mob the hunters it runs at 90%, 95%, 100% on the same levels.

## The hunters

| | Colour | Scatter corner | Out of the den |
|---|---|---|---|
| Fox | orange | top right | starts outside |
| Mink | violet | top left | at once |
| Skua | tan | bottom right | after its count of eels |
| Raven | blue-black | bottom left | after its count of eels |

**How each hunts** (the target tile, when they are not scattering):

- **Fox:** the puffin's tile.
- **Mink:** four tiles ahead of the puffin in the way it faces. When the puffin faces up, the point also lands four tiles to the left (the original's well-known quirk, kept).
- **Skua:** take the point two tiles ahead of the puffin (with the same quirk facing up), then double the line from the fox to that point: the target is that far again beyond it.
- **Raven:** the puffin's tile while the raven is more than 8 tiles away from it (straight-line distance); its own scatter corner when closer.

**Choosing a way.** A hunter decides only at the middle of a tile. It never turns back the way it came. Of the open ways left, it takes the one whose next tile is nearest its target in a straight line (compared squared). On a tie it prefers up, then left, then down, then right. Turf, the den's door and the den are closed to it while it is out.

**Scatter and hunt.** All four alternate between scattering (heading for their corners, which lie off the board, so they circle that part of it) and hunting, on one clock:

| Level | Scatter, hunt, scatter, hunt, scatter, hunt, scatter, then hunt for ever (seconds) |
|---|---|
| 1 | 7, 20, 7, 20, 5, 20, 5 |
| 2–4 | 7, 20, 7, 20, 5, 1033, one step |
| 5+ | 5, 20, 5, 20, 5, 1037, one step |

The clock stops while the terns mob. At every change every hunter out in the burrow turns round at once.

**Speeds, by level** (percent): out in the burrow 75 / 85 (levels 2–4) / 95 (5+); in a tunnel 40 / 45 / 50; mobbed 50 / 55 / 60; in the den and leaving it 50; routed and running home 160.

**The fox's rush.** When few eels are left the fox speeds up and hunts even during scatter: from 20 eels left on level 1 (80%) and 10 left (85%); level 2: 30 and 15 (90%, 95%); levels 3–4: 40 and 20; level 5: 40 and 20 (100%, 105%); 6–8: 50 and 25; 9–11: 60 and 30; 12–14: 80 and 40; 15–18: 100 and 50; 19+: 120 and 60. After the puffin is lost, the rush waits until the raven is out of the den again.

## The den

- The mink, skua and raven wait in the den, bobbing up and down. Only the next one due out (mink, then skua, then raven) counts the eels and feathers the puffin eats.
- Counts to leave: level 1 mink 0, skua 30, raven 60; level 2: 0, 0, 50; level 3 on: 0, 0, 0. Counts carry over when a puffin is lost on the same level and start again on a new level.
- After a puffin is lost, one shared count is used instead: the mink leaves at 7, the skua at 17, the raven at 32; once the raven is out, the hunters' own counts take over again.
- If the puffin eats nothing for 4 seconds (3 from level 5), the next hunter due out leaves anyway, and the wait starts again.
- Leaving: across to the door, up through it, then out to the left.
- A routed hunter runs to the tile above the door, drops back into the den, and leaves again at once, no longer mobbed.

## Feathers, mobbing and routing

- A feather is worth 50. Every hunter out in the burrow turns round. Unless this level has no mobbing, the terns mob every hunter not already routed: each is slow, pale, and wanders, choosing a random way at each tile's middle (a random starting way, then the first open one in the order up, left, down, right, never back).
- Mobbing lasts 6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0, 1 seconds on levels 1–18, and none from level 19 (none on level 17 either). For the last moments the hunters flash pale: 5 flashes, or 3 on the levels with one second, each flash 28 steps.
- Touching a mobbed hunter routs it: 200, 400, 800 and 1,600 points for the first to fourth routed on one feather. Play holds still for one second while the points show where the hunter was.
- Touching a hunter that is not mobbed (on the same tile) catches the puffin.

## Points and lives

- Eel 10, feather 50, routs as above.
- Treats appear below the den after the 70th and the 170th thing eaten on a level, for 9 seconds plus a random 0 to 59 steps, and score: herring 100 (level 1), crab 300 (2), mussel 500 (3–4), starfish 700 (5–6), urchin 1,000 (7–8), lobster 2,000 (9–10), pearl 3,000 (11–12), golden egg 5,000 (13 on). Their points show for two seconds.
- Three puffins to start; one extra at 10,000 points, once.

## Phases and timings

| Phase | Length | Then |
|---|---|---|
| Title screen | until start | a new game |
| Counting in, new game | 252 steps (the start tune) | play |
| Counting in, after a lost puffin or a new level | 120 steps | play |
| A hunter routed | 60 steps, all still | play |
| Puffin caught | 60 steps, all still | the fall |
| The fall | 96 steps | counting in, or game over with no puffins left |
| Burrow cleared | 60 steps still, then 120 steps of the turf flashing | an interlude, or the next level |
| Interlude (after levels 2, 5, 9, 13 and 17) | 360 steps | the next level |
| Game over | 180 steps | the title screen |

Pause (P or Esc) holds everything still during counting in and play.

## Quirks kept on purpose

- The four-tiles-left quirk when the puffin faces up (mink and skua).
- Hunters check for the puffin by tile, after the puffin moves and again after they move; a hunter and the puffin that swap tiles in one step pass through each other.
- The order of checks each step of play: treat and popup timers; the mobbing timer (or the scatter-and-hunt clock); the puffin moves; it eats; touches; the den lets a hunter out; the hunters move; touches again.
- Random numbers are drawn only for a mobbed hunter's way and for how long a treat stays, in the order those happen.

## The demo

On the title screen the game plays itself with a simple autopilot (`src/engine/autopilot.ts`) until its puffin is caught. It scores nothing.
