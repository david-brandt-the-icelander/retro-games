# Provenance

Gobble Gobble is inspired by *Pac-Man* (1980), designed by Toru Iwatani at Namco and released as an arcade game (published in North America by Midway). It is an independent game, not affiliated with or endorsed by the original's rights holders.

It began as Lundey, an original maze chase made for this repository (2026-11-27). On 2026-11-30 the owner asked for it to play and look much closer to the arcade original and to be called Gobble Gobble, with every protected element made new. This file records where each part of the game comes from.

Reference material used (kept outside this repository, never committed): public descriptions of how the original plays (its rules, speeds, timers and how each of its pursuers chooses where to go), as written up by players and historians. No ROM, sprite sheet, screenshot, sound recording or code of the original was copied or opened while writing the game. A list of the original's own on-screen words, kept in scratch storage, was used only as the reference for the overlap check below.

Verdicts: **keep** (functional, not protected) · **replace** (would copy expression; made new) · **decide** (the owner's call).

| # | Item | File(s) | Origin | Category | Verdict | Action taken |
|---|------|---------|--------|----------|---------|--------------|
| 1 | Rules, speeds, timers, scatter-and-hunt schedule, den release counts, fright times, scoring, extra life at 10,000, treat timing | src/engine/rules.ts, game.ts; docs/RULES.md | the original's documented behaviour, restated | rules, data | keep | Written in our own structure and names (levels as a table of named fields; no original data layout) |
| 2 | How each pursuer aims (straight at the player; ahead of it, with the facing-up quirk; doubled from a partner; shy when close) | src/engine/game.ts `target` | the original's documented behaviour | rules | keep | Our own code and names; the creatures doing it are new |
| 3 | The maze | src/engine/maze.ts | own work, 2026-11-30 | level | replace | A new hand-made burrow: different passages, two tunnel rows (the original has one), feathers away from the corners, the puffin starting under the den on a full-width tunnel row. Checked by test (mirrored, no dead ends, one tile wide) |
| 4 | Player character | src/ui/art.ts `PUFFIN` | own work | art | replace | A side-on Atlantic puffin, black and white with an orange beak and feet; not a round wedge-mouthed shape |
| 5 | Pursuers | src/ui/art.ts `HUNTERS` | own work (names from Lundey) | art, names | replace | A fox, a mink, a skua and a raven, side on, in orange, violet, tan and blue-black, with Icelandic names (Refur, Minkur, Skúmur, Hrafn); no ghost shapes, none of the original's colour-and-name set |
| 6 | Frightened and eaten looks | src/ui/art.ts `TERN`, `DUST`; render.ts | own work | art | replace | Mobbed hunters turn pale mint with an arctic tern hovering over them; routed ones are a cloud of dust running home (not floating eyes) |
| 7 | Dots, power-ups, bonus items | src/ui/art.ts | own work | art, names | replace | Sand eels (silver squiggles), tern feathers, and eight sea treats (herring, crab, mussel, starfish, urchin, lobster, pearl, golden egg) at the original's values |
| 8 | Board look | src/ui/render.ts `paintTurf` | own work | art | replace | Solid green turf blocks with bright edges on a night sea; the original's blue outlined walls are not used |
| 9 | Font | src/ui/font.ts | own work: a bold version of Hivestorm's 5 × 7 font (this repository), G redrawn | font | replace | No ROM or original font |
| 10 | Title screen and attract mode | src/ui/render.ts `title`, `tableScreen` | own work | branding, text | replace | Two-line "GOBBLE GOBBLE" logo, a waddling puffin eating a row of eels, the cast introduced by name and by how each hunts, the points in one row, the extra-life line; then a demo, then the shared table. Not the original's character-and-nickname roster or its credit line |
| 11 | Screen text | src/ui/render.ts | own work | text | replace | "GET SET!", "GAME OVER", "PAUSED", "BEST PUFFINS", "WHAT A GOBBLE!", "SIGN THE TABLE"… written for this game. "1UP" and "HIGH SCORE" kept as generic arcade labels (see the overlap check) |
| 12 | Intermissions | src/ui/render.ts `interlude` | own work | story, art | replace | Three new scenes: the puffin brings supper to its puffling; the skua dives after the puffin and hits the turf; a wave washes over the raven. None of the original's three stories |
| 13 | Music and sound effects | src/ui/sound.ts | own work | audio | replace | New tunes (a shanty-like start tune, a reel for the interludes, short fanfares) and effects (a two-note gulp, a falling warble, a tern-cry and sea-pulse background) made with Web Audio; no recordings |
| 14 | Name and branding | public/index.html, README.md, render.ts | owner's choice, 2026-11-30 | branding | keep | "Gobble Gobble"; the original's title and logo are not used in the game |
| 15 | Code | src/, worker/ | own work | code | keep | Written from docs/RULES.md; never ported from the original's program |
| 16 | High-score table | worker/, src/scores.ts | own work, modelled on this repository's Hivestorm | code | keep | — |
| 17 | First rows of the table | worker/migrations/0002-first-rows.sql | made up at the owner's request (2026-11-30) | data | keep | Fourteen names and scores reachable under these rules; the owner asked that they not be marked as examples |

## Distinctiveness

| The original's recognisable screen | How Gobble Gobble differs |
|---|---|
| Play field: blue double-outlined walls on black, small square dots, flashing large dots in the four corners, one tunnel row at mid height | Solid green turf blocks with a bright edge, silver eel squiggles, white feathers set in from the corners, two tunnel rows at a third and two-thirds height |
| A round yellow hero with a chomping wedge mouth | A side-on puffin that waddles and opens its beak |
| Four ghost-shaped pursuers whose eyes look where they go; dark blue when frightened; floating eyes when eaten | Four animals drawn side on; mint with a tern overhead when mobbed; a dust cloud when routed |
| Attract roster listing each pursuer with a nickname and quoted name | A cast list with each animal's way of hunting; a large two-line logo above; a walking puffin |
| Intermissions about a pursuer chasing the hero, a torn costume and a patched one | Supper for a puffling, a skua's crash landing, a raven caught by a wave |

## Overlap check

Run from the repository root, against the original's on-screen words (a scratch file, outside the repository), on 2026-11-30:

```
python3 -I -B .claude/skills/clean-room-rebuild/scripts/overlap.py <original-screen-text.txt> games/lundey --names Blinky Pinky Inky Clyde Pac-Man PacMan Namco Midway Puckman Shadow Speedy Bashful Pokey
overlap: 0 original strings, 0 shared 5-word passages, 17 name hits in 2 files (reference: 6 strings, 44 n-grams)
```

Every name hit is in the README's credit line (line 7) or in this file (line 3, the credit; the command above, which lists the names; and the open decision that names the rights holder). They name the original on purpose. There are none in `src/`, `public/`, `worker/` or `test/`.

`test/art.test.ts` keeps a list of SHA-256 hashes of the original's title, cast and maker, and fails if any of them appears in `src/`, `public/` or `worker/`; it is shown to catch a planted name.

Accepted leftovers:

- "1UP" and "HIGH SCORE": the generic score labels of arcade games of the period, which the owner asked for. Single words, in this game's own font and layout.
- "GAME OVER": generic.

## Open decisions

- [ ] Whether to ask the original's rights holder (Bandai Namco) for permission. Not needed for a game that copies none of the original's expression; the owner's call if the game is ever sold.
- [x] Title: Gobble Gobble (the owner, 2026-11-30).
- [x] Names: the fox, mink, skua and raven keep their Lundey names (Refur, Minkur, Skúmur, Hrafn).

This reduces legal risk but is not legal advice.
