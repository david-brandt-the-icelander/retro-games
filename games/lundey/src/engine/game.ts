// The game itself, with no page and no clock: `step` moves everything on by one sixtieth of a second, given the
// player's controls. Only whole-number arithmetic, and random numbers only from rng.ts, so the same seed and the
// same controls always give the same game: the server replays a finished game to check its score (replay.ts).
import {
  DEN_DOOR_TILE, DEN_DOOR_Y, DEN_MIDDLE_Y, DOOR_X, EEL, EEL_COUNT, FEATHER, FEATHER_COUNT, HUNTER_STARTS, PUFFIN_START,
  TILES, TREAT_SPOT, boardCol, col, isTunnel, mid, open, row, wrapX,
} from "./maze";
import { Rng } from "./rng";
import {
  BONUS_AT, BONUS_EXTRA_STEPS, BONUS_MIN_STEPS, BONUS_POINTS_STEPS, CAUGHT_STEPS, CLEAR_FLASH_STEPS, CLEAR_PAUSE_STEPS,
  COLS, CORNERS, DEN_SPEED, DOWN, DX, DY, DYING_STEPS, Dir, EEL_POINTS, EEL_STOP, EXTRA_LIFE_AT, FEATHER_POINTS,
  FEATHER_STOP, FIRST_READY_STEPS, FLASH_STEPS, FOX, HunterKind, INTERLUDES, INTERMISSION_STEPS, KINDS, LEFT, MINK,
  MINK_AHEAD, OVER_STEPS, RAVEN, RAVEN_SHY, READY_STEPS, RIGHT, ROUTED_SPEED, ROUT_BASE, ROUT_PAUSE_STEPS,
  SHARED_DEN_EELS, SKUA, SKUA_AHEAD, SPEED_DEN, SPEED_NUM, START_LIVES, STEPS_PER_SECOND, TILE, Treat, TREAT_POINTS, UP,
  denEels, denPatience, levelTable, moodSpans, opposite, treatFor,
} from "./rules";

/**
 * Where the game is: the title screen; counting in; play; a hunter just routed (everything holds still while its
 * points show); the puffin just caught, then its fall; a burrow just cleared; an interlude between levels; game over.
 */
export type Phase = "attract" | "ready" | "play" | "rout" | "caught" | "dying" | "cleared" | "interlude" | "over";

/** One step's controls: a way the player pointed this step (-1 for none), and whether start or pause was pressed. */
export interface Input { dir: Dir | -1; start: boolean; pause: boolean }
export const NO_INPUT: Input = { dir: -1, start: false, pause: false };

/** Things that happened in a step, for the page to make a sound of. */
export type GameEvent =
  | "start" | "ready" | "eel" | "feather" | "rout" | "frightEnd" | "treatShown" | "treat" | "extra" | "caught" | "fall"
  | "clear" | "interlude" | "over" | "pause" | "resume";

export interface Mover {
  /** Middle of the sprite, in pixels on the board; x runs a tile past each side, for the tunnels. */
  x: number; y: number; dir: Dir;
  /** Movement banked towards the next pixel (rules.ts, SPEED_NUM and SPEED_DEN). */
  bank: number;
}
export interface Puffin extends Mover {
  /** A way the player pointed that the puffin has not been able to take yet. */
  want: Dir | -1;
  /** Steps left standing still after eating. */
  stall: number;
  /** Whether it moved last step (for its waddle). */
  moving: boolean;
}
/** In the den, on its way out, out in the burrow, routed and running home, or dropping back into the den. */
export type HunterState = "den" | "leaving" | "out" | "routed" | "entering";
export interface Hunter extends Mover {
  kind: HunterKind;
  state: HunterState;
  /** Mobbed by terns: slow, pale, and worth points if caught. */
  scared: boolean;
  /** Eels counted towards leaving the den (rules.ts, denEels). */
  eels: number;
}
/** Points shown where they were won: for a routed hunter while play holds still, or for a treat. */
export interface Popup { kind: "rout" | "treat"; x: number; y: number; points: number; steps: number }

