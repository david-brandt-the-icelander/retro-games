// A whole game as its inputs, and the replay the high-score server runs to score it.
//
// Each frame's Input packs into five bits; runs of the same input are stored as [bits, count] pairs, so
// a long game stays small. The browser records every frame from the moment a Game is built from the
// server's seed until the frame it reaches "over"; the server builds a Game from the same seed, steps it
// through those frames and records the score that replay reaches, never a score sent by the browser.
import { Game, type Input } from "./game";

const LEFT = 1,
  RIGHT = 2,
  UP = 4,
  DOWN = 8,
  JUMP = 16;

export const toBits = (i: Input): number => (i.left ? LEFT : 0) | (i.right ? RIGHT : 0) | (i.up ? UP : 0) | (i.down ? DOWN : 0) | (i.jump ? JUMP : 0);

export const fromBits = (b: number): Input => ({ left: !!(b & LEFT), right: !!(b & RIGHT), up: !!(b & UP), down: !!(b & DOWN), jump: !!(b & JUMP) });

/** Three hours of play at 60 frames a second; a longer game is not accepted. */
export const MAX_FRAMES = 3 * 60 * 60 * 60;
/** The most [bits, count] pairs a game may send. */
export const MAX_RUNS = 300_000;

/** Records a game's inputs as runs. */
export class Recorder {
  runs: number[] = [];
  frames = 0;
  push(input: Input): void {
    const bits = toBits(input);
    const n = this.runs.length;
    if (n > 0 && this.runs[n - 2] === bits) this.runs[n - 1]++;
    else this.runs.push(bits, 1);
    this.frames++;
  }
}

export interface ReplayResult {
  score: number;
  level: number;
  /** The height of the stage the game ended on, in metres. */
  height: number;
  frames: number;
}

/** Plays a recorded game again from its seed. Returns null unless the game ends on exactly the last frame. */
export function replay(seed: number, runs: unknown): ReplayResult | null {
  if (!Array.isArray(runs) || runs.length === 0 || runs.length % 2 !== 0 || runs.length > MAX_RUNS * 2) return null;
  let total = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const bits = runs[i],
      count = runs[i + 1];
    if (!Number.isInteger(bits) || bits < 0 || bits > 31 || !Number.isInteger(count) || count < 1) return null;
    total += count;
    if (total > MAX_FRAMES) return null;
  }
  const game = new Game(seed >>> 0);
  let frame = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const input = fromBits(runs[i]);
    for (let k = 0; k < runs[i + 1]; k++) {
      if (game.mode === "over") return null; // frames left over after the game ended
      game.step(input);
      frame++;
    }
  }
  if (game.mode !== "over") return null; // the game never ended
  return { score: game.score, level: game.level, height: game.meters, frames: frame };
}
