# Provenance

Remake of: the 1981 arcade climbing game by Nintendo (designed by Shigeru Miyamoto), the one in which a carpenter climbs a building site to rescue a captive from a gorilla. King Kong is an independent remake, not affiliated with or endorsed by the original's rights holders.

**Reference material used:** none was downloaded or kept. The rules, timings and scoring values in `docs/RULES.md` come from general knowledge of how the original plays. The overlap check below compares this folder against the original's on-screen text, written out from memory into a scratch file outside the repository; it was never committed.

**How it was made (2026-11-30).** The earlier Kong Climb (in this folder since its first version) already drew everything itself. For this rebuild, the behaviour spec (`docs/RULES.md`) and the design (`docs/DESIGN.md`) were written first; the engine, the art, the sound and the screens were then written from those documents, not from any copy of the original. The roles were kept apart by order rather than by separate agents: the spec was finished before any code was written, and no part of the original (code, graphics, sound, screen captures) was looked at while designing or coding.

Verdicts: **keep** (functional, not protected) · **replace** (copied expression) · **decide** (needs the owner).

| # | Item | File(s) | Origin | Category | Verdict | Action taken |
|---|------|---------|--------|----------|---------|--------------|
| 1 | Stage types and their mechanics: sloped girders and rolling drums, ladders whole and broken, conveyor belts, lifts, rivets | `src/engine/game.ts` | the original's rules, own code | code | keep | Written from `docs/RULES.md` |
| 2 | Stage order per level, bonus values and countdown, scoring values (100/300/800 for jumps, 300 and 300–800 for smashes, 300/500/800 for pick-ups, 100 a rivet), lives, extra life at 7000, hammer time | `src/engine/rules.ts` | the original's rules (numbers) | data | keep | Restated in this game's own structure and names |
| 3 | Timings not known exactly (difficulty steps, throw gaps, speeds, chances) | `src/engine/rules.ts` | own choices tuned to the original's feel | data | keep | Marked as own choices in `docs/RULES.md` |
| 4 | Stage layouts | `src/engine/levels.ts` | own designs | level | keep | Designed away from the original's screens: `docs/DESIGN.md`, "Stages" and "Distinctiveness" |
| 5 | Characters: the climber, the ape, the captive | `src/client/art.ts` | own designs | art | keep | A steeplejack, a silver-grey ape without clothes, a photographer; drawn as new pixel maps |
| 6 | Hazards, tools, pick-ups, scenery | `src/client/art.ts`, `src/client/render.ts` | own designs | art | keep | Steel drums, sparks, pails, springs, a mallet, camera/satchel/scarf, a furnace, steel lattice girders |
| 7 | Font | `src/client/art.ts` | the repository's own 5 × 7 font (also in Hivestorm) | art | keep | Not the original's |
| 8 | Music and sound effects | `src/client/audio.ts` | own compositions | audio | keep | New melodies and synthesized effects |
| 9 | Screen text | `src/client/render.ts`, `src/client/main.ts` | own wording | text | keep | Written to the purposes in `docs/RULES.md`, "Messages"; overlap check clean |
| 10 | The between-stage screen | `src/client/render.ts` | own design | art, text | keep | A growing scaffold tower and new wording instead of the original's stacked apes and question |
| 11 | Title screen | `src/client/render.ts` | own design | branding | keep | No logo, credit line or layout of the original |
| 12 | Names of the original's characters, the original's title and maker | everywhere | — | branding | replace | None appears in the game or its card; the card's `original` field names the game it follows, as the other remakes' cards do |
| 13 | The title "King Kong" | page, README, card | the owner's choice | branding | decide | See open decisions |
| 14 | The earlier Kong Climb's code | `src/` | own work | code | replace | Rewritten for the closer rules; kept only the seeded generator and the Worker's sign-in handling |

## Overlap check

```
overlap: 0 original strings, 0 shared 5-word passages, 2 name hits in 2 files (reference: 8 strings, 43 n-grams)
```

Run on 2026-11-30 from the repository root with `python3 -I -B .claude/skills/clean-room-rebuild/scripts/overlap.py <reference> games/kong-climb --names <the original's title words, its characters' names and its maker>`, the reference being the original's on-screen text (title and credit lines, the score line's labels, the between-stage question, the captive's call, the coin and player prompts, the name registration screen).

Accepted leftovers: both name hits are the maker's name in a factual credit line (the top of this file and the README's Credits), as the clean-room skill recommends; neither is branding. Two generic words the original's screens also show are used here: `GAME OVER` and `TOP` (in `TOP CLIMBERS`); both are common arcade vocabulary.

## Open decisions

- [x] **Title.** Kept as "King Kong" (the owner's decision, 2026-11-30), accepting the risk below. "King Kong" is the owner's choice. It is also the name of the 1933 film character and a registered trademark of its current owners, separate from the arcade game's rights; using it as a game's title carries some trademark risk. Alternatives if that risk is unwelcome: *Kong Climb* (the old name), *Girder King*, *Steeplejack*.
- [ ] **Ask the rights holder for permission?** Not needed for rules and mechanics; worth it only if the game were ever sold.

This reduces the legal risk but is not legal advice.
