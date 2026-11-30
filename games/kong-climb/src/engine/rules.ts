// Every number the rules use, in one place (docs/RULES.md explains each). Times are in frames,
// 60 to the second; distances in screen pixels (the screen is 224 × 256); speeds in pixels a frame.

export const FPS = 60;

// The climber
export const WALK = 0.8;
export const CLIMB = 0.55;
export const JUMP_V = -1.7;
export const GRAVITY = 0.1;
/** Falling further than this from the top of the arc (or the edge walked off) is fatal. */
export const FATAL_FALL = 24;
/** How far up the foot of a broken ladder the climber can go. */
export const BROKEN_REACH = 10;

// Lives and score
export const START_LIVES = 3;
export const EXTRA_LIFE = 7000;
export const HAMMER_FRAMES = 600;
/** The hammer flashes for its last this-many frames. */
export const HAMMER_WARN = 150;
export const RIVET_POINTS = 100;
/** Clearing one hazard in a jump, two in the same jump, three or more. */
export const JUMP_POINTS = [0, 100, 300, 800];
export const SMASH_PLAIN = 300;
export const SMASH_ODD = [300, 500, 800];
/** Pick-ups are worth 300 on the first level, 500 on the second and 800 from the third. */
export const ITEM_POINTS = [300, 500, 800];

/** The bonus a stage starts with on a level: 5000 on the first, 1000 more each level, at most 8000. */
export const bonusStart = (level: number): number => Math.min(8000, 4000 + 1000 * level);
/** Frames between two 100-point steps of the bonus: shorter on later levels. */
export const bonusTick = (level: number): number => Math.max(78, 126 - 12 * (level - 1));
/** Below this the bonus flashes and the music hurries. */
export const BONUS_WARN = 1000;

// Difficulty: 1 to 5. It starts at the level number and rises by one every DIFF_STEP frames on a stage.
export const DIFF_STEP = 2400;
export const difficulty = (level: number, stageFrames: number): number => Math.min(5, level + Math.floor(stageFrames / DIFF_STEP));

// The ape's throws on the girder stage
export const throwGap = (d: number): number => 150 - 22 * d;
export const THROW_JITTER = 40;
export const rollSpeed = (d: number): number => 0.85 + 0.1 * d;
/** The chance that a drum rolling over the head of a ladder goes down it; more when the climber is below. */
export const ladderChance = (d: number, chasing: boolean): number => 0.15 + 0.05 * d + (chasing ? 0.25 : 0);
/** One drum in this many is blue: in the furnace it lets out a spark. */
export const BLUE_ONE_IN = 6;
/** The chance a throw is a wild drum that bounces down across the girders: none on difficulty 1. */
export const wildChance = (d: number): number => 0.06 * (d - 1);

// Sparks
export const sparkCap = (d: number): number => Math.min(5, 1 + d);
export const sparkSpeed = (d: number): number => 0.3 + 0.05 * d;
export const SPARK_GAP = 420;

// The belt stage
export const pailGap = (d: number): number => 130 - 14 * d;
export const BELT_TURN = 360;
export const BELT_TURN_JITTER = 300;
/** A telescoping ladder's cycle: out, folding, folded, unfolding. */
export const LADDER_CYCLE = [240, 30, 120, 30];
export const APE_PACE = 0.45;

// The lift stage
export const LIFT_SPEED = 0.5;
export const LIFT_GAP = 52;
export const springGap = (d: number): number => 140 - 14 * d;
export const springSpeed = (d: number): number => 0.9 + 0.08 * d;
export const SPRING_HOP = -1.8;

// Screens between the play
export const INTERLUDE_FRAMES = 170;
export const READY_FRAMES = 100;
export const DYING_FRAMES = 160;
export const CLEAR_FRAMES = 230;
export const FINALE_FRAMES = 420;
