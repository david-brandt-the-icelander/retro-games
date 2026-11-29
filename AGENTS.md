# Agent instructions

Seventeen browser games, each its own npm project under `games/<slug>/` (Samosa lives in `games/dictator/`, Gambit in `games/chess/`, Neon Snake in `games/snake/`). Double Cross (`games/double-cross/`) is a Godot client in `godot/` whose Worker only serves the build behind the sign-in; its online matches go through the games hub's relay, with the host's browser deciding the match. Four have a pure engine in `src/engine/`, a page in `src/main.ts`, a Cloudflare Worker in `worker/` for the replay-checked high-score table, and tests in `test/`; Gambit is a Godot client in `godot/` with its own Worker in `worker/` for sign-in, games and history; Hedgerow is a single-player Godot client in `godot/` whose Worker in `worker/` only serves it behind the sign-in (`npm run test:godot` plays a whole game computer against computer); Thrustbound is a single-player Godot arcade game in `godot/` whose Worker in `worker/` likewise only serves it behind the sign-in (`npm run test:godot` plays through it headless); Neon Snake is the same kind of single-player Godot client (`npm run test:godot` checks its rules headless); Swarmhold is another (`npm run test:godot` plays three levels through headless), and so is Inkwell Academy (`games/inkwell-academy/`; `npm run test:godot` checks its rules headless, and `tools/` regenerates its art and sound). Deep Claim (`games/deep-claim/`) is a single-player Godot client whose Worker only serves it behind the sign-in; Iron Haze is a single-player Godot RTS in `godot/` (web and desktop exports) whose Worker serves it only to holders of the invite-only role `games:iron-haze` (`npm run test:godot` runs its headless self-test); Twelve Banners (`games/twelve-banners/`, under construction) is a Godot 4X strategy game served the same way to holders of `games:twelve-banners`, whose desktop builds play online over ENet in host-authoritative lockstep (`npm run test:godot` checks the rules and that host and client stay identical); Hand of the Isle (`games/hand-of-the-isle/`) is a single-player Godot god game served the same way, as a web build only, to holders of `games:hand-of-the-isle` (`npm run test:godot` runs its headless self-test, a whole match included). Dulmál (`games/dulmal/`) is an Icelandic team word game for phones, served at icelander.net/games/dulmal to holders of the invite-only role `games:dulmal`: one Durable Object per room is the game's single source of truth and sends the hidden key only to clue-givers. Lundey (`games/lundey/`) is an original single-player maze chase in TypeScript, drawn on a canvas, with a pure engine in `src/engine/` whose mazes are dug from a seed; its Worker only serves it to holders of the role `games:play` (every player), and it keeps its best score on the device. Laumufarþegi (`games/laumufarthegi/`) is an online party word game with a Durable Object per room in its own Worker; unlike the other games, anyone with a room's link may play without signing in; only starting a room needs the sign-in, with the invite-only role `games:laumufarthegi` (`HOST_SIGN_IN`, `HOST_ROLE`). Its topics come from `games/word-lists/`, which holds Icelandic word lists for party games and is not a game itself (no `package.json`). Kong Climb (`games/kong-climb/`) is a recreation of a 1981 arcade climber: a pure engine in `src/engine/`, a canvas page in `src/client/` and a Worker with no state, served at icelander.net/games/recreations/arcade/kong-climb to holders of the invite-only role `games:recreations`. Its art, sounds and stage layouts are its own; only the rules are the original's. Work inside one game's folder: run `npm install` and `npm test` there. Each game's `README.md` says what its files do and how it deploys. Never deploy, or run `wrangler` against the remote databases, unless the owner asks. Merging to `main` deploys nothing: no workflow deploys, and the owner deploys each game from their own machine with `npm run deploy` in its folder. Every change reaches `main` through a pull request: `main` requires the "Database migration" check, so GitHub refuses a direct push to it. Work on a branch, push the branch, and open a pull request.

The games' engines must stay deterministic: the server replays every submitted game. Use only `+ − × ÷` and `Math.sqrt` in engine code, and draw random numbers only through the engine's own seeded generator.

`.claude/skills/` holds the skills for making clean-room remakes (`create-retro-game`, `clean-room-rebuild`, `zx-spectrum-clean-room`). Use them when making or auditing a game.

