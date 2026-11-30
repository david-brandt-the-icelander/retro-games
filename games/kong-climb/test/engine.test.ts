// The rules (docs/RULES.md), driven frame by frame.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { autopilot } from "../src/engine/autopilot";
import { Game, NO_INPUT, type Input } from "../src/engine/game";
import { buildLevel, stagesFor, surface, type Kind } from "../src/engine/levels";
import * as R from "../src/engine/rules";

const press = (o: Partial<Input>): Input => ({ ...NO_INPUT, ...o });
const KINDS: Kind[] = ["girders", "conveyors", "elevators", "rivets"];

/** A game on the given stage, in play, with the ape, the sparks and the clock held back. */
function play(kind: Kind, level = 3): Game {
  const g = new Game(7);
  g.level = level;
  g.stageIdx = stagesFor(level).indexOf(kind);
  g.loadStage();
  run(g, NO_INPUT, R.READY_FRAMES);
  assert.equal(g.mode, "play");
  calm(g);
  return g;
}

function calm(g: Game): void {
  g.throwTimer = 1e9;
  g.sparkTimer = 1e9;
  g.pailTimers = g.pailTimers.map(() => 1e9);
  g.beltTimers = g.beltTimers.map(() => 1e9);
  g.sparks = [];
  g.bonus = 1e6;
  if (g.kind === "girders") g.ape.state = "idle";
}

function run(g: Game, input: Input, frames: number): void {
  for (let i = 0; i < frames; i++) g.step(input);
}

/** Puts the climber on a platform at x. */
function place(g: Game, plat: number, x: number): void {
  const h = g.hero;
  h.state = "ground";
  h.plat = plat;
  h.x = x;
  h.y = surface(g.plat(plat), x);
  h.ladder = null;
}

test("every ladder joins two platforms it really touches, and everything stands on its platform", () => {
  for (const kind of KINDS) {
    const d = buildLevel(kind);
    for (const l of d.ladders) {
      const lo = d.platforms[l.low];
      const hi = d.platforms[l.high];
      assert.ok(l.x >= lo.x1 && l.x <= lo.x2, `${kind}: ladder ${l.x} is off its foot platform`);
      assert.ok(l.x >= hi.x1 && l.x <= hi.x2, `${kind}: ladder ${l.x} is off its head platform`);
      assert.ok(l.yBottom > l.yTop + 20, `${kind}: ladder ${l.x} is too short`);
    }
    for (const s of [d.start, d.ape, d.captive, ...d.hammers, ...d.items, ...d.rivets, ...d.sparks]) {
      const p = d.platforms[s.plat];
      assert.ok(s.x >= p.x1 && s.x <= p.x2, `${kind}: something at ${s.x} is off platform ${s.plat}`);
    }
  }
  assert.equal(buildLevel("rivets").rivets.length, 8);
  assert.equal(buildLevel("elevators").hammers.length, 0, "no hammer on the lift stage");
});

test("each level climbs more stages: 2, 3, 4, 5, then 6 for good", () => {
  assert.deepEqual(stagesFor(1), ["girders", "rivets"]);
  assert.deepEqual(stagesFor(2), ["girders", "elevators", "rivets"]);
  assert.deepEqual(stagesFor(3), ["girders", "conveyors", "elevators", "rivets"]);
  assert.deepEqual(stagesFor(4), ["girders", "conveyors", "girders", "elevators", "rivets"]);
  assert.deepEqual(stagesFor(5), ["girders", "conveyors", "girders", "elevators", "girders", "rivets"]);
  assert.deepEqual(stagesFor(9), stagesFor(5));
});

test("a game opens with the tower screen, then the stage gets ready, then play", () => {
  const g = new Game(1);
  assert.equal(g.mode, "interlude");
  run(g, NO_INPUT, R.INTERLUDE_FRAMES);
  assert.equal(g.mode, "ready");
  run(g, NO_INPUT, R.READY_FRAMES);
  assert.equal(g.mode, "play");
  assert.equal(g.lives, 3);
  assert.equal(g.bonus, 5000);
});

test("the climber walks along a sloped girder, following its surface", () => {
  const g = play("girders", 1);
  const y0 = g.hero.y;
  run(g, press({ left: true }), 20);
  assert.ok(Math.abs(g.hero.x - (64 - 16)) < 0.01);
  assert.ok(g.hero.y > y0, "the floor falls to the left");
  assert.equal(g.hero.y, surface(g.plat(0), g.hero.x));
});

