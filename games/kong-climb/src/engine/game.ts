// The rules of King Kong, stepped 60 times a second with no drawing in it (docs/RULES.md is the spec).
// A Game is built from a seed; the page calls step(input) once a frame and draws what it finds, and the
// high-score server replays a whole game the same way (replay.ts). Every random choice goes through the
// game's own Rng, and the engine uses only + − × ÷ (and floor, min, max, abs), so every machine reaches
// exactly the same state. Sounds are read from `events` after each step.
import { Rng } from "./rng";
import { buildLevel, stagesFor, surface, W, type ItemKind, type Kind, type Ladder, type LevelDef, type Platform } from "./levels";
import * as R from "./rules";

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
}

export const NO_INPUT: Input = { left: false, right: false, up: false, down: false, jump: false };

export type Mode = "interlude" | "ready" | "play" | "dying" | "clear" | "finale" | "over";
export type HeroState = "ground" | "air" | "climb" | "dead";

export interface Hero {
  x: number;
  y: number;
  vy: number;
  dir: 1 | -1;
  state: HeroState;
  plat: number;
  ladder: Ladder | null;
  /** Sideways drift while in the air: -1, 0 or 1 times the walking speed (half that when falling off an edge). */
  drift: number;
  peakY: number;
  hammer: number;
  /** Ids of hazards cleared in the current jump. */
  cleared: number[];
  anim: number;
  moving: boolean;
  /** A rivet gap the climber has just made and is still standing in; it is safe until they leave it. */
  safeHole: number;
}

export type DrumVariant = "plain" | "blue" | "wild" | "drop";

export interface Drum {
  id: number;
  kind: "drum" | "pail";
  variant: DrumVariant;
  x: number;
  y: number;
  vx: number;
  vy: number;
  plat: number;
  mode: "roll" | "fall" | "ladder" | "bounce" | "belt";
  ladder: Ladder | null;
  lastLadder: Ladder | null;
  /** The girder a wild drum last bounced off, which it then falls through. */
  skip: number;
  spin: number;
}

export interface Spark {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  plat: number;
  mode: "walk" | "climb" | "hop";
  ladder: Ladder | null;
  lastLadder: Ladder | null;
  climbDir: number;
  think: number;
}

export interface Spring {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  onLedge: boolean;
}

export interface Hammer {
  x: number;
  /** The bottom of the hanging hammer. */
  y: number;
  taken: boolean;
}

export interface Item {
  x: number;
  y: number;
  kind: ItemKind;
  taken: boolean;
}

export interface Rivet {
  x: number;
  y: number;
  plat: number;
  removed: boolean;
}

export interface Ape {
  x: number;
  y: number;
  dir: 1 | -1;
  state: "idle" | "lift" | "shove" | "pace" | "stomp";
  t: number;
  /** What the ape is holding up to throw next. */
  holding: DrumVariant | "spring" | null;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  t: number;
}

export interface Puff {
  x: number;
  y: number;
  t: number;
}

const overlap = (ax1: number, ay1: number, ax2: number, ay2: number, bx1: number, by1: number, bx2: number, by2: number) =>
  ax1 < bx2 && bx1 < ax2 && ay1 < by2 && by1 < ay2;

export class Game {
  readonly rng: Rng;
  score = 0;
  lives = R.START_LIVES;
  level = 1;
  stageIdx = 0;
  mode: Mode = "interlude";
  modeT = 0;
  /** Frames since the game began, and since this stage (or this life on it) began. */
  frame = 0;
  stageFrames = 0;
  bonus = 0;
  bonusClock = 0;
  extraGiven = false;
  def: LevelDef;
  platforms: Platform[] = [];
  hero!: Hero;
  ape!: Ape;
  drums: Drum[] = [];
  sparks: Spark[] = [];
  springs: Spring[] = [];
  hammers: Hammer[] = [];
  items: Item[] = [];
  rivets: Rivet[] = [];
  popups: Popup[] = [];
  puffs: Puff[] = [];
  events: string[] = [];
  furnaceLit = false;
  furnaceFlare = 0;
  throwTimer = 0;
  throwsThisLife = 0;
  sparkTimer = 0;
  pailTimers: number[] = [];
  beltTimers: number[] = [];
  ladderTimers: number[] = [];
  deathCause = "";
  private nextId = 1;
  private prevJump = false;

  constructor(seed: number) {
    this.rng = new Rng(seed);
    this.def = buildLevel("girders");
    this.loadStage();
    this.mode = "interlude";
  }

  get kind(): Kind {
    return this.def.kind;
  }

  get stages(): Kind[] {
    return stagesFor(this.level);
  }

  get difficulty(): number {
    return R.difficulty(this.level, this.stageFrames);
  }

