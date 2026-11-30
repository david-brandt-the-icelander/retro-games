// A whole game as its controls, and the replay the high-score server runs to score it.
//
// Each step's Input packs into five bits; runs of the same input are stored as [bits, count] pairs, so a long game
// stays small. The browser records from the step the player pressed start until the step the game ended; the server
// replays those steps from the seed it issued and records the score the replay reaches, never a score sent by the
// browser.
import { Game, Input } from "./game";
import { Dir } from "./rules";

const START = 8, PAUSE = 16;

/** Bits 0–2: no way (0) or a way plus one; bit 3: start; bit 4: pause. */
export const toBits = (i: Input): number => (i.dir + 1) | (i.start ? START : 0) | (i.pause ? PAUSE : 0);
export const fromBits = (b: number): Input => ({ dir: ((b & 7) - 1) as Dir | -1, start: !!(b & START), pause: !!(b & PAUSE) });

/** Two hours at 60 steps a second; a longer game is not accepted. */
export const MAX_STEPS = 2 * 60 * 60 * 60;
/** The most [bits, count] pairs a game may send. */
export const MAX_RUNS = 200_000;

/** Records a game's controls as runs. */
export class Recorder {
  runs: number[] = [];
  steps = 0;
  push(input: Input): void {
    const bits = toBits(input);
    const n = this.runs.length;
    if (n > 0 && this.runs[n - 2] === bits) this.runs[n - 1]++;
    else this.runs.push(bits, 1);
    this.steps++;
  }
}

export interface ReplayResult { score: number; level: number; steps: number }

/**
 * Plays a recorded game again from its seed. Returns null unless the runs start a game on their first step and end
 * it (game over) on their last: no more, no less.
 */
export function replay(seed: number, runs: unknown): ReplayResult | null {
  if (!Array.isArray(runs) || runs.length === 0 || runs.length % 2 !== 0 || runs.length > MAX_RUNS * 2) return null;
  let total = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const bits = runs[i], count = runs[i + 1];
    if (!Number.isInteger(bits) || bits < 0 || bits > 31 || (bits & 7) > 4 || !Number.isInteger(count) || count < 1) return null;
    total += count;
    if (total > MAX_STEPS) return null;
  }
  const game = new Game(seed >>> 0);
  let steps = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const input = fromBits(runs[i]);
    for (let k = 0; k < runs[i + 1]; k++) {
      if (game.phase === "over") return null; // controls left over after the game ended
      const wasAttract = game.phase === "attract";
      game.step(input);
      if (steps === 0 && !(wasAttract && game.phase === "ready")) return null; // must start a game at once
      steps++;
    }
  }
  if (game.phase !== "over") return null; // the game never ended
  return { score: game.score, level: game.level, steps };
}