test("a jump has a fixed arc: about 14 pixels up, 34 frames long, and no steering", () => {
  const g = play("girders", 1);
  place(g, 0, 120);
  const y0 = g.hero.y;
  g.step(press({ jump: true, right: true }));
  let peak = 0;
  let frames = 1;
  while (g.hero.state === "air") {
    g.step(press({ left: true }));
    peak = Math.max(peak, y0 - g.hero.y);
    frames++;
  }
  assert.ok(peak > 13 && peak < 16, `peak ${peak}`);
  assert.ok(frames >= 33 && frames <= 36, `airtime ${frames}`);
  assert.ok(g.hero.x > 140, "holding left in the air changed nothing");
  assert.equal(g.mode, "play");
});

test("walking off a girder's end down to the next one is fatal", () => {
  const g = play("girders", 1);
  place(g, 1, 206);
  run(g, press({ right: true }), 80);
  assert.equal(g.mode, "dying");
  assert.equal(g.deathCause, "fall");
  assert.equal(g.lives, 2);
});

test("ladders: a whole one is climbed up and down; a broken one only a few rungs, and never from the top", () => {
  const g = play("girders", 1);
  place(g, 0, 183);
  g.step(press({ up: true }));
  assert.equal(g.hero.state, "climb");
  assert.equal(g.hero.x, 184);
  run(g, press({ up: true }), 120);
  assert.equal(g.hero.state, "ground");
  assert.equal(g.hero.plat, 1);
  run(g, press({ down: true }), 120);
  assert.equal(g.hero.plat, 0);

  place(g, 0, 88);
  run(g, press({ up: true }), 120);
  assert.equal(g.hero.state, "climb", "still on the broken ladder");
  const foot = surface(g.plat(0), 88);
  assert.ok(Math.abs(g.hero.y - (foot - R.BROKEN_REACH)) < 1, "stopped at the break");
  run(g, press({ down: true }), 60);
  assert.equal(g.hero.plat, 0);

  place(g, 1, 88);
  g.step(press({ down: true }));
  assert.equal(g.hero.state, "ground", "no way down a broken ladder");
});

test("a telescoping ladder can only be left at the top while it is out", () => {
  const g = play("conveyors");
  const l = g.def.ladders.find((x) => x.telescopes)!;
  place(g, l.low, l.x);
  g.ladderTimers = g.ladderTimers.map(() => R.LADDER_CYCLE[0]); // starts folding now
  run(g, press({ up: true }), 120);
  assert.equal(g.hero.state, "climb", "the head of the ladder came down with the climber");
  assert.ok(g.hero.y > l.yTop + 10);
});

test("the hammer is taken by jumping up to it, lasts ten seconds, blocks jumping and climbing, and smashes a drum for 300", () => {
  const g = play("girders", 1);
  const m = g.hammers[0];
  const plat = g.def.hammers[0].plat;
  place(g, plat, m.x);
  run(g, NO_INPUT, 5);
  assert.equal(g.hero.hammer, 0, "standing under it is not enough");
  g.step(press({ jump: true }));
  run(g, NO_INPUT, 40);
  assert.ok(g.hero.hammer > 0 && m.taken);
  g.step(press({ jump: true }));
  assert.equal(g.hero.state, "ground", "no jumping with the hammer");
  const before = g.score;
  const p = g.plat(plat);
  g.drums.push({ id: 999, kind: "drum", variant: "plain", x: g.hero.x + 10, y: surface(p, g.hero.x + 10), vx: 0, vy: 0, plat, mode: "belt", ladder: null, lastLadder: null, skip: -1, spin: 0 });
  p.belt = 0;
  run(g, NO_INPUT, 20);
  assert.equal(g.drums.length, 0);
  assert.equal(g.score - before, R.SMASH_PLAIN);
  run(g, NO_INPUT, R.HAMMER_FRAMES);
  assert.equal(g.hero.hammer, 0);
});