  plat(id: number): Platform {
    return this.platforms[id];
  }

  // ---- setting a stage up -------------------------------------------------------------------------------

  /** Builds the current stage afresh: on arrival and again after each lost life. */
  loadStage(): void {
    const d = buildLevel(this.stages[this.stageIdx]);
    this.def = d;
    this.platforms = d.platforms;
    for (const s of d.shafts) {
      const n = Math.floor((s.bottom - s.top) / R.LIFT_GAP) + 1;
      for (let i = 0; i < n; i++) {
        const y = s.dir < 0 ? s.bottom - i * R.LIFT_GAP : s.top + i * R.LIFT_GAP;
        this.platforms.push({ id: this.platforms.length, x1: s.x1, y1: y, x2: s.x2, y2: y, belt: 0, lift: s.dir * R.LIFT_SPEED, holes: [] });
      }
    }
    const st = d.start;
    this.hero = {
      x: st.x,
      y: surface(this.platforms[st.plat], st.x),
      vy: 0,
      dir: 1,
      state: "ground",
      plat: st.plat,
      ladder: null,
      drift: 0,
      peakY: 0,
      hammer: 0,
      cleared: [],
      anim: 0,
      moving: false,
      safeHole: -1,
    };
    this.ape = { x: d.ape.x, y: surface(this.platforms[d.ape.plat], d.ape.x), dir: 1, state: d.kind === "conveyors" ? "pace" : "idle", t: 0, holding: null };
    this.hammers = d.hammers.map((h) => ({ x: h.x, y: surface(this.platforms[h.plat], h.x) - 22, taken: false }));
    this.items = d.items.map((i) => ({ x: i.x, y: surface(this.platforms[i.plat], i.x), kind: i.kind, taken: false }));
    this.rivets = d.rivets.map((r) => ({ x: r.x, y: surface(this.platforms[r.plat], r.x), plat: r.plat, removed: false }));
    this.drums = [];
    this.springs = [];
    this.popups = [];
    this.puffs = [];
    this.sparks = [];
    for (const s of d.sparks) this.addSpark(s.x, s.plat);
    this.bonus = R.bonusStart(this.level);
    this.bonusClock = 0;
    this.stageFrames = 0;
    this.furnaceLit = d.kind === "conveyors";
    this.furnaceFlare = 0;
    this.throwTimer = 60;
    this.throwsThisLife = 0;
    this.sparkTimer = R.SPARK_GAP;
    this.pailTimers = this.platforms.map((p, i) => (p.belt !== 0 ? 40 + 50 * i : 0));
    this.beltTimers = this.platforms.map(() => R.BELT_TURN + this.rng.int(R.BELT_TURN_JITTER));
    this.ladderTimers = d.ladders.map((_, i) => (i % 2) * 120);
    this.mode = "ready";
    this.modeT = 0;
    this.prevJump = false;
  }

  private addSpark(x: number, plat: number): Spark {
    const s: Spark = {
      id: this.nextId++,
      x,
      y: surface(this.platforms[plat], x),
      vx: 0,
      vy: 0,
      dir: this.rng.next() < 0.5 ? 1 : -1,
      plat,
      mode: "walk",
      ladder: null,
      lastLadder: null,
      climbDir: 0,
      think: 0,
    };
    this.sparks.push(s);
    return s;
  }

  private nextStage(): void {
    this.stageIdx++;
    if (this.stageIdx >= this.stages.length) {
      this.stageIdx = 0;
      this.level++;
    }
    this.loadStage();
    this.mode = "interlude";
  }

  // ---- one frame ----------------------------------------------------------------------------------------

  step(input: Input): void {
    this.events = [];
    this.frame++;
    for (const p of this.popups) p.t++;
    this.popups = this.popups.filter((p) => p.t < 60);
    for (const p of this.puffs) p.t++;
    this.puffs = this.puffs.filter((p) => p.t < 24);
    const jumpPressed = input.jump && !this.prevJump;
    this.prevJump = input.jump;
    this.modeT++;

    switch (this.mode) {
      case "interlude":
        if (this.modeT >= R.INTERLUDE_FRAMES) this.setMode("ready");
        return;
      case "ready":
        this.ape.t++;
        if (this.modeT >= R.READY_FRAMES) this.setMode("play");
        return;
      case "dying":
        this.hero.anim++;
        if (this.modeT >= R.DYING_FRAMES) {
          if (this.lives <= 0) this.setMode("over");
          else this.loadStage();
        }
        return;
      case "clear":
        this.hero.anim++;
        if (this.modeT >= R.CLEAR_FRAMES) this.nextStage();
        return;
      case "finale":
        this.hero.anim++;
        if (this.modeT >= R.FINALE_FRAMES) this.nextStage();
        return;
      case "over":
        return;
      case "play":
        break;
    }

    this.stageFrames++;
    if (this.furnaceFlare > 0) this.furnaceFlare--;
    this.moveLifts();
    this.turnBelts();
    this.foldLadders();
    this.stepHero(input, jumpPressed);
    this.stepApe();
    this.stepDrums();
    this.stepSparks();
    this.stepSprings();
    this.swingHammer();
    this.checkPickups();
    this.checkHits();
    this.tickBonus();
    this.checkGoal();
  }

