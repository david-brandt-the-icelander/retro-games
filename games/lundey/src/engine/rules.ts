// Every number Gobble Gobble plays by. The game takes 60 steps a second. Positions are whole pixels on the
// 224 × 248 board (28 × 31 tiles of 8 × 8); speeds are percentages of the full speed, 75 pixels a second.
// The tables follow the timing of the 1980 arcade maze chase that inspired the game (docs/RULES.md): they are
// rules and numbers, restated here in our own words and layout.

export const STEPS_PER_SECOND = 60;
export const TILE = 8;
export const COLS = 28;
export const ROWS = 31;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

/** The four ways to go. Their order is also the order a hunter prefers when two ways are equally good. */
export const UP = 0, LEFT = 1, DOWN = 2, RIGHT = 3;
export type Dir = 0 | 1 | 2 | 3;
export const DX = [0, -1, 0, 1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;

/** Movement: each step a mover banks `percent × SPEED_NUM` and moves one pixel for every SPEED_DEN banked. */
export const SPEED_NUM = 5;
export const SPEED_DEN = 400;

/** The four hunters, in the order they are listed, numbered and let out of the den. */
export const FOX = 0, MINK = 1, SKUA = 2, RAVEN = 3;
export type HunterKind = 0 | 1 | 2 | 3;
export const KINDS: readonly HunterKind[] = [FOX, MINK, SKUA, RAVEN];

/** Each hunter's home corner, which it heads for while it scatters (tiles; some lie off the board). */
export const CORNERS: readonly { col: number; row: number }[] = [
  { col: 25, row: -3 }, // fox: top right
  { col: 2, row: -3 }, // mink: top left
  { col: 27, row: 31 }, // skua: bottom right
  { col: 0, row: 31 }, // raven: bottom left
];
/** How far ahead of the puffin the mink aims, and the skua takes its bearing from, in tiles. */
export const MINK_AHEAD = 4;
export const SKUA_AHEAD = 2;
/** The raven hunts only while it is farther than this from the puffin (tiles, compared squared). */
export const RAVEN_SHY = 8;

/** Points. */
export const EEL_POINTS = 10;
export const FEATHER_POINTS = 50;
/** For each hunter routed during one feather: 200, 400, 800, 1600. */
export const ROUT_BASE = 200;
export const EXTRA_LIFE_AT = 10_000;
export const START_LIVES = 3;

/** Steps the puffin stands still after eating, for an eel and for a feather. */
export const EEL_STOP = 1;
export const FEATHER_STOP = 3;

/** Phase lengths, in steps. */
export const FIRST_READY_STEPS = 252; // the start tune plays through
export const READY_STEPS = 120;
export const CAUGHT_STEPS = 60;
export const DYING_STEPS = 96;
export const ROUT_PAUSE_STEPS = 60;
export const CLEAR_PAUSE_STEPS = 60;
export const CLEAR_FLASH_STEPS = 120;
export const INTERMISSION_STEPS = 360;
export const OVER_STEPS = 180;
export const BONUS_POINTS_STEPS = 120;
/** One flash of a fading hunter: half of it pale, half of it its mobbed colour. */
export const FLASH_STEPS = 28;

/** Treats: they appear when this many eels have been eaten on a level, below the den, for 9 to 10 seconds. */
export const BONUS_AT: readonly number[] = [70, 170];
export const BONUS_MIN_STEPS = 9 * STEPS_PER_SECOND;
export const BONUS_EXTRA_STEPS = STEPS_PER_SECOND; // a random 0 to 59 more
/** The treats, by level: herring, crab, mussel, starfish, urchin, lobster, pearl, golden egg. */
export const TREATS = ["herring", "crab", "mussel", "starfish", "urchin", "lobster", "pearl", "egg"] as const;
export type Treat = (typeof TREATS)[number];
const TREAT_BY_LEVEL: Treat[] = ["herring", "crab", "mussel", "mussel", "starfish", "starfish", "urchin", "urchin", "lobster", "lobster", "pearl", "pearl"];
export const TREAT_POINTS: Record<Treat, number> = { herring: 100, crab: 300, mussel: 500, starfish: 700, urchin: 1000, lobster: 2000, pearl: 3000, egg: 5000 };
export const treatFor = (level: number): Treat => TREAT_BY_LEVEL[level - 1] ?? "egg";

/** The levels after which a short interlude plays, and which of the three. */
export const INTERLUDES: Record<number, number> = { 2: 0, 5: 1, 9: 2, 13: 2, 17: 2 };

/** One level's speeds (percent) and fright. */
export interface LevelTable {
  puffin: number; puffinFright: number;
  hunter: number; hunterTunnel: number; hunterFright: number;
  /** When this few eels are left the fox speeds up, twice. */
  rush1Eels: number; rush1: number; rush2Eels: number; rush2: number;
  /** How long the terns mob the hunters, in seconds, and how many times the hunters flash before it ends. */
  frightSeconds: number; flashes: number;
}
const T = (puffin: number, puffinFright: number, hunter: number, hunterTunnel: number, hunterFright: number,
  rush1Eels: number, rush1: number, rush2Eels: number, rush2: number, frightSeconds: number, flashes: number): LevelTable =>
  ({ puffin, puffinFright, hunter, hunterTunnel, hunterFright, rush1Eels, rush1, rush2Eels, rush2, frightSeconds, flashes });
const LEVELS: LevelTable[] = [
  T(80, 90, 75, 40, 50, 20, 80, 10, 85, 6, 5),
  T(90, 95, 85, 45, 55, 30, 90, 15, 95, 5, 5),
  T(90, 95, 85, 45, 55, 40, 90, 20, 95, 4, 5),
  T(90, 95, 85, 45, 55, 40, 90, 20, 95, 3, 5),
  T(100, 100, 95, 50, 60, 40, 100, 20, 105, 2, 5),
  T(100, 100, 95, 50, 60, 50, 100, 25, 105, 5, 5),
  T(100, 100, 95, 50, 60, 50, 100, 25, 105, 2, 5),
  T(100, 100, 95, 50, 60, 50, 100, 25, 105, 2, 5),
  T(100, 100, 95, 50, 60, 60, 100, 30, 105, 1, 3),
  T(100, 100, 95, 50, 60, 60, 100, 30, 105, 5, 5),
  T(100, 100, 95, 50, 60, 60, 100, 30, 105, 2, 5),
  T(100, 100, 95, 50, 60, 80, 100, 40, 105, 1, 3),
  T(100, 100, 95, 50, 60, 80, 100, 40, 105, 1, 3),
  T(100, 100, 95, 50, 60, 80, 100, 40, 105, 3, 5),
  T(100, 100, 95, 50, 60, 100, 100, 50, 105, 1, 3),
  T(100, 100, 95, 50, 60, 100, 100, 50, 105, 1, 3),
  T(100, 100, 95, 50, 60, 100, 100, 50, 105, 0, 0),
  T(100, 100, 95, 50, 60, 100, 100, 50, 105, 1, 3),
  T(100, 100, 95, 50, 60, 120, 100, 60, 105, 0, 0),
  T(100, 100, 95, 50, 60, 120, 100, 60, 105, 0, 0),
];
const LATE = T(90, 90, 95, 50, 60, 120, 100, 60, 105, 0, 0);
export const levelTable = (level: number): LevelTable => LEVELS[level - 1] ?? LATE;

/** Routed hunters run home at this speed. */
export const ROUTED_SPEED = 160;
/** Hunters move at this speed inside the den and on the way out of it. */
export const DEN_SPEED = 50;

/**
 * When hunters scatter to their corners and when they hunt: alternating spans in steps, scatter first; the last
 * span lasts for ever. The clock stops while the terns mob them.
 */
const S = STEPS_PER_SECOND;
export function moodSpans(level: number): number[] {
  if (level === 1) return [7 * S, 20 * S, 7 * S, 20 * S, 5 * S, 20 * S, 5 * S];
  if (level <= 4) return [7 * S, 20 * S, 7 * S, 20 * S, 5 * S, 1033 * S, 1];
  return [5 * S, 20 * S, 5 * S, 20 * S, 5 * S, 1037 * S, 1];
}

/** Leaving the den: each hunter's own count of eels, counted while it is the next to go (mink, skua, raven). */
export function denEels(level: number): readonly number[] {
  if (level === 1) return [0, 0, 30, 60];
  if (level === 2) return [0, 0, 0, 50];
  return [0, 0, 0, 0];
}
/** After the puffin is caught, one shared count lets them out instead: the mink at 7, the skua at 17, the raven at 32. */
export const SHARED_DEN_EELS: readonly number[] = [0, 7, 17, 32];
/** If the puffin eats nothing for this long, the next hunter in the den comes out anyway. */
export const denPatience = (level: number): number => (level <= 4 ? 4 * S : 3 * S);