const DIST2 = (ac: number, ar: number, bc: number, br: number) => (ac - bc) * (ac - bc) + (ar - br) * (ar - br);
const atMiddle = (m: Mover) => (((m.x % TILE) + TILE) % TILE) === 4 && (((m.y % TILE) + TILE) % TILE) === 4;

export class Game {
  phase: Phase = "attract";
  paused = false;
  /** A game the computer plays on the title screen: it scores nothing and ends when the puffin is caught. */
  demo = false;
  /** The seed the next game starts from (the page sets the one the server issued). */
  nextSeed: number;
  rng: Rng;
  /** Steps taken in this phase and in all, for animation. Both stand still while paused. */
  frame = 0;
  timer = 0;
  score = 0;
  best = 0;
  lives = 0;
  level = 1;
  extraGiven = false;
  /** 1 for each tile that still holds its eel or feather. */
  food = new Uint8Array(TILES.length);
  foodLeft = 0;
  eaten = 0;
  puffin: Puffin = { x: PUFFIN_START.x, y: PUFFIN_START.y, dir: LEFT, bank: 0, want: -1, stall: 0, moving: false };
  hunters: Hunter[] = [];
  /** The scatter-and-hunt clock: which span it is in, and steps into it. */
  moodIndex = 0;
  moodClock = 0;
  /** Steps the terns go on mobbing, and how many hunters this feather has routed. */
  fright = 0;
  chain = 0;
  /** After a puffin is lost, one shared count lets the hunters out (until the raven is out), and the fox's rush waits for the raven. */
  sharedCount = -1;
  rushOn = true;
  /** Steps since the puffin last ate. */
  hungry = 0;
  treat: { kind: Treat; steps: number } | null = null;
  treatsShown = 0;
  popups: Popup[] = [];
  /** The interlude to play after this level, if any. */
  interlude = -1;
  private events: GameEvent[] = [];

  constructor(seed: number) {
    this.nextSeed = seed >>> 0;
    this.rng = new Rng(seed);
    this.resetBoard();
    this.resetActors();
  }

  takeEvents(): GameEvent[] { const e = this.events; this.events = []; return e; }
  private emit(e: GameEvent): void { this.events.push(e); }

  /** Starts a game: a player's from `nextSeed`, or the computer's demo from a seed of its own. */
  newGame(demo = false, seed = this.nextSeed): void {
    this.demo = demo;
    this.rng = new Rng(seed);
    this.score = 0;
    this.lives = START_LIVES;
    this.level = 1;
    this.extraGiven = false;
    this.paused = false;
    this.resetBoard();
    this.resetActors();
    this.setPhase("ready", demo ? READY_STEPS : FIRST_READY_STEPS);
    if (!demo) this.emit("start");
  }

  private setPhase(p: Phase, steps = 0): void { this.phase = p; this.timer = steps; }

  private resetBoard(): void {
    for (let i = 0; i < TILES.length; i++) this.food[i] = TILES[i] === EEL || TILES[i] === FEATHER ? 1 : 0;
    this.foodLeft = EEL_COUNT + FEATHER_COUNT;
    this.eaten = 0;
    this.treat = null;
    this.treatsShown = 0;
    this.sharedCount = -1;
    this.rushOn = true;
    for (const h of this.hunters) h.eels = 0;
  }