  private setMode(m: Mode): void {
    this.mode = m;
    this.modeT = 0;
    if (m === "play") this.events.push("go");
  }

  // ---- moving scenery -------------------------------------------------------------------------------------

  private moveLifts(): void {
    const h = this.hero;
    for (const p of this.platforms) {
      if (p.lift === 0) continue;
      const s = this.def.shafts.find((sh) => sh.x1 === p.x1) ?? this.def.shafts[0];
      const n = Math.floor((s.bottom - s.top) / R.LIFT_GAP) + 1;
      const span = n * R.LIFT_GAP;
      p.y1 += p.lift;
      if (p.lift < 0 && p.y1 < s.top - 8) p.y1 += span;
      if (p.lift > 0 && p.y1 > s.bottom + 8) p.y1 -= span;
      p.y2 = p.y1;
      if (h.state === "ground" && h.plat === p.id) {
        if (p.lift < 0 && p.y1 <= this.def.crushY) this.die("crush");
        else if (p.lift > 0 && p.y1 >= s.bottom - 2) this.startFall(0);
      }
    }
  }

  private beltSpeed(): number {
    return 0.4 + 0.05 * this.difficulty;
  }

  private turnBelts(): void {
    if (this.kind !== "conveyors") return;
    for (const p of this.platforms) {
      if (p.belt === 0) continue;
      if (--this.beltTimers[p.id] <= 0) {
        this.beltTimers[p.id] = R.BELT_TURN + this.rng.int(R.BELT_TURN_JITTER);
        p.belt = -p.belt;
        this.events.push("belt");
      }
    }
  }

