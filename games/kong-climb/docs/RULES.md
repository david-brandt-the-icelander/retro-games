# King Kong: rules

The behaviour spec for King Kong, written in this game's own words. It describes what the game does: every rule, timing and number. It quotes no text and no code from the 1981 arcade game it follows, and it gives no positions from that game's screens: the stage layouts are this game's own (`docs/DESIGN.md`, "Stages"). Every number below is in `src/engine/rules.ts`; the stage data is in `src/engine/levels.ts`.

The rules, the stage types, the stage order, the timings and the scoring values follow the original arcade game as closely as they are known. Where an exact figure of the original isn't known, the number here is this game's own choice, and the section says so.

## Time and space

- The game runs at 60 steps a second. A *frame* is one step.
- The screen is 224 pixels wide and 256 high, in portrait. y grows downward. A thing's position is where its feet are, at the middle of its width.
- The top 22 pixels hold the score line; the stages fill the rest.

## A game

1. A game starts with 3 climbers (lives), a score of 0, on level 1, at the first stage of that level.
2. Each stage starts with the tower screen (170 frames), then the stage shown still with a READY notice (100 frames), then play.
3. A lost life shows the climber's fall or collapse (160 frames). With lives left, the same stage starts again from scratch (straight to READY, without the tower screen): everything on it is put back, the bonus starts again, the ape's first throw is again the dropped drum.
4. Winning a stage adds what is left of its bonus to the score and plays the stage's ending (230 frames; 420 for the rivet stage), then the tower screen for the next stage.
5. When the last life is lost, the game is over.
6. One extra climber is given when the score first reaches 7000. Only one.

### The stages of each level

A level is a climb up several stages, always ending with the rivet stage:

| Level | Stages, in order |
|---|---|
| 1 | girders, rivets |
| 2 | girders, lifts, rivets |
| 3 | girders, belts, lifts, rivets |
| 4 | girders, belts, girders, lifts, rivets |
| 5 and later | girders, belts, girders, lifts, girders, rivets |

Each stage stands for a height: girders 25 m, belts 50 m, lifts 75 m, rivets 100 m. Clearing the rivet stage moves the game to the next level. Levels go on without end.

### Difficulty

Difficulty runs from 1 to 5. On a stage it starts at the level number (at most 5) and goes up by one every 2400 frames (40 seconds) spent on that stage, to at most 5. It starts again from the level number when a life is lost. Difficulty sets the ape's throwing rate, the drums' speed and their taste for ladders, the wild drums, the number and speed of sparks, the belts' speed and pail rate, and the springs' rate and speed (below).

### The bonus

- A stage's bonus starts at 4000 + 1000 × level, at most 8000 (5000, 6000, 7000, then 8000).
- It goes down by 100 every 126 − 12 × (level − 1) frames, but never faster than every 78 frames. It counts only in play.
- At 1000 it starts to flash and the music hurries.
- When it reaches 0, the climber dies.
- Winning a stage adds the bonus to the score.

## The climber

### Walking and climbing

- Walks 0.8 pixels a frame along a platform, following its slope.
- On a belt, the belt's push is added (below).
- Cannot leave the screen: x stays between 6 and 218.
- Cannot walk into the furnace: it stops 12 pixels either side of the furnace's centre.
- Walking off a platform's end, into a rivet gap, or off a lift starts a fall. A fall drifts sideways at half the walking speed in the direction the climber was walking.
- **Ladders.** Standing within 3 pixels of a ladder's x and pressing up at its foot, or down at its head, puts the climber on it, centred. On a ladder the climber moves 0.55 pixels a frame up or down and can do nothing else. Reaching either end puts them on that platform.
- **Broken ladders** have a gap. From the foot, the climber can go up only 10 pixels and must come back down. They cannot be entered from the top.
- **Telescoping ladders** (belt stage) fold their upper part down and up again (below). The climber can step off at the head only while the ladder is all the way out; while it is folded they can climb only as far as its folded head, and a ladder folding under them pushes them down with it. They can be entered from the top only while all the way out.

### Jumping

