# Visitor

**Kind:** person in a role
**Evidence:** `games/lundey/worker/index.ts` (`default.fetch`: `/games/lundey/scores/` and `/games/lundey/api/scores` are answered before the sign-in is asked for; everything else needs a sign-in to icelander.net with the role `games:play`), `games/lundey/worker/config.ts` (`SCORES_PAGE`), `games/lundey/worker/scores-page.ts` (`scoresPage`)

## What they want from the system

- To see Gobble Gobble's best scores, who got them and how far they got, without signing in: [Gobble Gobble's Worker use cases](../games/lundey/worker/.dev/use-case.json), `read-the-table`; [journeys](../games/lundey/.dev/user-journey.json), `read-the-table`.

## How they reach it

A web browser at icelander.net/games/lundey/scores/, from the game's HIGH SCORES link or a link someone shared. The code knows nothing about them: the page is the same for everyone and asks for no cookie.

## Not to be confused with

The [Player](player.md), who is signed in to icelander.net with `games:play`, plays the game and signs the table. A player who opens the scores page is a visitor to it, and the Worker does not tell them apart there; a visitor who follows the page's link to play is sent to sign in first.
