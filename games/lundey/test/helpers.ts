// Shared by the tests: a whole game played by the autopilot and recorded, as the page records one.
import { autopilot } from "../src/engine/autopilot";
import { Game, Input } from "../src/engine/game";
import { Recorder } from "../src/engine/replay";

/** Plays a whole game with the autopilot, the way the page does: the seed is set just before start is pressed. */
export function playRecorded(seed: number, warmup = 77) {
  const g = new Game(12345);
  // Some time on the title screen first, and a demo, as on the page: neither may change the game that follows.
  g.newGame(true, 999);
  for (let i = 0; i < warmup * 20 && g.phase !== "attract"; i++) g.step({ dir: autopilot(g), start: false, pause: false });
  g.demo = false;
  g.phase = "attract";
  g.nextSeed = seed;
  const rec = new Recorder();
  for (let t = 0; ; t++) {
    const input: Input = t === 0 ? { dir: -1, start: true, pause: false } : { dir: autopilot(g), start: false, pause: t % 1999 === 0 || t % 1999 === 45 };
    g.step(input);
    rec.push(input);
    if ((g.phase as string) === "over") break;
  }
  return { runs: rec.runs, steps: rec.steps, score: g.score, level: g.level };
}
