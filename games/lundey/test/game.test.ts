// The game (src/engine/game.ts), played without a page: one step is a sixtieth of a second.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { autopilot } from "../src/engine/autopilot";
import { Game, GameEvent, Hunter, Input, NO_INPUT } from "../src/engine/game";
import { DEN_DOOR_Y, DOOR_X, EEL_COUNT, FEATHER, FEATHER_COUNT, LAYOUT, PUFFIN_START, TILES, col, mid, open, row } from "../src/engine/maze";
import {
  BONUS_AT, CAUGHT_STEPS, COLS, DOWN, DYING_STEPS, Dir, EEL_POINTS, EXTRA_LIFE_AT, FEATHER_POINTS, FIRST_READY_STEPS, FOX,
  INTERMISSION_STEPS, LEFT, MINK, RAVEN, READY_STEPS, RIGHT, ROWS, ROUT_PAUSE_STEPS, SKUA, START_LIVES, STEPS_PER_SECOND,
  UP, levelTable, moodSpans,
} from "../src/engine/rules";

const START: Input = { dir: -1, start: true, pause: false };
const point = (dir: Dir): Input => ({ dir, start: false, pause: false });

/** A game that has been started and counted in, ready for the first step of play. */
function started(seed = 7): Game {
  const g = new Game(seed);
  g.step(START);
  for (let i = 0; i < FIRST_READY_STEPS; i++) g.step(NO_INPUT);
  assert.equal(g.phase, "play");
  g.takeEvents();
  return g;
}
/** Shuts every hunter in the den for good, so a test can watch the puffin alone. */
function denned(g: Game): void {
  for (const h of g.hunters) { h.state = "den"; h.x = DOOR_X; h.y = mid(15); h.eels = -1_000_000; }
  g.hungry = -1_000_000;
}
function run(g: Game, steps: number, input: Input = NO_INPUT): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) { g.step(input); events.push(...g.takeEvents()); }
  return events;
}
/** Puts a hunter out in the burrow at the middle of a tile, facing a way. */
function place(h: Hunter, c: number, r: number, dir: Dir): void {
  h.state = "out"; h.x = mid(c); h.y = mid(r); h.dir = dir; h.bank = 0;
}

