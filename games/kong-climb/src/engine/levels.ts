// The four stages of King Kong, as data: platforms (sloped girders, belts, lifts), ladders and where
// everything starts. Every layout here was designed for this game (docs/DESIGN.md, "Stages"): the split
// girder, the furnace at the far end of the floor, the patrolling ape, the island route over the lift
// shafts and the stepped rivet pyramid are its own. The screen is 224 × 256 and y grows downward; a
// thing's y is where its feet are.

export const W = 224;
export const H = 256;

export type Kind = "girders" | "conveyors" | "elevators" | "rivets";

export interface Platform {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Which way a belt runs: 1 to the right, -1 to the left, 0 for a plain girder (its speed: rules.ts). */
  belt: number;
  /** A lift's speed in pixels a frame (negative is up); 0 for a fixed platform. */
  lift: number;
  /** Gaps left by pulled rivets, as [left, right] pairs. */
  holes: [number, number][];
}

export interface Ladder {
  x: number;
  /** The platform at the ladder's foot (lower on the screen) and the one at its head. */
  low: number;
  high: number;
  /** A broken ladder has a gap: the climber can go only a few rungs up from the foot. */
  broken: boolean;
  /** A telescoping ladder slides its upper part down and up again (the belt stage). */
  telescopes: boolean;
  yTop: number;
  yBottom: number;
  /** How far a telescoping ladder is out, 1 = all the way up, 0 = folded down. */
  ext: number;
}

export type ItemKind = "camera" | "satchel" | "scarf";

export interface Spot {
  x: number;
  plat: number;
}

/** A lift shaft: lifts travel the shaft in one direction and come round again at the other end. */
export interface Shaft {
  x1: number;
  x2: number;
  /** -1 rises, 1 sinks. */
  dir: -1 | 1;
  top: number;
  bottom: number;
}

export interface LevelDef {
  kind: Kind;
  /** The height the stage stands for, in metres. */
  meters: number;
  platforms: Platform[];
  ladders: Ladder[];
  start: Spot;
  ape: Spot & { minX: number; maxX: number };
  captive: Spot;
  /** Reaching this platform wins the stage (null: pull every rivet instead). */
  goal: number | null;
  hammers: Spot[];
  items: (Spot & { kind: ItemKind })[];
  rivets: Spot[];
  sparks: Spot[];
  /** Where new sparks may appear (besides the furnace). */
  sparkSpawns: Spot[];
  /** The furnace: on the floor of the girder stage, in the middle of the belt stage. */
  furnace: Spot | null;
  shafts: Shaft[];
  /** A lift carried this high crushes whoever rides it (elevator stage). */
  crushY: number;
}

function plat(id: number, x1: number, y1: number, x2: number, y2: number, belt = 0, lift = 0): Platform {
  return { id, x1, y1, x2, y2, belt, lift, holes: [] };
}

/** The y of a platform's surface at x. */
export function surface(p: Platform, x: number): number {
  if (p.x2 === p.x1) return p.y1;
  return p.y1 + ((p.y2 - p.y1) * (x - p.x1)) / (p.x2 - p.x1);
}

type LadderRow = [low: number, high: number, x: number, flag?: "broken" | "telescopes"];

function ladders(ps: Platform[], rows: LadderRow[]): Ladder[] {
  return rows.map(([low, high, x, flag]) => ({
    x,
    low,
    high,
    broken: flag === "broken",
    telescopes: flag === "telescopes",
    yTop: surface(ps[high], x),
    yBottom: surface(ps[low], x),
    ext: 1,
  }));
}

const empty = { rivets: [] as Spot[], sparks: [] as Spot[], sparkSpawns: [] as Spot[], shafts: [] as Shaft[], crushY: 0 };