test("clearing one hazard in a jump scores 100, two 300, three or more 800, on landing", () => {
  for (const [n, pts] of [
    [1, 100],
    [2, 300],
    [3, 800],
    [5, 800],
  ]) {
    const g = play("girders", 1);
    place(g, 0, 120);
    g.step(press({ jump: true }));
    g.hero.cleared = Array.from({ length: n }, (_, i) => 100 + i);
    run(g, NO_INPUT, 40);
    assert.equal(g.hero.state, "ground");
    assert.equal(g.score, pts, `${n} cleared`);
  }
});

test("a drum that rolls under a jumping climber is counted", () => {
  const g = play("girders", 1);
  place(g, 0, 100);
  g.drums.push({ id: 5, kind: "drum", variant: "plain", x: 118, y: surface(g.plat(0), 118), vx: -1, vy: 0, plat: 0, mode: "roll", ladder: null, lastLadder: null, skip: -1, spin: 0 });
  run(g, NO_INPUT, 4);
  g.step(press({ jump: true }));
  run(g, NO_INPUT, 40);
  assert.equal(g.mode, "play", "the drum passed underneath");
  assert.equal(g.score, 100);
});

test("drums roll downhill, drop to the girder below, and the first one lights the furnace and lets a spark out", () => {
  const g = play("girders", 1);
  g.sparks = [];
  // The climber waits out of harm's way, halfway up a ladder on the right.
  g.hero.state = "climb";
  g.hero.ladder = g.def.ladders[0];
  g.hero.plat = -1;
  g.mode = "play";
  g.throwTimer = 1;
  g.throwsThisLife = 0;
  run(g, NO_INPUT, 60);
  const drop = g.drums.find((d) => d.variant === "drop");
  assert.ok(drop, "the first throw of a life drops straight down");
  run(g, NO_INPUT, 200);
  assert.ok(g.furnaceLit, "the dropped drum lit the furnace");
  assert.ok(g.sparks.length >= 1, "and a spark came out");
});

test("a drum rolling off a girder's end lands on the one below and rolls the other way", () => {
  const g = play("girders", 1);
  place(g, 5, 100);
  g.hero.state = "climb";
  g.hero.ladder = g.def.ladders[0];
  g.hero.plat = -1;
  g.drums.push({ id: 7, kind: "drum", variant: "plain", x: 190, y: surface(g.plat(6), 190), vx: 1, vy: 0, plat: 6, mode: "roll", ladder: null, lastLadder: null, skip: -1, spin: 0 });
  const d = g.drums[0];
  let seen = false;
  for (let i = 0; i < 80 && !seen; i++) {
    g.step(NO_INPUT);
    seen = d.mode === "roll" && d.plat === 5;
  }
  assert.ok(seen, "landed on the girder below");
  run(g, NO_INPUT, 10);
  assert.equal(d.vx, -1, "and rolls left, downhill");
});

test("pick-ups are worth 300, 500 and 800 on levels 1, 2 and 3", () => {
  for (const [level, pts] of [
    [1, 300],
    [2, 500],
    [3, 800],
    [6, 800],
  ]) {
    const g = play("girders", level);
    const it = g.items[0];
    place(g, g.def.items[0].plat, it.x - 2);
    run(g, NO_INPUT, 2);
    assert.equal(g.score, pts, `level ${level}`);
  }
});

test("rivets: walking over one pulls it for 100 and leaves a gap that is fatal to walk back into; all eight end the level", () => {
  const g = play("rivets");
  const r = g.rivets[0];
  place(g, r.plat, r.x - 10);
  run(g, press({ right: true }), 20);
  assert.ok(r.removed);
  assert.equal(g.score, 100);
  run(g, press({ right: true }), 10);
  assert.equal(g.mode, "play", "the gap was safe while the climber stood in it");
  run(g, press({ left: true }), 60);
  assert.equal(g.mode, "dying");
  assert.equal(g.deathCause, "fall");

  const h = play("rivets", 1);
  h.bonus = 4300;
  for (const rv of h.rivets) {
    place(h, rv.plat, rv.x - 3);
    run(h, press({ right: true }), 8);
  }
  assert.equal(h.mode, "finale");
  assert.equal(h.score, 8 * R.RIVET_POINTS + 4300, "eight rivets and the bonus left");
  run(h, NO_INPUT, R.FINALE_FRAMES);
  assert.equal(h.mode, "interlude");
  assert.equal(h.level, 2);
});