  private foldLadders(): void {
    const ls = this.def.ladders;
    const cyc = R.LADDER_CYCLE;
    const total = cyc[0] + cyc[1] + cyc[2] + cyc[3];
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (!l.telescopes) continue;
      const t = (this.ladderTimers[i] = (this.ladderTimers[i] + 1) % total);
      if (t < cyc[0]) l.ext = 1;
      else if (t < cyc[0] + cyc[1]) l.ext = 1 - (t - cyc[0]) / cyc[1];
      else if (t < cyc[0] + cyc[1] + cyc[2]) l.ext = 0;
      else l.ext = (t - cyc[0] - cyc[1] - cyc[2]) / cyc[3];
    }
  }

  /** The highest point of a ladder the climber can reach right now. */
  ladderTop(l: Ladder): number {
    if (l.broken) return l.yBottom - R.BROKEN_REACH;
    if (l.telescopes) return l.yTop + (1 - l.ext) * (l.yBottom - l.yTop - 12);
    return l.yTop;
  }

  // ---- the climber ----------------------------------------------------------------------------------------

  private stepHero(input: Input, jumpPressed: boolean): void {
    const h = this.hero;
    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    h.moving = false;
    if (h.state === "ground") this.walk(input, dx, jumpPressed);
    else if (h.state === "climb") this.climb(input);
    else if (h.state === "air") this.fly();
    if (h.hammer > 0 && h.state !== "dead") {
      h.hammer--;
      if (h.hammer === 0) this.events.push("hammerdone");
    }
  }

  private inHole(p: Platform, x: number): number {
    for (let i = 0; i < p.holes.length; i++) if (x > p.holes[i][0] && x < p.holes[i][1]) return i;
    return -1;
  }

  private furnaceBlock(plat: number, x: number, from: number): number {
    const f = this.def.furnace;
    if (!f || f.plat !== plat) return x;
    const half = 12;
    if (x > f.x - half && x < f.x + half) return from <= f.x ? f.x - half : f.x + half;
    return x;
  }

  private walk(input: Input, dx: number, jumpPressed: boolean): void {
    const h = this.hero;
    const p = this.platforms[h.plat];
    const from = h.x;
    let nx = h.x;
    if (dx !== 0) {
      h.dir = dx > 0 ? 1 : -1;
      nx += dx * R.WALK;
      h.moving = true;
      h.anim++;
    }
    if (p.belt !== 0) nx += p.belt * this.beltSpeed();
    nx = Math.min(W - 6, Math.max(6, nx));
    nx = this.furnaceBlock(h.plat, nx, from);
    h.x = nx;
    if (nx < p.x1 - 1 || nx > p.x2 + 1) {
      this.startFall(dx);
      return;
    }
    h.y = surface(p, nx);
    this.pullRivets(from, nx);
    const hole = this.inHole(p, nx);
    if (hole !== h.safeHole) h.safeHole = -1;
    if (hole >= 0 && hole !== h.safeHole) {
      this.startFall(0);
      return;
    }
    if (h.hammer > 0) return;
    if (jumpPressed) this.startJump(dx);
    else if (input.up || input.down) this.tryClimb(input.up);
  }

  private startJump(dx: number): void {
    const h = this.hero;
    h.state = "air";
    h.vy = R.JUMP_V;
    h.drift = dx;
    h.peakY = h.y;
    h.cleared = [];
    h.plat = -1;
    h.safeHole = -1;
    this.events.push("jump");
  }

  private startFall(dx: number): void {
    const h = this.hero;
    h.state = "air";
    h.vy = 0;
    h.drift = dx * 0.5;
    h.peakY = h.y;
    h.cleared = [];
    h.plat = -1;
    h.safeHole = -1;
  }

  private tryClimb(up: boolean): void {
    const h = this.hero;
    for (const l of this.def.ladders) {
      if (Math.abs(l.x - h.x) > 3) continue;
      if (up && l.low === h.plat) {
        if (this.ladderTop(l) >= l.yBottom - 2) continue;
        h.y = l.yBottom;
      } else if (!up && l.high === h.plat && !l.broken && l.ext === 1) {
        h.y = l.yTop;
      } else continue;
      h.state = "climb";
      h.ladder = l;
      h.x = l.x;
      h.plat = -1;
      return;
    }
  }

  private climb(input: Input): void {
    const h = this.hero;
    const l = h.ladder as Ladder;
    const top = this.ladderTop(l);
    const v = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (v !== 0) {
      h.y += v * R.CLIMB;
      h.anim++;
      h.moving = true;
    }
    const canLeave = !l.broken && (!l.telescopes || l.ext === 1);
    if (canLeave && h.y <= l.yTop) {
      h.state = "ground";
      h.plat = l.high;
      h.y = surface(this.platforms[l.high], h.x);
      h.ladder = null;
      return;
    }
    if (h.y < top) h.y = top;
    if (h.y >= l.yBottom) {
      h.state = "ground";
      h.plat = l.low;
      h.y = surface(this.platforms[l.low], h.x);
      h.ladder = null;
    }
  }

  private fly(): void {
    const h = this.hero;
    const prevY = h.y;
    h.x += h.drift * R.WALK;
    if (h.x < 6 || h.x > W - 6) {
      h.x = h.x < 6 ? 6 : W - 6;
      h.drift = -h.drift;
      h.dir = h.dir > 0 ? -1 : 1;
    }
    h.y += h.vy;
    h.vy += R.GRAVITY;
    if (h.y < h.peakY) h.peakY = h.y;
    // Counting what passes under the climber's feet in this jump.
    for (const o of [...this.drums, ...this.sparks]) {
      if (h.cleared.includes(o.id) || Math.abs(o.x - h.x) > 5) continue;
      if (h.y < o.y - 9 && h.y > o.y - 40) h.cleared.push(o.id);
    }
    if (h.vy > 0) {
      const landed = this.landing(h.x, prevY, h.y, true);
      if (landed) {
        h.y = landed.y;
        h.plat = landed.id;
        h.state = "ground";
        h.drift = 0;
        this.events.push("land");
        if (landed.y - h.peakY > R.FATAL_FALL) {
          this.die("fall");
          return;
        }
        const n = Math.min(3, h.cleared.length);
        if (n > 0) {
          this.addScore(R.JUMP_POINTS[n], h.x, h.y - 20);
          this.events.push("over");
        }
        h.cleared = [];
        return;
      }
    }
    if (h.y > 268) this.die("fall");
  }

  /** The highest platform surface a falling thing crossed going from prevY to y at x. */
  landing(x: number, prevY: number, y: number, holesOpen = false): { id: number; y: number } | null {
    let best: { id: number; y: number } | null = null;
    for (const p of this.platforms) {
      if (x < p.x1 - 1 || x > p.x2 + 1) continue;
      if (holesOpen && this.inHole(p, x) >= 0) continue;
      const s = surface(p, x);
      const slack = p.lift < 0 ? 4 : 3;
      if (prevY <= s + slack && y >= s && (!best || s < best.y)) best = { id: p.id, y: s };
    }
    return best;
  }

  private pullRivets(from: number, to: number): void {
    const h = this.hero;
    for (const r of this.rivets) {
      if (r.removed || r.plat !== h.plat) continue;
      const lo = Math.min(from, to) - 1;
      const hi = Math.max(from, to) + 1;
      if (r.x < lo || r.x > hi) continue;
      r.removed = true;
      const p = this.platforms[r.plat];
      p.holes.push([r.x - 4, r.x + 4]);
      h.safeHole = p.holes.length - 1;
      this.addScore(R.RIVET_POINTS, r.x, r.y - 18);
      this.events.push("rivet");
    }
  }

  // ---- the ape --------------------------------------------------------------------------------------------

  private stepApe(): void {
    const a = this.ape;
    const d = this.difficulty;
    a.t++;
    switch (this.kind) {
      case "girders": {
        if (a.state === "idle" && --this.throwTimer <= 0) {
          a.state = "lift";
          a.t = 0;
          const first = this.throwsThisLife === 0;
          a.holding = first ? "drop" : this.rng.next() < R.wildChance(d) ? "wild" : this.rng.int(R.BLUE_ONE_IN) === 0 ? "blue" : "plain";
        } else if (a.state === "lift" && a.t >= 26) {
          a.state = "shove";
          a.t = 0;
          this.throwDrum(a.holding as DrumVariant);
          a.holding = null;
        } else if (a.state === "shove" && a.t >= 16) {
          a.state = "idle";
          a.t = 0;
          this.throwTimer = R.throwGap(d) + this.rng.int(R.THROW_JITTER);
        }
        break;
      }
      case "conveyors": {
        if (a.state === "pace") {
          a.x += a.dir * R.APE_PACE;
          if (a.x >= this.def.ape.maxX || a.x <= this.def.ape.minX) {
            a.x = a.x >= this.def.ape.maxX ? this.def.ape.maxX : this.def.ape.minX;
            a.dir = a.dir > 0 ? -1 : 1;
            a.state = "stomp";
            a.t = 0;
          }
        } else if (a.state === "stomp" && a.t >= 50) {
          a.state = "pace";
          a.t = 0;
        }
        this.stepPails(d);
        break;
      }
      case "elevators": {
        if (a.state === "idle" && --this.throwTimer <= 0) {
          a.state = "lift";
          a.t = 0;
          a.holding = "spring";
        } else if (a.state === "lift" && a.t >= 16) {
          a.state = "shove";
          a.t = 0;
          a.holding = null;
          const ledge = this.platforms[this.def.ape.plat];
          this.springs.push({ id: this.nextId++, x: a.x - 18, y: surface(ledge, a.x - 18), vx: -R.springSpeed(d), vy: R.SPRING_HOP, onLedge: true });
          this.events.push("spring");
        } else if (a.state === "shove" && a.t >= 12) {
          a.state = "idle";
          a.t = 0;
          this.throwTimer = R.springGap(d) + this.rng.int(R.THROW_JITTER);
        }
        break;
      }
      case "rivets": {
        if (a.state === "idle" && a.t >= 90) {
          a.state = "stomp";
          a.t = 0;
        } else if (a.state === "stomp" && a.t >= 40) {
          a.state = "idle";
          a.t = 0;
        }
        break;
      }
    }
    // Sparks appear from the furnace, or at the spawn points, while there is room for one more.
    if (this.kind !== "girders" && --this.sparkTimer <= 0) {
      this.sparkTimer = R.SPARK_GAP - 30 * d;
      if (this.sparks.length < R.sparkCap(d)) {
        if (this.def.furnace) this.sparkFromFurnace();
        else if (this.def.sparkSpawns.length > 0) {
          const s = this.def.sparkSpawns[this.rng.int(this.def.sparkSpawns.length)];
          this.addSpark(s.x, s.plat);
          this.events.push("spark");
        }
      }
    }
  }

  private throwDrum(variant: DrumVariant): void {
    const a = this.ape;
    const p = this.def.ape.plat;
    const x = a.x + 20;
    this.throwsThisLife++;
    const drum: Drum = {
      id: this.nextId++,
      kind: "drum",
      variant,
      x,
      y: surface(this.platforms[p], x),
      vx: 0,
      vy: 0,
      plat: p,
      mode: "roll",
      ladder: null,
      lastLadder: null,
      skip: -1,
      spin: 0,
    };
    if (variant === "drop") {
      drum.x = a.x + 6;
      drum.y = a.y - 18;
      drum.mode = "fall";
      drum.plat = -1;
      drum.skip = -2; // falls through every girder down to the floor
    } else if (variant === "wild") {
      drum.mode = "bounce";
      drum.vx = this.hero.x > x ? 0.7 : -0.7;
      drum.vy = -1;
      drum.plat = -1;
      drum.skip = p;
    }
    this.drums.push(drum);
    this.events.push("throw");
  }

  private stepPails(d: number): void {
    for (const p of this.platforms) {
      if (p.belt === 0) continue;
      if (--this.pailTimers[p.id] > 0) continue;
      this.pailTimers[p.id] = R.pailGap(d) * 2 + this.rng.int(R.pailGap(d) * 2);
      const x = p.belt > 0 ? p.x1 + 4 : p.x2 - 4;
      this.drums.push({ id: this.nextId++, kind: "pail", variant: "plain", x, y: p.y1, vx: 0, vy: 0, plat: p.id, mode: "belt", ladder: null, lastLadder: null, skip: -1, spin: 0 });
    }
  }

  // ---- drums and pails ------------------------------------------------------------------------------------

  private stepDrums(): void {
    const d = this.difficulty;
    const speed = R.rollSpeed(d);
    const keep: Drum[] = [];
    const h = this.hero;
    for (const b of this.drums) {
      b.spin++;
      if (b.mode === "belt") {
        const p = this.platforms[b.plat];
        b.x += p.belt * this.beltSpeed();
        if (b.x < p.x1 - 2 || b.x > p.x2 + 2) continue; // into the chute at the belt's end
        keep.push(b);
        continue;
      }
      if (b.mode === "roll") {
        const p = this.platforms[b.plat];
        const dir = p.y2 > p.y1 ? 1 : -1;
        const prevX = b.x;
        b.vx = dir;
        b.x += dir * speed;
        if (b.x < p.x1 || b.x > p.x2) {
          b.mode = "fall";
          b.vx = dir * 0.6;
          b.vy = 0;
          b.plat = -1;
          b.lastLadder = null;
        } else {
          b.y = surface(p, b.x);
          const f = this.def.furnace;
          if (f && f.plat === b.plat && (dir < 0 ? b.x <= f.x + 8 : b.x >= f.x - 8)) {
            this.intoFurnace(b);
            continue;
          }
          if (this.takeLadder(b, prevX, d, h)) this.events.push("ladderdrum");
        }
      } else if (b.mode === "ladder") {
        const l = b.ladder as Ladder;
        b.y += 0.8;
        if (b.y >= l.yBottom) {
          b.mode = "roll";
          b.plat = l.low;
          b.y = surface(this.platforms[l.low], b.x);
          b.ladder = null;
          b.lastLadder = l;
        }
      } else {
        // Falling off a girder's end, dropped straight down, or bouncing wild.
        const prevY = b.y;
        b.x += b.vx;
        b.y += b.vy;
        b.vy += R.GRAVITY;
        if (b.x < 6 || b.x > W - 6) b.vx = -b.vx;
        if (b.vy > 0) {
          const landed = this.landing(b.x, prevY, b.y);
          if (landed && this.platforms[landed.id].lift === 0) {
            const onFloor = landed.id === 0;
            if (b.mode === "bounce" && !onFloor && landed.id !== b.skip) {
              b.skip = landed.id;
              b.y = landed.y;
              b.vy = -1.1;
              b.vx = h.x > b.x ? Math.abs(b.vx) : -Math.abs(b.vx);
              this.events.push("bounce");
            } else if (b.skip === -2 && !onFloor) {
              // the dropped drum keeps falling
            } else if (b.mode === "fall" || onFloor) {
              b.mode = "roll";
              b.plat = landed.id;
              b.y = landed.y;
              b.vx = 0;
              b.vy = 0;
              b.skip = -1;
            }
          }
        }
      }
      if (b.y > 272) continue;
      keep.push(b);
    }
    this.drums = keep;
  }

  private takeLadder(b: Drum, prevX: number, d: number, h: Hero): boolean {
    for (const l of this.def.ladders) {
      if (l.high !== b.plat || l === b.lastLadder) continue;
      const lo = Math.min(prevX, b.x);
      const hi = Math.max(prevX, b.x);
      if (l.x < lo || l.x > hi) continue;
      b.lastLadder = l;
      const chasing = h.y > b.y + 8 && Math.abs(h.x - l.x) < 48;
      if (this.rng.next() < R.ladderChance(d, chasing)) {
        b.mode = "ladder";
        b.ladder = l;
        b.x = l.x;
        return true;
      }
      return false;
    }
    return false;
  }

  private intoFurnace(b: Drum): void {
    const first = !this.furnaceLit;
    this.furnaceLit = true;
    this.furnaceFlare = 40;
    this.events.push("furnace");
    if (first || b.variant !== "plain") {
      if (this.sparks.length < R.sparkCap(this.difficulty)) this.sparkFromFurnace();
    }
  }

  private sparkFromFurnace(): void {
    const f = this.def.furnace;
    if (!f) return;
    const s = this.addSpark(f.x, f.plat);
    s.mode = "hop";
    s.y = surface(this.platforms[f.plat], f.x) - 16;
    s.vy = -1.4;
    s.vx = this.kind === "girders" ? 0.6 : s.dir * 0.8;
    this.furnaceFlare = 40;
    this.events.push("spark");
  }

  // ---- sparks ---------------------------------------------------------------------------------------------

  private stepSparks(): void {
    const h = this.hero;
    const d = this.difficulty;
    const speed = R.sparkSpeed(d);
    for (const s of this.sparks) {
      if (s.mode === "hop") {
        const prevY = s.y;
        s.x += s.vx;
        s.y += s.vy;
        s.vy += R.GRAVITY;
        if (s.vy > 0) {
          const landed = this.landing(s.x, prevY, s.y, true);
          if (landed && this.platforms[landed.id].lift === 0) {
            s.mode = "walk";
            s.plat = landed.id;
            s.y = landed.y;
            s.dir = s.vx >= 0 ? 1 : -1;
          }
        }
        if (s.y > 270) s.y = 270;
        continue;
      }
      if (s.mode === "climb") {
        const l = s.ladder as Ladder;
        s.y += s.climbDir * 0.45;
        if (s.climbDir < 0 && s.y <= l.yTop) {
          s.mode = "walk";
          s.plat = l.high;
          s.y = surface(this.platforms[l.high], s.x);
        } else if (s.climbDir > 0 && s.y >= l.yBottom) {
          s.mode = "walk";
          s.plat = l.low;
          s.y = surface(this.platforms[l.low], s.x);
        }
        continue;
      }
      const p = this.platforms[s.plat];
      if (--s.think <= 0) {
        s.think = 30 + this.rng.int(50);
        const chase = this.rng.next() < 0.4 + 0.08 * d;
        s.dir = chase ? (h.x > s.x ? 1 : -1) : this.rng.next() < 0.5 ? 1 : -1;
      }
      const prevX = s.x;
      let nx = s.x + s.dir * speed + p.belt * this.beltSpeed();
      if (nx < p.x1 + 3 || nx > p.x2 - 3 || this.inHole(p, nx) >= 0 || this.furnaceBlock(s.plat, nx, prevX) !== nx) {
        s.dir = s.dir > 0 ? -1 : 1;
        nx = Math.min(p.x2 - 3, Math.max(p.x1 + 3, prevX));
      }
      s.x = nx;
      s.y = surface(p, s.x);
      if (s.lastLadder && Math.abs(s.lastLadder.x - s.x) > 8) s.lastLadder = null;
      for (const l of this.def.ladders) {
        if (l.broken || l.ext !== 1 || l === s.lastLadder) continue;
        if (l.x < Math.min(prevX, s.x) - 0.01 || l.x > Math.max(prevX, s.x) + 0.01) continue;
        const up = l.low === s.plat;
        const down = l.high === s.plat;
        if (!up && !down) continue;
        s.lastLadder = l;
        const heroAbove = h.y < s.y - 8;
        const chance = up ? (heroAbove ? 0.5 : 0.12) : heroAbove ? 0.05 : 0.4;
        if (this.rng.next() < chance) {
          s.mode = "climb";
          s.ladder = l;
          s.climbDir = up ? -1 : 1;
          s.x = l.x;
        }
        break;
      }
    }
    this.sparks = this.sparks.filter((s) => s.y < 270);
  }

  private stepSprings(): void {
    if (this.springs.length === 0) return;
    const ledge = this.platforms[this.def.ape.plat];
    const keep: Spring[] = [];
    for (const s of this.springs) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += R.GRAVITY;
      if (s.onLedge && s.x < ledge.x1) {
        s.onLedge = false;
        s.vx = 0;
      }
      if (s.onLedge && s.vy > 0 && s.y >= surface(ledge, s.x)) {
        s.y = surface(ledge, s.x);
        s.vy = R.SPRING_HOP;
        this.events.push("boing");
      }
      if (s.y < 272) keep.push(s);
    }
    this.springs = keep;
  }

  // ---- hammer, pick-ups, hits -----------------------------------------------------------------------------

  /** Whether the hammer is raised (true) or swung down in front (false) this frame. */
  get hammerUp(): boolean {
    return Math.floor(this.frame / 9) % 2 === 0;
  }

  private swingHammer(): void {
    const h = this.hero;
    if (h.hammer <= 0 || h.state === "dead" || h.state === "climb") return;
    const box = this.hammerUp ? [h.x - 7, h.y - 30, h.x + 7, h.y - 12] : h.dir > 0 ? [h.x + 2, h.y - 12, h.x + 18, h.y] : [h.x - 18, h.y - 12, h.x - 2, h.y];
    const hit = (x: number, y: number, hw: number, hh: number) => overlap(box[0], box[1], box[2], box[3], x - hw, y - hh, x + hw, y);
    this.drums = this.drums.filter((b) => {
      if (!hit(b.x, b.y, 5, 10)) return true;
      this.smash(b.x, b.y, b.kind === "drum" && b.variant === "plain" ? R.SMASH_PLAIN : this.oddPoints());
      return false;
    });
    this.sparks = this.sparks.filter((s) => {
      if (!hit(s.x, s.y, 5, 10)) return true;
      this.smash(s.x, s.y, this.oddPoints());
      return false;
    });
  }

  private oddPoints(): number {
    return R.SMASH_ODD[this.rng.int(R.SMASH_ODD.length)];
  }

  private smash(x: number, y: number, pts: number): void {
    this.puffs.push({ x, y: y - 5, t: 0 });
    this.addScore(pts, x, y - 14);
    this.events.push("smash");
  }

  private checkPickups(): void {
    const h = this.hero;
    if (h.state === "dead") return;
    for (const m of this.hammers) {
      if (m.taken || h.hammer > 0 || h.state === "climb") continue;
      if (overlap(h.x - 4, h.y - 16, h.x + 4, h.y, m.x - 4, m.y - 12, m.x + 4, m.y)) {
        m.taken = true;
        h.hammer = R.HAMMER_FRAMES;
        this.events.push("hammer");
      }
    }
    for (const it of this.items) {
      if (it.taken || Math.abs(it.x - h.x) > 7 || Math.abs(it.y - h.y) > 10) continue;
      it.taken = true;
      this.addScore(R.ITEM_POINTS[Math.min(2, this.level - 1)], it.x, it.y - 16);
      this.events.push("item");
    }
  }

  private checkHits(): void {
    const h = this.hero;
    if (h.state === "dead" || this.mode !== "play") return;
    const hx1 = h.x - 3;
    const hx2 = h.x + 3;
    const hy1 = h.y - 13;
    const hy2 = h.y - 1;
    const touches = (x: number, y: number, hw: number, hh: number) => overlap(hx1, hy1, hx2, hy2, x - hw, y - hh, x + hw, y);
    for (const b of this.drums) if (touches(b.x, b.y, 4, b.kind === "pail" ? 7 : 9)) return this.die(b.kind);
    for (const s of this.sparks) if (touches(s.x, s.y, 4, 10)) return this.die("spark");
    for (const s of this.springs) if (touches(s.x, s.y, 5, 10)) return this.die("spring");
    const a = this.ape;
    if (touches(a.x, a.y, 13, 28)) return this.die("ape");
    const f = this.def.furnace;
    if (f && this.furnaceLit) {
      const fy = surface(this.platforms[f.plat], f.x);
      if (touches(f.x, fy - 14, 7, 10)) return this.die("burn");
    }
  }

  private tickBonus(): void {
    if (++this.bonusClock < R.bonusTick(this.level)) return;
    this.bonusClock = 0;
    this.bonus = Math.max(0, this.bonus - 100);
    if (this.bonus === R.BONUS_WARN) this.events.push("hurry");
    if (this.bonus === 0) this.die("time");
  }

  private checkGoal(): void {
    if (this.mode !== "play") return;
    const h = this.hero;
    const g = this.def.goal;
    if (g !== null) {
      if (h.state !== "ground" || h.plat !== g) return;
      this.mode = "clear";
    } else {
      if (this.rivets.length === 0 || this.rivets.some((r) => !r.removed)) return;
      this.mode = "finale";
    }
    this.modeT = 0;
    h.hammer = 0;
    this.drums = [];
    this.sparks = [];
    this.springs = [];
    this.addScore(this.bonus, h.x, h.y - 24);
    this.events.push(this.mode === "finale" ? "finale" : "clear");
  }

  // ---- score and lives ------------------------------------------------------------------------------------

  addScore(n: number, x: number, y: number): void {
    if (n <= 0) return;
    this.score += n;
    this.popups.push({ x, y, text: String(n), t: 0 });
    if (!this.extraGiven && this.score >= R.EXTRA_LIFE) {
      this.extraGiven = true;
      this.lives++;
      this.events.push("extra");
    }
  }

  die(cause: string): void {
    if (this.mode !== "play") return;
    this.mode = "dying";
    this.modeT = 0;
    this.hero.state = "dead";
    this.hero.hammer = 0;
    this.hero.anim = 0;
    this.deathCause = cause;
    this.lives--;
    this.events.push("death");
  }

  /** The height in metres of the stage being played. */
  get meters(): number {
    return this.def.meters;
  }
}