  /** Everyone back to their starting places, as at the start of a level or after a puffin is lost. */
  private resetActors(): void {
    this.puffin = { x: PUFFIN_START.x, y: PUFFIN_START.y, dir: LEFT, bank: 0, want: -1, stall: 0, moving: false };
    const eels = this.hunters.map((h) => h.eels);
    this.hunters = KINDS.map((kind) => ({
      kind, x: HUNTER_STARTS[kind].x, y: HUNTER_STARTS[kind].y, bank: 0, scared: false, eels: eels[kind] ?? 0,
      dir: kind === FOX ? LEFT : kind === MINK ? DOWN : UP,
      state: kind === FOX ? "out" : "den",
    }));
    this.moodIndex = 0;
    this.moodClock = 0;
    this.fright = 0;
    this.chain = 0;
    this.hungry = 0;
    this.treat = null;
    this.popups = [];
  }

  get table() { return levelTable(this.level); }
  /** Whether the hunters are scattering to their corners just now (otherwise they hunt). */
  get scattering(): boolean { return this.moodIndex % 2 === 0 && this.moodIndex < moodSpans(this.level).length; }
  /** The fox's rush: 0 none, 1 or 2 as the eels run low. */
  get rush(): number {
    if (!this.rushOn) return 0;
    const t = this.table;
    return this.foodLeft <= t.rush2Eels ? 2 : this.foodLeft <= t.rush1Eels ? 1 : 0;
  }
  /** Whether a mobbed hunter shows pale this step (the terns are about to leave). */
  get flashing(): boolean {
    const flashSteps = this.table.flashes * FLASH_STEPS;
    return this.fright > 0 && this.fright <= flashSteps && (this.fright % FLASH_STEPS) < FLASH_STEPS / 2;
  }

  step(input: Input): void {
    if (input.pause && !this.demo && (this.phase === "play" || this.phase === "ready")) {
      this.paused = !this.paused;
      this.emit(this.paused ? "pause" : "resume");
    }
    if (this.paused) return;
    this.frame++;
    if (input.dir >= 0) this.puffin.want = input.dir;
    switch (this.phase) {
      case "attract":
        if (input.start) this.newGame(false);
        return;
      case "ready":
        if (--this.timer <= 0) { this.setPhase("play"); this.emit("ready"); }
        return;
      case "play":
        this.play();
        return;
      case "rout":
        if (--this.timer <= 0) { this.popups = this.popups.filter((p) => p.kind !== "rout"); this.setPhase("play"); }
        return;
      case "caught":
        if (--this.timer <= 0) { this.setPhase("dying", DYING_STEPS); this.emit("fall"); }
        return;
      case "dying":
        if (--this.timer <= 0) this.afterFall();
        return;
      case "cleared":
        if (--this.timer <= 0) this.afterClear();
        return;
      case "interlude":
        if (--this.timer <= 0) this.nextLevel();
        return;
      case "over":
        if (--this.timer <= 0) this.setPhase("attract");
        return;
    }
  }

  private afterFall(): void {
    if (this.demo) { this.demo = false; this.setPhase("attract"); return; }
    this.lives--;
    if (this.lives <= 0) {
      this.setPhase("over", OVER_STEPS);
      if (this.score > this.best) this.best = this.score;
      this.emit("over");
      return;
    }
    this.resetActors();
    this.sharedCount = 0;
    this.rushOn = false;
    this.setPhase("ready", READY_STEPS);
  }

  private afterClear(): void {
    if (this.demo) { this.demo = false; this.setPhase("attract"); return; }
    const scene = INTERLUDES[this.level];
    if (scene !== undefined) {
      this.interlude = scene;
      this.setPhase("interlude", INTERMISSION_STEPS);
      this.emit("interlude");
    } else this.nextLevel();
  }

  private nextLevel(): void {
    this.level++;
    this.interlude = -1;
    this.resetBoard();
    for (const h of this.hunters) h.eels = 0;
    this.resetActors();
    this.setPhase("ready", READY_STEPS);
  }

  // ---- Play -------------------------------------------------------------------------------------------------------