/** 25 m: sloped girders, one of them split in two; the furnace waits at the left end of the floor. */
function girders(): LevelDef {
  const platforms = [
    plat(0, 0, 247, 224, 241), // the floor, falling to the left, where the furnace is
    plat(1, 0, 207, 208, 213),
    plat(2, 16, 181, 224, 173),
    plat(3, 0, 139, 96, 144), // the split girder: its left half...
    plat(4, 124, 145, 208, 149), // ...and its right half, with a drop between
    plat(5, 16, 113, 224, 105),
    plat(6, 0, 73, 200, 79), // the ape's girder
    plat(7, 144, 47, 208, 47), // the captive's perch
  ];
  return {
    kind: "girders",
    meters: 25,
    platforms,
    ladders: ladders(platforms, [
      [0, 1, 184],
      [0, 1, 88, "broken"],
      [1, 2, 40],
      [1, 2, 120],
      [1, 2, 168, "broken"],
      [2, 3, 64],
      [2, 4, 176],
      [2, 4, 140, "broken"],
      [3, 5, 32],
      [3, 5, 80, "broken"],
      [4, 5, 192],
      [5, 6, 96],
      [5, 6, 160],
      [5, 6, 128, "broken"],
      [6, 7, 184],
    ]),
    start: { x: 64, plat: 0 },
    ape: { x: 28, plat: 6, minX: 28, maxX: 28 },
    captive: { x: 164, plat: 7 },
    goal: 7,
    hammers: [
      { x: 200, plat: 2 },
      { x: 48, plat: 5 },
    ],
    items: [
      { x: 140, plat: 1, kind: "satchel" },
      { x: 164, plat: 4, kind: "scarf" },
      { x: 140, plat: 6, kind: "camera" },
    ],
    furnace: { x: 14, plat: 0 },
    ...empty,
  };
}

/** 50 m: belts that carry pails, a furnace in the middle girder, telescoping ladders and a pacing ape. */
function conveyors(): LevelDef {
  const platforms = [
    plat(0, 0, 246, 224, 246),
    plat(1, 16, 210, 208, 210, 1),
    plat(2, 0, 174, 224, 174), // the furnace stands in the middle of this one
    plat(3, 24, 138, 200, 138, -1),
    plat(4, 0, 102, 100, 102, 1),
    plat(5, 124, 102, 224, 102, -1),
    plat(6, 0, 66, 224, 66), // the ape paces here
    plat(7, 24, 38, 64, 38), // the captive's perch
  ];
  return {
    kind: "conveyors",
    meters: 50,
    platforms,
    ladders: ladders(platforms, [
      [0, 1, 32],
      [0, 1, 192],
      [1, 2, 64],
      [1, 2, 160],
      [2, 3, 40],
      [2, 3, 184],
      [3, 4, 72],
      [3, 5, 152],
      [4, 6, 16, "telescopes"],
      [5, 6, 208, "telescopes"],
      [6, 7, 44],
    ]),
    start: { x: 112, plat: 0 },
    ape: { x: 120, plat: 6, minX: 80, maxX: 196 },
    captive: { x: 36, plat: 7 },
    goal: 7,
    hammers: [
      { x: 24, plat: 2 },
      { x: 200, plat: 5 },
    ],
    items: [
      { x: 112, plat: 1, kind: "satchel" },
      { x: 200, plat: 2, kind: "camera" },
      { x: 60, plat: 4, kind: "scarf" },
    ],
    furnace: { x: 112, plat: 2 },
    rivets: [],
    sparks: [],
    sparkSpawns: [],
    shafts: [],
    crushY: 0,
  };
}

