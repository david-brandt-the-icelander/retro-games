// The burrow: one fixed maze, designed by hand for this game and mirrored left to right. Every level is played on it.
//
//   #  turf (wall)            .  a sand eel          o  a tern feather
//   T  tunnel (no eel; hunters slow down in it, and it runs off one side of the island and back on the other)
//   -  the den's door         H  inside the den      (space) open, with nothing to eat
import { BOARD_W, COLS, DX, DY, Dir, ROWS, TILE } from "./rules";

/** The left half, columns 0 to 13; the right half is its mirror image. */
const LEFT_HALF = [
  "##############",
  "#......#......",
  "#.####.#.#####",
  "#.####o..#####",
  "#......#....##",
  "#.##.###.##.##",
  "#.##.###.##.##",
  "#....###......",
  "####.###.#####",
  "TTTT.....#####",
  "####.###.#####",
  "####.###.#####",
  "####.###      ",
  "####.#### ###-",
  "####.#### #HHH",
  "####.#### #HHH",
  "####.#### #HHH",
  "####.#### ####",
  "####.###      ",
  "####.###.#####",
  "####.###.#####",
  "TTTT..........",
  "####.#####.###",
  "#....#.....#..",
  "#.##.#.###.#.#",
  "#.##.#.###.#.#",
  "#............#",
  "#.####.###.#.#",
  "#o####.###.#.#",
  "#.............",
  "##############",
];

export const LAYOUT: readonly string[] = LEFT_HALF.map((row) => row + [...row].reverse().join(""));

export const WALL = 0, PATH = 1, EEL = 2, FEATHER = 3, TUNNEL = 4, DOOR = 5, DEN = 6;
const CODES: Record<string, number> = { "#": WALL, " ": PATH, ".": EEL, o: FEATHER, T: TUNNEL, "-": DOOR, H: DEN };

/** The tile codes, row by row: ROWS × COLS. */
export const TILES: Uint8Array = (() => {
  const t = new Uint8Array(COLS * ROWS);
  LAYOUT.forEach((row, r) => [...row].forEach((ch, c) => { t[r * COLS + c] = CODES[ch]; }));
  return t;
})();

/** What is at a tile. Off the left or right edge is tunnel on a tunnel row and turf anywhere else. */
export function tileAt(col: number, row: number): number {
  if (row < 0 || row >= ROWS) return WALL;
  if (col < 0 || col >= COLS) return TILES[row * COLS] === TUNNEL ? TUNNEL : WALL;
  return TILES[row * COLS + col];
}
/** Where the puffin and hunters out in the burrow may go: anywhere but turf, the door and the den. */
export const open = (col: number, row: number): boolean => {
  const t = tileAt(col, row);
  return t !== WALL && t !== DOOR && t !== DEN;
};
export const isTunnel = (col: number, row: number): boolean => tileAt(col, row) === TUNNEL;

/** The tile a pixel is in. */
export const col = (x: number): number => Math.floor(x / TILE);
export const row = (y: number): number => Math.floor(y / TILE);
/** The middle pixel of a tile. */
export const mid = (tile: number): number => tile * TILE + 4;

/** A mover's x runs from -8 to 231: past either end it comes back on the other side (the tunnels). */
export const WRAP = BOARD_W + 2 * TILE;
export function wrapX(x: number): number {
  if (x < -TILE) return x + WRAP;
  if (x >= BOARD_W + TILE) return x - WRAP;
  return x;
}
/** The column a pixel's tile has on the board, taking the tunnels into account. */
export const boardCol = (x: number): number => ((col(x) % COLS) + COLS) % COLS;

/** The tile one step from (c, r) in a direction. */
export const step = (c: number, r: number, d: Dir): { c: number; r: number } => ({ c: c + DX[d], r: r + DY[d] });

/** Where everyone starts, in pixels: the puffin below the den, the fox above its door, the others inside. */
export const PUFFIN_START = { x: 14 * TILE, y: mid(21) };
export const DOOR_X = 14 * TILE;
export const DEN_DOOR_Y = mid(12);
export const DEN_MIDDLE_Y = mid(15);
export const HUNTER_STARTS: readonly { x: number; y: number }[] = [
  { x: DOOR_X, y: DEN_DOOR_Y }, // fox, outside
  { x: DOOR_X, y: DEN_MIDDLE_Y }, // mink, middle
  { x: DOOR_X - 2 * TILE, y: DEN_MIDDLE_Y }, // skua, left
  { x: DOOR_X + 2 * TILE, y: DEN_MIDDLE_Y }, // raven, right
];
/** Where treats appear: under the den. */
export const TREAT_SPOT = { x: DOOR_X, y: mid(18) };
/** Where a routed hunter heads before it drops back into the den. */
export const DEN_DOOR_TILE = { c: 13, r: 12 };

/** How many eels and feathers a fresh burrow holds. */
export const EEL_COUNT = TILES.reduce((n, t) => n + (t === EEL ? 1 : 0), 0);
export const FEATHER_COUNT = TILES.reduce((n, t) => n + (t === FEATHER ? 1 : 0), 0);