  private play(): void {
    this.timer++;
    for (const p of this.popups) if (p.kind === "treat") p.steps--;
    this.popups = this.popups.filter((p) => p.steps > 0);
    if (this.treat && --this.treat.steps <= 0) this.treat = null;

    // The scatter-and-hunt clock stands still while the terns mob.
    if (this.fright > 0) {
      if (--this.fright === 0) {
        for (const h of this.hunters) h.scared = false;
        this.emit("frightEnd");
      }
    } else {
      const spans = moodSpans(this.level);
      if (this.moodIndex < spans.length && ++this.moodClock >= spans[this.moodIndex]) {
        this.moodIndex++;
        this.moodClock = 0;
        this.reverseAll();
      }
    }

    this.movePuffin();
    if (this.eat()) return;
    if (this.touch()) return;
    this.releaseFromDen();
    for (const h of this.hunters) this.moveHunter(h);
    this.touch();
  }

  /** Every hunter out in the burrow turns back the way it came (the mood changed, or the terns came). */
  private reverseAll(): void {
    for (const h of this.hunters) if (h.state === "out") h.dir = opposite(h.dir);
  }

  private movePuffin(): void {
    const p = this.puffin;
    if (p.stall > 0) { p.stall--; p.moving = false; return; }
    const t = this.table;
    p.bank += (this.fright > 0 ? t.puffinFright : t.puffin) * SPEED_NUM;
    let moved = false;
    while (p.bank >= SPEED_DEN) {
      p.bank -= SPEED_DEN;
      if (this.puffinPixel()) moved = true;
      else { p.bank = 0; break; }
    }
    p.moving = moved;
  }

  /** Moves the puffin one pixel, turning first if the player asked and the way is open. Returns false if it is stuck. */
  private puffinPixel(): boolean {
    const p = this.puffin;
    const c = col(p.x), r = row(p.y);
    if (p.want >= 0) {
      const w = p.want as Dir;
      if (w === p.dir) p.want = -1;
      else if (w === opposite(p.dir)) { p.dir = w; p.want = -1; }
      else if (open(c + DX[w], r + DY[w])) { p.dir = w; p.want = -1; } // turns early or late cut the corner
    }
    const d = p.dir;
    const horizontal = DX[d] !== 0;
    const along = horizontal ? (p.x - mid(c)) * DX[d] : (p.y - mid(r)) * DY[d];
    const blocked = along >= 0 && !open(c + DX[d], r + DY[d]);
    // Drift back onto the middle line of the tunnel it is in, as it cuts a corner.
    let drifted = false;
    if (horizontal && p.y !== mid(r)) { p.y += p.y < mid(r) ? 1 : -1; drifted = true; }
    if (!horizontal && p.x !== mid(c)) { p.x += p.x < mid(c) ? 1 : -1; drifted = true; }
    if (blocked) return drifted;
    p.x = wrapX(p.x + DX[d]);
    p.y += DY[d];
    return true;
  }

  /** Eats what the puffin stands on. Returns true if that cleared the burrow. */
  private eat(): boolean {
    const p = this.puffin;
    const c = boardCol(p.x), r = row(p.y);
    const i = r * COLS + c;
    if (this.food[i]) {
      this.food[i] = 0;
      this.foodLeft--;
      this.eaten++;
      this.hungry = 0;
      if (TILES[i] === FEATHER) {
        this.addScore(FEATHER_POINTS);
        p.stall = FEATHER_STOP;
        this.startFright();
        this.emit("feather");
      } else {
        this.addScore(EEL_POINTS);
        p.stall = EEL_STOP;
        this.emit("eel");
      }
      this.countForDen();
      if (BONUS_AT.includes(this.eaten)) {
        this.treat = { kind: treatFor(this.level), steps: BONUS_MIN_STEPS + this.rng.int(BONUS_EXTRA_STEPS) };
        this.treatsShown++;
        this.emit("treatShown");
      }
      if (this.foodLeft === 0) {
        this.setPhase("cleared", CLEAR_PAUSE_STEPS + CLEAR_FLASH_STEPS);
        this.treat = null;
        this.emit("clear");
        return true;
      }
    } else this.hungry++;
    if (this.treat && r === row(TREAT_SPOT.y) && (c === col(TREAT_SPOT.x) || c === col(TREAT_SPOT.x) - 1)) {
      const points = TREAT_POINTS[this.treat.kind];
      this.addScore(points);
      this.popups.push({ kind: "treat", x: TREAT_SPOT.x, y: TREAT_SPOT.y, points, steps: BONUS_POINTS_STEPS });
      this.treat = null;
      this.emit("treat");
    }
    return false;
  }