- Jumping is possible only while standing (not on a ladder, not with the hammer).
- A jump starts upward at 1.7 pixels a frame; gravity adds 0.1 pixels a frame each frame. The arc rises about 14 pixels and lasts about 34 frames.
- The direction held when the jump starts (left, right or none) carries the climber 0.8 pixels a frame sideways for the whole jump. It cannot be changed in the air.
- Hitting the side of the screen in the air turns the climber round: the sideways drift reverses.
- The climber lands on the first platform surface they cross while coming down (a lift included; a rivet gap not).
- **A fall is fatal** when the distance from the highest point of the jump or fall to the landing is more than 24 pixels. Dropping one floor down is always fatal; jumping and landing on the same girder never is.
- Falling below the bottom of the screen is fatal.

### Jump points

While in the air, every drum, pail or spark that passes under the climber's feet (within 5 pixels sideways, between 9 and 40 pixels below the feet) is counted once. On landing safely, the count scores:

| Cleared in one jump | Points |
|---|---|
| 1 | 100 |
| 2 | 300 |
| 3 or more | 800 |

### What kills

The climber's body is a box 6 pixels wide and 12 high above the feet. Touching any of these is fatal: a drum or pail, a spark, a spring, the ape, or the furnace's flames once it is lit. So are a fatal fall, being carried to the top of a lift shaft, and the bonus running out.

## The hammer

- Hammers hang 22 pixels above their platform. The climber takes one by touching it, which in practice means jumping up into it from below. A climber already holding a hammer, or on a ladder, can't take another.
- A hammer lasts 600 frames (10 seconds). It flashes for its last 150 frames.
- With the hammer the climber can walk but can neither jump nor climb.
- The hammer goes up and down by itself, 9 frames up and 9 frames down. Raised, it strikes a box above the climber's head; lowered, a box in front of the climber at ground level. Whatever it strikes is smashed:

| Smashed | Points |
|---|---|
| A plain drum | 300 |
| A blue or wild drum, a pail, a spark | 300, 500 or 800, picked at random |

- A lost life takes the hammer away. The lift stage has no hammers.

## Things to pick up

Each stage has three things the captive dropped: a camera, a satchel and a scarf. Walking into one picks it up for 300 points on level 1, 500 on level 2 and 800 from level 3.

## The stages

### Girders (25 m)

- Sloped girders, one of them split in two with a drop between its halves; ladders whole and broken; the ape on a girder near the top; the captive on a perch above it. Reaching the perch wins.
- **The ape's throws.** The ape waits, lifts a drum over his head (26 frames), shoves it (16 frames) and waits again. The wait after a throw is 150 − 22 × difficulty frames plus a random 0 to 39.
- The first throw of each life is **dropped** straight down from the ape: it falls through every girder to the floor, then rolls into the furnace.
- Every other throw is, in this order of checks: a **wild** drum with chance 0.06 × (difficulty − 1), otherwise a **blue** drum one time in 6, otherwise a plain drum.
- **Rolling.** A drum rolls downhill along its girder at 0.85 + 0.1 × difficulty pixels a frame. Off a girder's end it falls (drifting 0.6 pixels a frame outward) and lands on the girder below, then rolls downhill on that one.
- **Ladders.** When a rolling drum passes the head of a ladder (broken ones too), it takes it with chance 0.15 + 0.05 × difficulty, plus 0.25 when the climber is below the drum and within 48 pixels of that ladder. Each ladder is considered once per pass. A drum goes down a ladder at 0.8 pixels a frame, then rolls on from its foot.
- **Wild drums** bounce down across the girders, steering toward the climber's side: each girder they meet bounces them up once (they then fall through it), until they reach the floor and roll.
- **The furnace** stands at the low end of the floor. A drum that rolls into it is gone, and the furnace flares. The first drum to arrive lights it. When it is lit for the first time, and whenever a blue, wild or dropped drum goes in, a spark jumps out if there are fewer than the most sparks allowed.

### Belts (50 m)

- Girders and conveyor belts; a furnace stands in the middle of one girder and is lit from the start; the ape paces the top girder; the captive is on a perch above one end of it. Reaching the perch wins.
- **Belts** run at 0.4 + 0.05 × difficulty pixels a frame. They carry the climber, the pails and the sparks on them. Each belt reverses after 360 plus a random 0 to 299 frames, and again after a new wait.
- **Pails** appear at the upstream end of each belt, one every 2g to 4g frames for that belt, where g = 130 − 14 × difficulty. They ride the belt and drop into a chute at its far end.
- **Telescoping ladders** run a cycle: out 240 frames, folding 30, folded 120, unfolding 30. The two of them run 120 frames apart.
- **The ape** walks his girder at 0.45 pixels a frame between two turning points, and stamps for 50 frames at each end.
- **Sparks** come out of the furnace: one every 420 − 30 × difficulty frames while there are fewer than the most allowed.