test("the burrow: 28 × 31, mirrored, every open tile joined to the rest, no dead ends, two tunnels", () => {
  assert.equal(LAYOUT.length, ROWS);
  for (const line of LAYOUT) { assert.equal(line.length, COLS); assert.equal(line, [...line].reverse().join("")); }
  assert.equal(FEATHER_COUNT, 4);
  assert.ok(EEL_COUNT > 240 && EEL_COUNT < 280, `${EEL_COUNT} eels`);
  const tunnels = LAYOUT.filter((l) => l.startsWith("T") && l.endsWith("T")).length;
  assert.equal(tunnels, 2);
  const walk: number[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (open(c, r)) walk.push(r * COLS + c);
  for (const t of walk) {
    const c = t % COLS, r = (t - c) / COLS;
    const ways = [[0, -1], [-1, 0], [0, 1], [1, 0]].filter(([dx, dy]) => open(c + dx, r + dy)).length;
    assert.ok(ways >= 2, `dead end at ${c},${r}`);
  }
  const seen = new Set([walk[0]]);
  const queue = [walk[0]];
  while (queue.length) {
    const t = queue.pop()!, c = t % COLS, r = (t - c) / COLS;
    for (const [dx, dy] of [[0, -1], [-1, 0], [0, 1], [1, 0]]) {
      const nc = (c + dx + COLS) % COLS, nr = r + dy;
      if (open(nc, nr) && !seen.has(nr * COLS + nc)) { seen.add(nr * COLS + nc); queue.push(nr * COLS + nc); }
    }
  }
  assert.equal(seen.size, walk.length);
  // No open 2 × 2 squares: every passage is one tile wide.
  for (let r = 0; r + 1 < ROWS; r++) for (let c = 0; c + 1 < COLS; c++)
    assert.ok(!(open(c, r) && open(c + 1, r) && open(c, r + 1) && open(c + 1, r + 1)), `open square at ${c},${r}`);
});

test("a game waits on the title screen, plays its start tune, and then play begins", () => {
  const g = new Game(1);
  run(g, 100);
  assert.equal(g.phase, "attract");
  g.step(START);
  assert.deepEqual(g.takeEvents(), ["start"]);
  assert.equal(g.phase, "ready");
  assert.equal(g.lives, START_LIVES);
  run(g, FIRST_READY_STEPS - 1);
  assert.equal(g.phase, "ready");
  assert.deepEqual(run(g, 1), ["ready"]);
  assert.equal(g.phase, "play");
});

test("the puffin runs at 80% on level 1 (60 pixels a second) and stops a step for each eel", () => {
  const g = started();
  denned(g);
  g.food.fill(0);
  g.foodLeft = 999;
  const x0 = g.puffin.x;
  run(g, STEPS_PER_SECOND);
  assert.equal(x0 - g.puffin.x, 60);
  const h = started();
  denned(h);
  const before = h.puffin.x;
  const events = run(h, STEPS_PER_SECOND);
  const eels = events.filter((e) => e === "eel").length;
  assert.ok(eels > 5);
  assert.equal(before - h.puffin.x, 60 - eels * 1, "one step lost per eel");
  assert.equal(h.score, eels * EEL_POINTS);
});

test("the puffin turns early or late at a corner, cutting it, and never walks into turf", () => {
  const g = started();
  denned(g);
  // On row 21 heading left; the next way up is at column 8 (x 68). Ask for up three pixels early.
  g.puffin.x = mid(8) + 3;
  g.puffin.y = mid(21);
  g.puffin.dir = LEFT;
  g.step(point(UP));
  assert.equal(g.puffin.dir, UP);
  run(g, 3);
  assert.equal(g.puffin.x, mid(8), "back on the middle line of the new passage");
  assert.ok(g.puffin.y < mid(21) - 2, "already on its way up");
  // Pointing into turf does nothing: a want that waits.
  const h = started();
  denned(h);
  h.step(point(DOWN));
  run(h, 20);
  assert.equal(h.puffin.y, PUFFIN_START.y);
  assert.ok(h.puffin.x < PUFFIN_START.x);
  // Walking into a wall stops at the middle of the tile.
  h.puffin.x = mid(5); h.puffin.y = mid(29); h.puffin.dir = LEFT; h.puffin.want = -1;
  run(h, 120);
  assert.equal(h.puffin.x, mid(1));
});

test("the tunnels: off one side and back on the other; hunters slow to 40% in them on level 1", () => {
  const g = started();
  denned(g);
  g.puffin.x = mid(1); g.puffin.y = mid(9); g.puffin.dir = LEFT;
  run(g, 30);
  assert.ok(g.puffin.x > 200, `came back on the right, at ${g.puffin.x}`);
  const h = started();
  denned(h);
  const fox = h.hunters[FOX];
  place(fox, 2, 21, LEFT);
  fox.x = mid(2);
  h.puffin.x = mid(20); h.puffin.y = mid(29);
  const x0 = fox.x;
  run(h, STEPS_PER_SECOND);
  // 40% of 75 pixels a second is 30 pixels; the fox wraps from the left edge to the right.
  const moved = x0 + 8 + (232 - fox.x) - 1;
  assert.ok(Math.abs(moved - 30) <= 1, `moved ${moved}`);
});

test("each hunter aims in its own way", () => {
  const g = started();
  const [fox, mink, skua, raven] = g.hunters;
  g.moodIndex = 1; // hunting, not scattering
  g.puffin.x = mid(10); g.puffin.y = mid(21); g.puffin.dir = RIGHT;
  assert.deepEqual(g.target(fox), { col: 10, row: 21 }, "the fox: straight at the puffin");
  assert.deepEqual(g.target(mink), { col: 14, row: 21 }, "the mink: four tiles ahead");
  g.puffin.dir = UP;
  assert.deepEqual(g.target(mink), { col: 6, row: 17 }, "facing up, four ahead lands four to the left too");
  g.puffin.dir = LEFT;
  place(fox, 12, 21, LEFT);
  // The skua: two tiles ahead of the puffin (8, 21), then twice the fox's distance from that point.
  assert.deepEqual(g.target(skua), { col: 4, row: 21 });
  place(raven, 1, 29, LEFT);
  assert.deepEqual(g.target(raven), { col: 10, row: 21 }, "the raven hunts when it is far off");
  place(raven, 10, 26, LEFT);
  assert.deepEqual(g.target(raven), { col: 0, row: 31 }, "and goes to its corner when it is close");
  g.moodIndex = 0;
  assert.deepEqual(g.target(fox), { col: 25, row: -3 }, "scattering: each to its own corner");
  assert.deepEqual(g.target(mink), { col: 2, row: -3 });
  assert.deepEqual(g.target(skua), { col: 27, row: 31 });
});

test("at a tile's middle a hunter never turns back and picks the open way nearest its target, up before left before down before right", () => {
  const g = started();
  denned(g);
  const fox = g.hunters[FOX];
  g.moodIndex = 1;
  // Fox at column 8 on row 21 heading right; the puffin straight above at row 1: up is nearest.
  place(fox, 8, 21, RIGHT);
  g.puffin.x = mid(8); g.puffin.y = mid(1);
  fox.x = mid(8) - 1;
  for (let i = 0; i < 3; i++) (g as unknown as { hunterPixel(h: Hunter): void }).hunterPixel(fox);
  assert.equal(fox.dir, UP);
});

test("scatter and hunt take turns on the level-1 clock, and every hunter out turns round at each change", () => {
  assert.deepEqual(moodSpans(1).map((s) => s / STEPS_PER_SECOND), [7, 20, 7, 20, 5, 20, 5]);
  assert.deepEqual(moodSpans(2).slice(0, 6).map((s) => s / STEPS_PER_SECOND), [7, 20, 7, 20, 5, 1033]);
  assert.deepEqual(moodSpans(5).slice(0, 6).map((s) => s / STEPS_PER_SECOND), [5, 20, 5, 20, 5, 1037]);
  const g = started();
  assert.ok(g.scattering);
  const fox = g.hunters[FOX];
  g.puffin.x = mid(1); g.puffin.y = mid(29); // far from everything
  run(g, 7 * STEPS_PER_SECOND - 1);
  assert.ok(g.scattering || g.phase !== "play");
  const before = fox.dir;
  g.step(NO_INPUT);
  assert.ok(!g.scattering);
  assert.notEqual(fox.dir, before);
});

test("a feather: 50 points, the hunters turn round and are mobbed for 6 s on level 1, then 200, 400, 800, 1600 for routing them", () => {
  const g = started();
  denned(g);
  const fox = g.hunters[FOX];
  place(fox, 14, 1, LEFT);
  // The feather at column 6, row 3: walk onto it.
  g.puffin.x = mid(7); g.puffin.y = mid(3); g.puffin.dir = LEFT;
  const events = run(g, 10);
  assert.ok(events.includes("feather"));
  assert.ok(g.score >= FEATHER_POINTS);
  assert.equal(fox.dir, RIGHT, "turned round");
  assert.ok(fox.scared);
  assert.ok(g.fright > 5 * STEPS_PER_SECOND && g.fright <= 6 * STEPS_PER_SECOND);
  // Rout four hunters in turn by putting each on the puffin's tile.
  const points: number[] = [];
  for (const h of g.hunters) {
    h.scared = true;
    place(h, col(g.puffin.x), row(g.puffin.y), LEFT);
    h.x = g.puffin.x; h.y = g.puffin.y;
    const s = g.score;
    const ev = run(g, 1);
    assert.ok(ev.includes("rout"));
    assert.equal(g.phase, "rout");
    points.push(g.score - s);
    run(g, ROUT_PAUSE_STEPS);
    assert.equal(g.phase, "play");
    assert.equal(h.state, "routed");
  }
  assert.deepEqual(points, [200, 400, 800, 1600]);
  // Routed hunters run home and come back out.
  run(g, 10 * STEPS_PER_SECOND);
  assert.ok(g.hunters.every((h) => h.state !== "routed"));
});

test("mobbing gets shorter: 6, 5, 4, 3, 2 s, and none at all from level 17 (17 and 19 on)", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9, 17, 18, 19, 25].map((l) => levelTable(l).frightSeconds), [6, 5, 4, 3, 2, 5, 1, 0, 1, 0, 0]);
  assert.deepEqual([1, 2, 5, 21].map((l) => levelTable(l).puffin), [80, 90, 100, 90]);
  assert.deepEqual([1, 2, 5].map((l) => levelTable(l).hunter), [75, 85, 95]);
});