  private addScore(points: number): void {
    if (this.demo) return;
    this.score += points;
    if (!this.extraGiven && this.score >= EXTRA_LIFE_AT) {
      this.extraGiven = true;
      this.lives++;
      this.emit("extra");
    }
  }

  private startFright(): void {
    this.chain = 0;
    this.reverseAll();
    const steps = this.table.frightSeconds * STEPS_PER_SECOND;
    if (steps === 0) return;
    this.fright = steps;
    for (const h of this.hunters) if (h.state !== "routed" && h.state !== "entering") h.scared = true;
  }

  /** The puffin and a hunter on the same tile: the hunter is routed if mobbed, else the puffin is caught. */
  private touch(): boolean {
    const p = this.puffin;
    const pc = boardCol(p.x), pr = row(p.y);
    for (const h of this.hunters) {
      if (h.state !== "out" && h.state !== "leaving") continue;
      if (boardCol(h.x) !== pc || row(h.y) !== pr) continue;
      if (h.scared) {
        this.chain++;
        const points = ROUT_BASE * (1 << (this.chain - 1));
        this.addScore(points);
        h.scared = false;
        h.state = "routed";
        this.popups.push({ kind: "rout", x: h.x, y: h.y, points, steps: ROUT_PAUSE_STEPS });
        this.setPhase("rout", ROUT_PAUSE_STEPS);
        this.emit("rout");
        return true;
      }
      this.setPhase("caught", CAUGHT_STEPS);
      this.treat = null;
      this.emit("caught");
      return true;
    }
    return false;
  }

  // ---- The den ----------------------------------------------------------------------------------------------------

  /** The next hunter due out of the den: the mink, then the skua, then the raven. */
  private nextInDen(): Hunter | undefined {
    return [MINK, SKUA, RAVEN].map((k) => this.hunters[k]).find((h) => h.state === "den");
  }

  private countForDen(): void {
    if (this.sharedCount >= 0) { this.sharedCount++; return; }
    const h = this.nextInDen();
    if (h) h.eels++;
  }

  private releaseFromDen(): void {
    const h = this.nextInDen();
    if (!h) return;
    if (this.sharedCount >= 0) {
      if (this.sharedCount >= SHARED_DEN_EELS[h.kind]) {
        h.state = "leaving";
        if (h.kind === RAVEN) this.sharedCount = -1;
      }
    } else if (h.eels >= denEels(this.level)[h.kind]) h.state = "leaving";
    if (h.state === "den" && this.hungry >= denPatience(this.level)) {
      h.state = "leaving";
      this.hungry = 0;
    }
    if (h.state === "leaving" && h.kind === RAVEN) this.rushOn = true;
  }

  // ---- Hunters ----------------------------------------------------------------------------------------------------

  private hunterSpeed(h: Hunter): number {
    const t = this.table;
    if (h.state === "routed" || h.state === "entering") return ROUTED_SPEED;
    if (h.state === "den" || h.state === "leaving") return DEN_SPEED;
    if (isTunnel(col(h.x), row(h.y))) return t.hunterTunnel;
    if (h.scared) return t.hunterFright;
    if (h.kind === FOX) { const r = this.rush; if (r === 2) return t.rush2; if (r === 1) return t.rush1; }
    return t.hunter;
  }