### Lifts (75 m)

- Islands over two lift shafts, one rising and one sinking; the ape on a ledge at the top sends springs along it; the captive is on a perch at the top on the far side. Reaching the perch wins.
- **Lifts** move 0.5 pixels a frame, 52 pixels apart, and come round again at the other end of the shaft. A climber carried by a rising lift to 76 pixels from the top of the screen is crushed. A sinking lift reaching the bottom of its shaft drops whoever is on it.
- **Springs**: the ape lifts one (16 frames), lets it go (12 frames), and waits 140 − 14 × difficulty plus a random 0 to 39 frames. A spring hops along the ledge at 0.9 + 0.08 × difficulty pixels a frame, bouncing up at 1.8 pixels a frame each time it lands, and at the ledge's end drops straight down off the screen. Springs can't be smashed and score nothing.
- Two sparks start on the islands; no more appear. No hammers.

### Rivets (100 m)

- A stepped pyramid of four floors above the ground, each held by two rivets; the ape stands on the top floor; the captive is on a perch out of reach above him.
- **Rivets.** Walking over a rivet pulls it out for 100 points and leaves an 8-pixel gap in the floor. The gap is safe while the climber is still standing in it; walking back into it later is a fall. The climber can jump over a gap. Sparks turn round at gaps.
- Pulling all eight rivets wins: the ape's floor gives way and he falls to the ground; the climber meets the captive on the perch; then the next level begins.
- Two sparks start on the floors. More appear at either end of the ground, one every 420 − 30 × difficulty frames while there are fewer than the most allowed.

## Sparks

- At most min(5, 1 + difficulty) sparks at once.
- A spark moves 0.3 + 0.05 × difficulty pixels a frame along its platform (plus a belt's push), turning at platform ends, gaps and the furnace.
- Every 30 to 79 frames (random) it picks a direction: toward the climber with chance 0.4 + 0.08 × difficulty, otherwise left or right at random.
- When it passes a whole ladder that is all the way out, it may take it: up from the foot with chance 0.5 if the climber is above, else 0.12; down from the head with chance 0.05 if the climber is above, else 0.4. It climbs at 0.45 pixels a frame. After passing a ladder it ignores it until it is 8 pixels away.
- A spark leaving the furnace jumps out in an arc before it starts walking.

## Randomness

Every random choice comes from one seeded generator (mulberry32), drawn in the order the steps happen in a frame: lifts, belts, ladders, the climber, the ape (throw kind, then the wait; pails; new sparks), drums (ladder choices), sparks, springs, the hammer (smash points), pick-ups, hits, the bonus, the goal. The same seed and the same controls always give the same game, which is what lets the high-score server replay a game exactly.

## Quirks

- **Input.** Five buttons: left, right, up, down, jump. A jump starts only on the frame jump goes from released to pressed; holding it does nothing more. Left and right together cancel. Up and down are read only standing at a ladder or on one. Inputs are ignored outside play (the tower screen, READY, a lost life, an ending, game over).
- **The order of checks in a frame of play:** lifts move (and may crush or drop the climber), belts turn, ladders fold, the climber moves (walk, climb or fly; the hammer's time counts down), the ape acts, drums and pails move, sparks move, springs move, the hammer strikes, pick-ups, hits, the bonus, the goal. So a hazard smashed this frame can't also kill, and a stage won in the same frame as a fatal touch is lost.
- **Jump points are paid on landing,** after the fall check: a fatal landing scores nothing.
- **Winning clears the stage:** drums, sparks and springs vanish when the bonus is added.
- **The bonus** steps on the frame its counter reaches the tick length, counting from the start of play.

## Messages

Purposes only; the text the game shows is in `docs/DESIGN.md`, "Screens".

| When | Purpose | At most |
|---|---|---|
| Between stages | Encourage the climb; say the level and the next stage's height | 28 columns a line, 3 lines |
| Before play | Say the level and height, and that play is about to start | 2 lines |
| During play, now and then | The captive calls the climber up | 8 columns |
| A stage won | A short surprised reaction as the ape carries the captive off | 2 characters |
| The rivet stage won | Congratulate the climber | 1 line |
| No lives left | The game has ended | 1 line |
| A score makes the table | Say so and ask for a name of up to 10 characters | 4 lines |