test("a hunter on the puffin's tile catches it; the puffin falls, a life goes, everyone starts again", () => {
  const g = started();
  const fox = g.hunters[FOX];
  place(fox, col(g.puffin.x) - 1, row(g.puffin.y), LEFT); // the puffin steps onto its tile
  assert.ok(run(g, 1).includes("caught"));
  assert.equal(g.phase, "caught");
  assert.ok(run(g, CAUGHT_STEPS).includes("fall"));
  run(g, DYING_STEPS);
  assert.equal(g.phase, "ready");
  assert.equal(g.lives, START_LIVES - 1);
  assert.equal(g.puffin.x, PUFFIN_START.x);
  assert.equal(g.sharedCount, 0, "the shared den count takes over");
  run(g, READY_STEPS);
  assert.equal(g.phase, "play");
});

test("the last puffin caught ends the game", () => {
  const g = started();
  g.lives = 1;
  const fox = g.hunters[FOX];
  place(fox, col(g.puffin.x) - 1, row(g.puffin.y), LEFT);
  const ev = run(g, 1 + CAUGHT_STEPS + DYING_STEPS);
  assert.ok(ev.includes("over"));
  assert.equal(g.phase, "over");
});

test("the den lets the mink out at once, the skua after 30 eels and the raven after 60 on level 1", () => {
  const g = started();
  run(g, 1);
  assert.equal(g.hunters[MINK].state === "den", false, "the mink comes out at once");
  assert.equal(g.hunters[SKUA].state, "den");
  g.hunters[SKUA].eels = 29;
  g.hungry = 0;
  run(g, 1);
  assert.equal(g.hunters[SKUA].state, "den");
  g.hunters[SKUA].eels = 30;
  run(g, 1);
  assert.equal(g.hunters[SKUA].state, "leaving");
  assert.equal(g.hunters[RAVEN].state, "den");
  // If the puffin eats nothing for four seconds the next one comes out anyway.
  g.hungry = 4 * STEPS_PER_SECOND - 1;
  g.puffin.x = mid(1); g.puffin.y = mid(29); g.puffin.dir = UP;
  for (let i = 0; i < g.food.length; i++) if (TILES[i] !== FEATHER) g.food[i] = 0;
  g.step(NO_INPUT);
  assert.equal(g.hunters[RAVEN].state, "leaving");
});