/** 75 m: islands over two lift shafts, one rising and one sinking; the ape sends springs along the top. */
function elevators(): LevelDef {
  const platforms = [
    plat(0, 160, 246, 224, 246), // where the climber starts
    plat(1, 0, 246, 40, 246),
    plat(2, 148, 200, 224, 200),
    plat(3, 80, 140, 112, 140), // the island between the shafts
    plat(4, 76, 104, 112, 104),
    plat(5, 0, 170, 48, 170),
    plat(6, 0, 120, 48, 120),
    plat(7, 0, 84, 40, 84),
    plat(8, 144, 70, 224, 70), // the ape's ledge
    plat(9, 0, 46, 60, 46), // the captive's perch
  ];
  return {
    kind: "elevators",
    meters: 75,
    platforms,
    ladders: ladders(platforms, [
      [0, 2, 200],
      [3, 4, 96],
      [1, 5, 24],
      [5, 6, 24],
      [6, 7, 16],
      [7, 9, 32],
    ]),
    start: { x: 200, plat: 0 },
    ape: { x: 200, plat: 8, minX: 200, maxX: 200 },
    captive: { x: 20, plat: 9 },
    goal: 9,
    hammers: [],
    items: [
      { x: 212, plat: 2, kind: "satchel" },
      { x: 86, plat: 4, kind: "scarf" },
      { x: 10, plat: 6, kind: "camera" },
    ],
    rivets: [],
    sparks: [
      { x: 100, plat: 3 },
      { x: 36, plat: 5 },
    ],
    sparkSpawns: [],
    furnace: null,
    shafts: [
      { x1: 120, x2: 136, dir: -1, top: 64, bottom: 252 },
      { x1: 56, x2: 72, dir: 1, top: 64, bottom: 252 },
    ],
    crushY: 76,
  };
}

/** 100 m: a stepped pyramid held by eight rivets; pull them all and the ape's floor gives way. */
function rivets(): LevelDef {
  const platforms = [
    plat(0, 0, 246, 224, 246),
    plat(1, 16, 206, 208, 206),
    plat(2, 24, 166, 200, 166),
    plat(3, 32, 126, 192, 126),
    plat(4, 40, 86, 184, 86),
    plat(5, 88, 54, 136, 54), // the captive's perch, out of reach
  ];
  return {
    kind: "rivets",
    meters: 100,
    platforms,
    ladders: ladders(platforms, [
      [0, 1, 24],
      [0, 1, 112],
      [0, 1, 200],
      [1, 2, 32],
      [1, 2, 120],
      [1, 2, 192],
      [2, 3, 40],
      [2, 3, 104],
      [2, 3, 184],
      [3, 4, 48],
      [3, 4, 176],
    ]),
    start: { x: 64, plat: 0 },
    ape: { x: 112, plat: 4, minX: 112, maxX: 112 },
    captive: { x: 112, plat: 5 },
    goal: null,
    hammers: [
      { x: 152, plat: 1 },
      { x: 80, plat: 3 },
    ],
    items: [
      { x: 160, plat: 0, kind: "camera" },
      { x: 96, plat: 2, kind: "satchel" },
      { x: 136, plat: 3, kind: "scarf" },
    ],
    rivets: [
      { x: 52, plat: 1 },
      { x: 172, plat: 1 },
      { x: 60, plat: 2 },
      { x: 164, plat: 2 },
      { x: 68, plat: 3 },
      { x: 156, plat: 3 },
      { x: 76, plat: 4 },
      { x: 148, plat: 4 },
    ],
    sparks: [
      { x: 100, plat: 1 },
      { x: 144, plat: 3 },
    ],
    sparkSpawns: [
      { x: 8, plat: 0 },
      { x: 216, plat: 0 },
    ],
    furnace: null,
    shafts: [],
    crushY: 0,
  };
}

export function buildLevel(kind: Kind): LevelDef {
  switch (kind) {
    case "girders":
      return girders();
    case "conveyors":
      return conveyors();
    case "elevators":
      return elevators();
    case "rivets":
      return rivets();
  }
}

/** The stages of each level, bottom to top: two at first, then three, four, five and six. */
export function stagesFor(level: number): Kind[] {
  if (level <= 1) return ["girders", "rivets"];
  if (level === 2) return ["girders", "elevators", "rivets"];
  if (level === 3) return ["girders", "conveyors", "elevators", "rivets"];
  if (level === 4) return ["girders", "conveyors", "girders", "elevators", "rivets"];
  return ["girders", "conveyors", "girders", "elevators", "girders", "rivets"];
}

export const METERS: Record<Kind, number> = { girders: 25, conveyors: 50, elevators: 75, rivets: 100 };