test("reaching the captive's platform wins the stage and adds what is left of the bonus", () => {
  const g = play("girders", 1);
  g.bonus = 3200;
  const l = g.def.ladders.find((x) => x.high === g.def.goal)!;
  place(g, l.low, l.x);
  run(g, press({ up: true }), 80);
  assert.equal(g.mode, "clear");
  assert.equal(g.score, 3200);
  run(g, NO_INPUT, R.CLEAR_FRAMES);
  assert.equal(g.mode, "interlude");
  assert.equal(g.kind, "rivets");
});

test("riding a rising lift to the top crushes the climber; a sinking one drops them at the bottom", () => {
  const g = play("elevators");
  const up = g.platforms.find((p) => p.lift < 0)!;
  up.y1 = up.y2 = 150;
  place(g, up.id, (up.x1 + up.x2) / 2);
  for (let i = 0; i < 400 && g.mode === "play"; i++) g.step(NO_INPUT);
  assert.equal(g.mode, "dying");
  assert.equal(g.deathCause, "crush");

  const h = play("elevators");
  const down = h.platforms.find((p) => p.lift > 0)!;
  down.y1 = down.y2 = 200;
  place(h, down.id, (down.x1 + down.x2) / 2);
  for (let i = 0; i < 400 && h.mode === "play"; i++) h.step(NO_INPUT);
  assert.equal(h.mode, "dying");
  assert.equal(h.deathCause, "fall");
});

test("the bonus starts at 5000, 6000, 7000, then 8000, counts down, and running out costs a life", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(R.bonusStart), [5000, 6000, 7000, 8000, 8000, 8000]);
  const g = play("girders", 1);
  g.bonus = 200;
  g.bonusClock = 0;
  run(g, NO_INPUT, R.bonusTick(1));
  assert.equal(g.bonus, 100);
  run(g, NO_INPUT, R.bonusTick(1));
  assert.equal(g.mode, "dying");
  assert.equal(g.deathCause, "time");
});

test("one extra climber at 7000 points, once", () => {
  const g = play("girders", 1);
  g.addScore(6900, 0, 0);
  assert.equal(g.lives, 3);
  g.addScore(100, 0, 0);
  assert.equal(g.lives, 4);
  g.addScore(20000, 0, 0);
  assert.equal(g.lives, 4);
});

test("three lives, then the game is over", () => {
  const g = play("girders", 1);
  for (let i = 0; i < 3; i++) {
    g.die("test");
    run(g, NO_INPUT, R.DYING_FRAMES);
    if (i < 2) {
      assert.equal(g.mode, "ready");
      run(g, NO_INPUT, R.READY_FRAMES);
      calm(g);
    }
  }
  assert.equal(g.mode, "over");
  assert.equal(g.lives, 0);
});

test("touching the ape is fatal", () => {
  const g = play("girders", 1);
  place(g, 6, 60);
  run(g, press({ left: true }), 40);
  assert.equal(g.mode, "dying");
  assert.equal(g.deathCause, "ape");
});

test("the same seed and the same controls always give the same game", () => {
  const a = new Game(99);
  const b = new Game(99);
  for (let i = 0; i < 20000; i++) {
    const ia = autopilot(a);
    a.step(ia);
    b.step(autopilot(b));
  }
  assert.equal(a.score, b.score);
  assert.equal(a.frame, b.frame);
  assert.deepEqual(JSON.stringify([a.hero, a.drums, a.sparks, a.mode, a.level]), JSON.stringify([b.hero, b.drums, b.sparks, b.mode, b.level]));
});

test("every stage keeps playing for minutes without the engine going wrong", () => {
  for (const kind of KINDS) {
    for (let seed = 1; seed <= 4; seed++) {
      const g = new Game(seed);
      g.level = 4;
      g.stageIdx = stagesFor(4).indexOf(kind);
      g.loadStage();
      g.lives = 1e6;
      for (let i = 0; i < 60 * 60 * 3; i++) {
        g.step(autopilot(g));
        for (const o of [...g.drums, ...g.sparks]) assert.ok(Number.isFinite(o.x) && Number.isFinite(o.y), `${kind}: a thing left the numbers`);
        assert.ok(g.sparks.length <= 5, `${kind}: at most five sparks`);
      }
    }
  }
});
