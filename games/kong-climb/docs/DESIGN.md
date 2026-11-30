# King Kong: design

What King Kong looks and sounds like, and why. The rules are in `docs/RULES.md`; where each part comes from is in `docs/PROVENANCE.md`.

## Pillars

1. **Plays like the arcade original.** The same kinds of stage in the same order, the same jump (fixed arc, no steering, a fatal drop), the same hammer, the same scoring values, the same bonus clock, three lives and an extra one, difficulty that climbs within a stage and from level to level.
2. **Looks and sounds like an arcade game of its time, and like nothing else in particular.** A portrait 224 × 256 screen scaled up in whole steps with hard pixels, chunky sprites in a fixed palette of 21 colours, a black background, square-wave music. Every character, layout, picture, tune and line of text is this game's own.
3. **A table worth climbing.** A shared high-score table, checked by replaying every game on the server.

## Identity

- **Title:** King Kong (the owner's choice, 2026-11-30). The folder and the address keep the game's first name, Kong Climb.
- **The climber:** a steeplejack in a yellow hard hat, green work jacket, navy trousers and brown boots. No cap, no moustache, no overalls.
- **The ape:** a silver-grey giant with a pale chest, a charcoal face, red eyes and a row of white teeth. He wears nothing: no tie, no lettering.
- **The captive:** a photographer with short dark hair, round glasses, a purple coat and a camera on a strap. The three things to pick up are the photographer's camera, satchel and scarf.
- **The hazards:** steel drums seen end-on, orange with brown rims and a turning spoke (blue ones are cyan; wild ones red); sparks, flickering balls of fire without faces; grey paint pails; cyan coil springs; a charcoal furnace with a glowing grate.
- **The hammer:** a wooden mallet with a tan head.

## Stages

All four layouts were designed for this game. Each keeps the original stage's mechanics and the kind of challenge, and lays them out differently.

| Stage | This game's layout |
|---|---|
| Girders (25 m) | Six sloped girders. The fourth is split, with an open drop in the middle that drums fall through. The ape stands at the left of the top girder with a pile of spare drums; the captive's perch is at the upper right. The furnace is at the low left end of the floor, so drums arriving on the floor roll the whole width of it, past the climber's start. Two hammers hang on the third and fifth girders. |
| Belts (50 m) | Five floors: a plain floor, a belt, a girder with the furnace in its middle (which splits it into two halves), a belt, two short belts side by side, and the top girder. The ape paces the top girder from end to end. The perch is above its left end. The two ladders up to the top girder are telescoping, at the far left and right. |
| Lifts (75 m) | The climber starts at the bottom right. A rising shaft and a sinking shaft stand in the middle, with small islands between and beside them. The route goes up the rising lift to a middle island, up its ladder, across onto the sinking lift, off onto the left-hand ledges and up three ladders to the perch at the top left. The ape sits on a ledge at the top right and sends springs left along it; they drop down beside the rising shaft. |
| Rivets (100 m) | A stepped pyramid: each floor is shorter than the one below. Each floor's two rivets sit further in as the pyramid narrows. Three ladders join the ground to the first floor, three the first to the second, three the second to the third, and two (at the far ends) the third to the top. The ape stands on the top floor, the captive on a small perch above him. |

## Screens

The screen is 224 × 256. Text uses the repository's own 5 × 7 capitals (shared with Hivestorm), 6 pixels to a character.

| Screen | Contents |
|---|---|
| Score line (every screen) | `1P` and the score at the top left, `BEST` and the best score beside it; on a stage, the lives as small hard hats, `LV` and the level, the height (`25M`), and at the top right a framed box headed `TIME` with the bonus. |
| Title (attract) | The name in large two-tone letters (yellow over orange, with a navy shadow), the ape climbing onto the top line of it, the climber and a rolling drum below; `PRESS SPACE TO PLAY` (on a phone `TAP JUMP TO PLAY`) blinking; `CLIMB THE GIRDERS` / `RESCUE THE PHOTOGRAPHER`; `ICELANDER.NET 2026`. |
| Demo (attract) | The girder stage played by the autopilot, with a `DEMO` box at the bottom, until the climber is lost or 30 seconds pass. |
| Table (attract, and after a game) | `TOP CLIMBERS`, then ten rows: number, score, name, level and height. A new entry flashes. |
| Points (attract) | `WHAT IT IS WORTH`: a picture and the points for jumping one, two or more drums, smashing a drum, smashing the rest, picking things up and pulling a rivet; `TIME LEFT IS ADDED`, `EXTRA CLIMBER AT 7000`. |
| Tower (between stages) | `KEEP CLIMBING!` and `LEVEL n` at the top; a scaffold tower with one girder floor for each stage of the level climbed so far, labelled 25M, 50M, 75M... on the left and with the stage's letter (G, B, L, R) on the right; the newest floor's label blinks; the ape stands on top of the tower and the climber climbs its side; `NEXT: 75 M` at the bottom. |
| Ready | The stage, with a framed box: `LEVEL n   25M` and a blinking `READY!`. |
| Play | The stage. Now and then the captive waves and calls `UP HERE!`. |
| Stage won | A heart between the climber and the captive; then the ape snatches the captive and leaps off the top of the screen while the climber shows `!?`. |
| Rivets won | The ape stamps, then falls upside down to the ground and lies dazed with stars round his head; the climber appears beside the captive on the perch, a heart, and a box: `YOU MADE IT!`. |
| Game over | A framed `GAME OVER`. |
| Name entry | `A NEW HIGH SCORE!`, the score, `SIGN THE TOWER:`, the name so far (up to 10 characters), a grid of letters, digits, `. - _ '`, `DEL` and `END`, `ARROWS TO PICK, JUMP TO TYPE`, and the seconds left (45). The keyboard can also type the name directly; Enter ends it. |
| Paused | The stage dimmed and a box: `PAUSED`, `P TO GO ON` (on a phone `TAP TO GO ON`). |

The game's own page around the canvas has on-screen controls on touch screens (a pad, Pause, Sound and a big JUMP button) and a line of help with the keys otherwise.

## Sound

Square and triangle voices and filtered noise, made with Web Audio; nothing is recorded or sampled.

- **Stage loops:** a bar of eight bass steps for each stage (each stage its own), with a high tick on the off-beats. When the bonus is low, the loop plays faster and shorter.
- **The hammer loop:** a fast four-note figure in place of the stage loop while the hammer lasts.
- **Jingles:** game start, the tower screen, stage won, rivets won (longer), a lost life (a falling run then a thump), game over, a new high score, the extra climber, taking the hammer, losing it.
- **Effects:** jump (a rising chirp), landing, footsteps, clearing a drum (a quick three-note rise), smashing (a noise burst over a falling tone), a pick-up, pulling a rivet, the ape's throw, a drum taking a ladder, a wild drum's bounce, the furnace's flare, a spark, a spring's hop, a belt reversing, the bonus warning.

All the melodies were written for this game; they are listed as note numbers in `src/client/audio.ts`.

## Distinctiveness

How this game's screens differ from the arcade original's, so that nobody would take a screenshot of one for the other.

| The original | King Kong |
|---|---|
| A title spelled out in big letters built from girder blocks, with a credit line underneath | The name in solid two-tone letters with a shadow, the ape climbing on them, no credit line on the title |
| A screen of stacked apes, one per stage, with a question about how high the player can get | A scaffold tower that grows one girder floor per stage, the ape on top, the climber on its side, with an encouragement in this game's own words |
| A brown ape in a necktie with initials; a capped, moustached carpenter in overalls; a captive in a pink dress | A silver-grey ape with nothing on; a steeplejack in a hard hat and work jacket; a photographer in a purple coat |
| Red girders with a hatched pattern; cyan ladders; wooden barrels; an oil drum with fire; fireballs with eyes | Steel-blue lattice girders; yellow and orange ladders; steel drums with a turning spoke; a charcoal furnace with a grate; faceless sparks |
| The girder stage: the ape at the top left, the captive at the top middle, the oil drum at the bottom left, unbroken girders | The ape at the top left on a girder of his own, the captive at the upper right, one girder split with a drop in its middle, the furnace at the far end of the floor from the start |
| The conveyor stage: the ape on a moving top belt, pies coming out of the ends, a fire in the middle | The ape walking the top girder and stamping at each end, pails, a furnace splitting the middle girder, telescoping ladders at the outer edges, the perch at one end |
| The elevator stage: start bottom left, captive top middle, springs dropping on the right | Start bottom right, the route crossing both shafts by islands, the perch at the top left, springs dropping beside the rising shaft |
| The rivet stage: a rectangle of floors with rivets near the walls | A stepped pyramid, rivets moving inward as it narrows |
| Speech bubble calling for help | `UP HERE!` |
| A score line with 1UP, HIGH SCORE and a framed bonus with the level | `1P`, `BEST`, hard-hat lives, `LV` and the height, and a box headed `TIME` |
| Three-letter initials picked from a letter grid with a registration timer | Names up to 10 characters, picked from a grid or typed, 45 seconds |

## Decision log

| Date | Decision | By |
|---|---|---|
| 2026-11-30 | Rename Kong Climb to King Kong, keeping the folder and the address | Owner |
| 2026-11-30 | Make it play and look much closer to the arcade original, with original material | Owner |
| 2026-11-30 | A shared, replay-checked high-score table like Hivestorm's, seeded with realistic entries | Owner |
| 2026-11-30 | Names on the table up to 10 characters (rather than three initials), so the shared table can hold handles and first names | Implementer |
| 2026-11-30 | Extra climber at 7000 (the original's factory setting) | Implementer |