  private moveHunter(h: Hunter): void {
    h.bank += this.hunterSpeed(h) * SPEED_NUM;
    while (h.bank >= SPEED_DEN) {
      h.bank -= SPEED_DEN;
      this.hunterPixel(h);
    }
  }

  private hunterPixel(h: Hunter): void {
    switch (h.state) {
      case "den": // bob up and down
        if (h.y <= DEN_MIDDLE_Y - 4) h.dir = DOWN;
        else if (h.y >= DEN_MIDDLE_Y + 4) h.dir = UP;
        h.y += DY[h.dir];
        return;
      case "leaving":
        if (h.x !== DOOR_X) { h.dir = h.x < DOOR_X ? RIGHT : LEFT; h.x += DX[h.dir]; return; }
        if (h.y > DEN_DOOR_Y) { h.dir = UP; h.y--; return; }
        h.state = "out";
        h.dir = LEFT;
        h.x--;
        return;
      case "entering":
        if (h.x !== DOOR_X) { h.x += h.x < DOOR_X ? 1 : -1; return; }
        if (h.y < DEN_MIDDLE_Y) { h.dir = DOWN; h.y++; return; }
        h.state = "leaving";
        return;
    }
    if (atMiddle(h)) {
      const c = col(h.x), r = row(h.y);
      if (h.state === "routed" && r === DEN_DOOR_TILE.r && (c === DEN_DOOR_TILE.c || c === DEN_DOOR_TILE.c + 1)) {
        h.state = "entering";
        return;
      }
      h.dir = this.chooseWay(h, c, r);
    }
    h.x = wrapX(h.x + DX[h.dir]);
    h.y += DY[h.dir];
  }

  /** At the middle of a tile: never back the way it came; mobbed, a random open way; otherwise the way nearest its target. */
  private chooseWay(h: Hunter, c: number, r: number): Dir {
    const back = opposite(h.dir);
    const ways: Dir[] = [];
    for (const d of [UP, LEFT, DOWN, RIGHT] as Dir[]) if (d !== back && open(c + DX[d], r + DY[d])) ways.push(d);
    if (ways.length === 0) return back;
    if (h.scared && h.state === "out") {
      // A random way to start from, then the first open one in the usual order.
      const order = [UP, LEFT, DOWN, RIGHT] as Dir[];
      const first = this.rng.int(4);
      for (let k = 0; k < 4; k++) { const d = order[(first + k) % 4]; if (ways.includes(d)) return d; }
    }
    const target = this.target(h);
    let best = ways[0], bestD = Infinity;
    for (const d of ways) {
      const dd = DIST2(c + DX[d], r + DY[d], target.col, target.row);
      if (dd < bestD) { best = d; bestD = dd; }
    }
    return best;
  }

  /** The tile a hunter heads for. */
  target(h: Hunter): { col: number; row: number } {
    if (h.state === "routed") return { col: DEN_DOOR_TILE.c, row: DEN_DOOR_TILE.r };
    const p = this.puffin;
    const pc = col(p.x), pr = row(p.y);
    if (this.scattering && !(h.kind === FOX && this.rush > 0)) return CORNERS[h.kind];
    // A point some tiles ahead of the puffin; facing up, it also lands as many tiles to the left (the original's quirk).
    const ahead = (n: number) => ({ col: pc + DX[p.dir] * n - (p.dir === UP ? n : 0), row: pr + DY[p.dir] * n });
    switch (h.kind) {
      case FOX: return { col: pc, row: pr };
      case MINK: return ahead(MINK_AHEAD);
      case SKUA: {
        const pivot = ahead(SKUA_AHEAD), fox = this.hunters[FOX];
        return { col: 2 * pivot.col - col(fox.x), row: 2 * pivot.row - row(fox.y) };
      }
      default: {
        const far = DIST2(col(h.x), row(h.y), pc, pr) > RAVEN_SHY * RAVEN_SHY;
        return far ? { col: pc, row: pr } : CORNERS[h.kind];
      }
    }
  }
}
