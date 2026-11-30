// The high-score check: a game counts only as the score its replay reaches, from the issued seed and the recorded controls.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { NO_INPUT } from "../src/engine/game";
import { MAX_STEPS, Recorder, fromBits, replay, toBits } from "../src/engine/replay";
import { cleanName } from "../src/name";
import { glyph } from "../src/ui/font";
import { playRecorded } from "./helpers";

test("controls pack into bits and back, and repeat as runs", () => {
  for (let b = 0; b < 32; b++) if ((b & 7) <= 4) assert.equal(toBits(fromBits(b)), b);
  const r = new Recorder();
  for (const i of [NO_INPUT, NO_INPUT, { ...NO_INPUT, dir: 2 as const }, NO_INPUT]) r.push(i);
  assert.deepEqual(r.runs, [0, 2, 3, 1, 0, 1]);
  assert.equal(r.steps, 4);
});

test("a replay from the seed and the controls reaches the same score and level", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const game = playRecorded(seed * 7919, seed * 13);
    assert.ok(game.score > 0);
    assert.deepEqual(replay(seed * 7919, game.runs), { score: game.score, level: game.level, steps: game.steps }, `seed ${seed}`);
  }
});

test("a replay is refused unless the controls play exactly one whole game", () => {
  const game = playRecorded(42);
  const runs = game.runs;
  const short = runs[runs.length - 1] > 1 ? [...runs.slice(0, -1), runs[runs.length - 1] - 1] : runs.slice(0, -2);
  assert.equal(replay(42, short), null, "one step short");
  assert.equal(replay(42, [...runs, 0, 1]), null, "a step left over");
  assert.equal(replay(42, [0, 1, ...runs]), null, "does not start a game on its first step");
  assert.equal(replay(43, runs)?.score === game.score && replay(43, runs)?.steps === game.steps, false, "another seed is another game");
  assert.equal(replay(42, []), null);
  assert.equal(replay(42, "nonsense"), null);
  assert.equal(replay(42, [8, 1.5]), null, "counts are whole numbers");
  assert.equal(replay(42, [32, 1]), null, "only known buttons");
  assert.equal(replay(42, [7, 1]), null, "only four ways");
  assert.equal(replay(42, [8, 1, 0, MAX_STEPS]), null, "no longer than the limit");
});

test("a name is cleaned to what the game's font can draw, up to 10 characters", () => {
  assert.equal(cleanName("Davíð Brandt"), "David Bran");
  assert.equal(cleanName("Þórður"), "Thordur");
  assert.equal(cleanName("Ace <b>"), "Ace b");
  for (const empty of ["", "   ", "!!!", 42, undefined]) assert.equal(cleanName(empty), "");
  for (const raw of ["Davíð", "Ærnöld Þrándur", "x".repeat(300), "a\u0000b\n<c>&d", "O'Neil-Smi_2"]) {
    for (const ch of cleanName(raw).toUpperCase()) assert.ok(glyph(ch), `${raw}: no glyph for ${ch}`);
  }
});