test("leaving the den: to the door, up and out to the left", () => {
  const g = started();
  const mink = g.hunters[MINK];
  run(g, 3 * STEPS_PER_SECOND);
  assert.equal(mink.state, "out");
  assert.ok(mink.y <= DEN_DOOR_Y);
});

test("treats come at 70 and 170 eels, and an extra puffin once at 10,000", () => {
  assert.deepEqual(BONUS_AT, [70, 170]);
  const g = started();
  g.eaten = 69;
  denned(g);
  const ev = run(g, 30);
  assert.ok(ev.includes("treatShown"));
  assert.equal(g.treat?.kind, "herring");
  g.score = EXTRA_LIFE_AT - 10;
  const lives = g.lives;
  g.puffin.x = mid(10); g.puffin.y = mid(29); g.puffin.dir = LEFT;
  const ev2 = run(g, 30);
  assert.ok(ev2.includes("extra"));
  assert.equal(g.lives, lives + 1);
  g.score = 2 * EXTRA_LIFE_AT;
  run(g, 60);
  assert.equal(g.lives, lives + 1, "only once");
});

test("clearing the burrow flashes it, plays the interlude after level 2, and the next level starts", () => {
  const g = started();
  denned(g);
  const clear = (game: Game) => {
    for (let i = 0; i < game.food.length; i++) game.food[i] = 0;
    // One eel left, right in front of the puffin.
    game.food[row(game.puffin.y) * COLS + col(game.puffin.x) - 1] = 1;
    game.foodLeft = 1;
    return run(game, 20);
  };
  assert.ok(clear(g).includes("clear"));
  assert.equal(g.phase, "cleared");
  run(g, 200 + READY_STEPS);
  assert.equal(g.level, 2);
  assert.equal(g.phase, "play");
  denned(g);
  clear(g);
  const ev = run(g, 200);
  assert.ok(ev.includes("interlude"));
  assert.equal(g.phase, "interlude");
  assert.equal(g.interlude, 0);
  run(g, INTERMISSION_STEPS + 1);
  assert.equal(g.level, 3);
  assert.equal(g.foodLeft, EEL_COUNT + FEATHER_COUNT);
});