## Database migrations

Read [`docs/database-migrations.md`](docs/database-migrations.md) before changing a game's database. A game's `worker/schema.sql` describes a fresh database; the live one changes only through files in its `worker/migrations/`. A pull request that changes either fails its "Database migration" check until production's database has been migrated and the pull request's description says so. No gate runs again before a deploy.

## Architecture diagrams and knowledge files

Each folder documents itself in a `.dev/` directory next to its code, as JSON following the skills in `Meta/Agents/Skills/` and the knowledge catalogue in `Meta/Agents/Knowledge/` (human-assisted software development). Read a folder's `.dev` files before changing it. `populate-dev` decides what a folder needs; the diagrams are:

- `describe-component-diagram`: the folder is a cohesive capability, adapter, boundary or subsystem (a game, its `src`, `src/engine`, `src/ui`, `src/zx`, `worker`, or Gambit's `godot`, `godot/scripts`, `godot/chess`, `bridge`, `shared`).
- `describe-class-diagram`: the folder itself declares more than one class.
- `describe-state-diagram`: the folder implements a state machine. One `<Identifier>.state-diagram.json` per machine, named after the class or type it belongs to.
- `describe-deployment-diagram`: the folder holds something independently deployable (each game, with its `wrangler.jsonc`).

What a folder does, offers and exposes goes in its use cases, user journeys, capabilities, features and operations (`describe-use-case`, `describe-user-journey`, `describe-capability`, `describe-feature`, `describe-operation`). What it intends, promises and needs (requirements, backlog items, decisions, blockers, contracts, verification, delivery, configuration, runbooks, limitations and the rest) goes in knowledge files, written with `describe-knowledge`. Wanted work is a `backlog` item in the folder that will own it, and a question only the owner can answer is a `decisions` record with `status: open`.

Every actor a use case, journey or diagram names has a file in `Actors/` at the repository root, written with `describe-actor` and linked from whatever names it; delete an actor nothing links to. Update the `.dev` files and actors in the same commit as the code they describe, and delete one that stops applying. Before finishing, run both validators from the repository root, with the `jsonschema` package installed:

```bash
python3 Meta/Agents/Skills/validate_diagrams.py
python3 Meta/Agents/Knowledge/validate_knowledge.py
```

The skills and the catalogue come from <https://github.com/david-brandt-the-icelander/human-assisted-software-development> (`Agents/Skills` and `Agents/Knowledge`). Change them there and copy them here, so there is one version. `Meta/Agents/Skills/knowledge-driven-development` is the exception: LodeStar still uses it.

## LodeStar

`games/lodestar/` is a clean-room remake made with `create-retro-game`. Implementers read only its `docs/` and the knowledge documents beside its code; only the spec-and-verify role reads the private baseline. Its source is layered as `docs/DESIGN.md` § Project layout describes (use cases → features → capabilities in the `lodestar-core` crate, infrastructure and hosting around them, presentation in Godot), and dependencies point inward only. The sim is deterministic: `f64` with `+ − × ÷` and `sqrt`, plus only the functions `docs/RULES.md` names, and random numbers only from its own seeded generator. Run `cargo test` in `games/lodestar/` before finishing.

LodeStar's feature, use-case and journey documents follow knowledge-driven development: <https://github.com/david-brandt-the-icelander/knowledge-driven-development>, using the `knowledge-driven-development` skill.

- Before changing anything in LodeStar, read the documents beside the code that describe it, and `docs/RULES.md` for exact mechanics. They are your primary guidance, ahead of the prompt, the chat history or any ticket.
- Move the mark in the same commit as the code: what you ship turns its ⚠️ into ✅.
- Write ✅ only after reading the code and seeing its tests pass.
- When a fix has to wait, record the defect as a ❌ in the document that owns the behavior.
- Never write `TODO`, `FIXME`, `HACK` or `XXX`. Write a ⚠️ or ❌ in the owning document instead.

## Sign-in

Every game's Worker checks icelander.net's sign-in (the games are part of the site) with the shared library in `vendor/icelander-auth/`. It is a copy of `packages/icelander-auth/` in the icelander.net repository, and `vendor/icelander-auth/STAMP.json` records each file's hash: change it there and copy it with that repository's `packages/icelander-auth/sync.sh`, never here.