test("the fox rushes when the eels run low, but waits after a puffin is lost until the raven is out", () => {
  const g = started();
  const t = levelTable(1);
  const speed = (h: Hunter) => (g as unknown as { hunterSpeed(h: Hunter): number }).hunterSpeed(h);
  const fox = g.hunters[FOX];
  place(fox, 1, 29, RIGHT);
  assert.equal(speed(fox), t.hunter);
  g.foodLeft = t.rush1Eels;
  assert.equal(speed(fox), t.rush1);
  g.foodLeft = t.rush2Eels;
  assert.equal(speed(fox), t.rush2);
  g.rushOn = false;
  assert.equal(speed(fox), t.hunter);
});

test("pause holds everything still", () => {
  const g = started();
  const before = JSON.stringify(g.hunters);
  g.step({ dir: -1, start: false, pause: true });
  run(g, 100);
  assert.equal(JSON.stringify(g.hunters), before);
  assert.ok(g.paused);
  g.step({ dir: -1, start: false, pause: true });
  run(g, 5);
  assert.notEqual(JSON.stringify(g.hunters), before);
});

test("the demo plays by itself, scores nothing and returns to the title when caught", () => {
  const g = new Game(3);
  g.newGame(true, 99);
  let steps = 0;
  while (g.phase !== "attract" && steps < 60 * 60 * 10) { g.step({ dir: autopilot(g), start: false, pause: false }); steps++; }
  assert.equal(g.phase, "attract");
  assert.equal(g.score, 0);
});

test("the same seed and controls always give the same game", () => {
  const play = () => {
    const g = new Game(5);
    g.step(START);
    const trace: string[] = [];
    for (let i = 0; i < 60 * 90 && g.phase !== "over"; i++) {
      g.step({ dir: autopilot(g), start: false, pause: false });
      if (i % 97 === 0) trace.push(JSON.stringify([g.score, g.puffin, g.hunters, g.fright]));
    }
    return trace;
  };
  assert.deepEqual(play(), play());
});
