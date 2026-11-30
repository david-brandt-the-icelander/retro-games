// Every picture in King Kong, as pixel maps drawn for this game (docs/DESIGN.md, "Characters" and
// "Art"): one letter per pixel, "." for nothing, each letter a colour of the 20-colour palette below.
// The climber wears a yellow hard hat and a green work jacket; the ape is a silver-grey giant with red
// eyes; the captive is a photographer in a purple coat; the hazards are steel drums, sparks, paint pails
// and coil springs. The font is the repository's own 5 × 7 capitals (the same as Hivestorm's).

export const PAL: Record<string, string> = {
  W: "#f4f4f4", // white
  Y: "#f2c230", // yellow
  O: "#e8742a", // orange
  R: "#c8302c", // red
  B: "#8a4a22", // brown
  T: "#d9a066", // tan
  S: "#f0c8a0", // skin
  G: "#4caf50", // green
  g: "#2e6b31", // dark green
  P: "#8e5bd6", // purple
  p: "#5a3496", // dark purple
  C: "#5fd7e6", // cyan
  c: "#2a8a9a", // dark cyan
  L: "#a9aeb8", // silver
  M: "#6b707a", // grey
  D: "#373a42", // charcoal
  N: "#2a3b66", // navy
  H: "#f08fb0", // pink
  E: "#4a8fbf", // steel
  e: "#1f4f73", // dark steel
  K: "#000000", // black
};

export interface Sprite {
  w: number;
  h: number;
  rows: string[];
}

const sp = (rows: string[]): Sprite => ({ w: rows[0].length, h: rows.length, rows });

// ---- the climber (12 × 16, facing right) ------------------------------------------------------------------

const HEAD = ["....YYYY....", "...YYYYYY...", "..YYYYYYYYY.", "....SSSS....", "....SSKS....", "....SSSS...."];

export const HERO = {
  stand: sp([...HEAD, "...GGGGGG...", "..GGGgGGGG..", "..GSGgGGSG..", "..S.GgGG.S..", "....GGGG....", "....NNNN....", "....NN.NN...", "....NN.NN...", "...BBB.BBB..", "...BBB.BBB.."]),
  walk1: sp([...HEAD, "...GGGGGG...", "..GGGgGGGGS.", ".SGGGgGGG...", "....GgGG....", "....GGGG....", "....NNNN....", "...NN..NN...", "..NN....NN..", ".BBB....BBB.", ".BB......BB."]),
  walk2: sp([...HEAD, "...GGGGGG...", "...GGgGGG...", "...GSgGSG...", "....GgGG....", "....GGGG....", "....NNNN....", "....NNNN....", ".....NN.....", "....BBBB....", "....BBB....."]),
  jump: sp(["....YYYY....", "...YYYYYY...", "..YYYYYYYYY.", "....SSSS..S.", "....SSKS..S.", "....SSSS..G.", "...GGGGGGGG.", "..GGGgGGG...", ".SGGGgGG....", "....GGGG....", "....NNNN....", "...NN..NN...", "..BB....NN..", "..BB.....BB.", ".........BB.", "............"]),
  climb1: sp(["....YYYY....", "...YYYYYY...", "...YYYYYY.S.", ".S..YYYY..S.", ".S..SSSS..G.", ".GGGGGGGGGG.", "..GGGGgGGG..", "...GGGgGG...", "...GGGgGG...", "...GGGGGG...", "....NNNN....", "...NN..NN...", "...NN..NN...", "..BBB..NN...", ".......BBB..", "............"]),
  climb2: sp(["....YYYY....", "...YYYYYY...", ".S.YYYYYY...", ".S..YYYY..S.", ".G..SSSS..S.", ".GGGGGGGGGG.", "..GGGgGGGG..", "...GGgGGG...", "...GGgGGG...", "...GGGGGG...", "....NNNN....", "...NN..NN...", "...NN..NN...", "...NN..BBB..", "..BBB.......", "............"]),
  hammerUp: sp(["....YYYY.SS.", "...YYYYYYSS.", "..YYYYYYYYY.", "....SSSS.G..", "....SSKS.G..", "....SSSS.G..", "...GGGGGGG..", "..GGGgGGG...", "..GGGgGG....", "....GgGG....", "....GGGG....", "....NNNN....", "....NN.NN...", "....NN.NN...", "...BBB.BBB..", "...BBB.BBB.."]),
  hammerDown: sp([...HEAD, "...GGGGGG...", "..GGGgGGGGGG", "..GGGgGGG.SS", "....GgGG..SS", "....GGGG....", "....NNNN....", "....NN.NN...", "....NN.NN...", "...BBB.BBB..", "...BBB.BBB.."]),
  down: sp(["................", "................", "................", "................", "................", "................", "................", "................", "....YYY.........", "...YYYYSSS......", "..YYYYYSKSGGGG..", "...YYY.SSSGGgGNN", ".........SGGGGNN", "..........BB..BB", "................", "................"]),
};

// ---- the ape (32 × 28, facing the viewer) -----------------------------------------------------------------

const APE_FACE = [
  ".......MMMLLLLLLLLLLLLMMM.......",
  "......MMLLLLLLLLLLLLLLLLMM......",
  "......MMLDDDDDDDDDDDDDDLMM......",
  "......MMDDRRDDDDDDDDRRDDMM......",
  "......MMDDDDDDDDDDDDDDDDMM......",
  ".......MDDDDDWWWWWWDDDDDM.......",
  ".......MMDDDDDDDDDDDDDDMM.......",
];
const APE_LEGS = [
  "........MMMMMM....MMMMMM........",
  "........MMMMMM....MMMMMM........",
  ".......MMMMMM......MMMMMM.......",
  ".......MMMMM........MMMMM.......",
  "......MMMMMM........MMMMMM......",
  "......DDDDDD........DDDDDD......",
  ".....DDDDDDD........DDDDDDD.....",
  ".....DDDDDD..........DDDDDD.....",
];

export const APE = {
  idle: sp([
    "..........MMMMMMMMMMMM..........",
    "........MMMMMMMMMMMMMMMM........",
    ...APE_FACE,
    ".....MMMMMMDDDDDDDDDDMMMMMM.....",
    "...MMMMMMMMMMMMMMMMMMMMMMMMMM...",
    "..MMMMMMMMLLLLLLLLLLLLMMMMMMMM..",
    ".MMMMMMMMLLLLLLLLLLLLLLMMMMMMMM.",
    ".MMMMMM.MLLLLLLLLLLLLLLM.MMMMMM.",
    "MMMMMM..MLLLLLLLLLLLLLLM..MMMMMM",
    "MMMMM...MMLLLLLLLLLLLLMM...MMMMM",
    "MMMM....MMMLLLLLLLLLLMMM....MMMM",
    "MMMM....MMMMMMMMMMMMMMMM....MMMM",
    "DDDD....MMMMMMMMMMMMMMMM....DDDD",
    "DDDD....MMMMMMMMMMMMMMMM....DDDD",
    ".DD.....MMMMMMMMMMMMMMMM.....DD.",
    ...APE_LEGS,
  ]),
  lift: sp([
    "DDDD......MMMMMMMMMMMM......DDDD",
    "DDDD....MMMMMMMMMMMMMMMM....DDDD",
    "MMMM...MMMLLLLLLLLLLLLMMM...MMMM",
    "MMMM..MMLLLLLLLLLLLLLLLLMM..MMMM",
    ".MMM..MMLDDDDDDDDDDDDDDLMM..MMM.",
    ".MMMM.MMDDRRDDDDDDDDRRDDMM.MMMM.",
    "..MMMMMMDDDDDDDDDDDDDDDDMMMMMM..",
    "..MMMMMMDDDDDWWWWWWDDDDDMMMMMM..",
    "...MMMMMMDDDDDDDDDDDDDDMMMMMM...",
    "....MMMMMMMDDDDDDDDDDMMMMMMM....",
    "....MMMMMMMMMMMMMMMMMMMMMMMM....",
    ".....MMMMMLLLLLLLLLLLLMMMMM.....",
    ".....MMMMLLLLLLLLLLLLLLMMMM.....",
    "......MMMLLLLLLLLLLLLLLMMM......",
    "........MLLLLLLLLLLLLLLM........",
    "........MMLLLLLLLLLLLLMM........",
    "........MMMLLLLLLLLLLMMM........",
    "........MMMMMMMMMMMMMMMM........",
    "........MMMMMMMMMMMMMMMM........",
    "........MMMMMMMMMMMMMMMM........",
    ...APE_LEGS,
  ]),
  shove: sp([
    "..........MMMMMMMMMMMM..........",
    "........MMMMMMMMMMMMMMMM........",
    ...APE_FACE,
    ".....MMMMMMDDDDDDDDDDMMMMMM.....",
    "...MMMMMMMMMMMMMMMMMMMMMMMMMMM..",
    "..MMMMMMMMLLLLLLLLLLLLMMMMMMMMMM",
    ".MMMMMMMMLLLLLLLLLLLLLLMMMMMMMMM",
    ".MMMMMM.MLLLLLLLLLLLLLLM...MMDDD",
    "MMMMMM..MLLLLLLLLLLLLLLM.....DDD",
    "MMMMM...MMLLLLLLLLLLLLMM........",
    "MMMM....MMMLLLLLLLLLLMMM........",
    "MMMM....MMMMMMMMMMMMMMMM........",
    "DDDD....MMMMMMMMMMMMMMMM........",
    "DDDD....MMMMMMMMMMMMMMMM........",
    ".DD.....MMMMMMMMMMMMMMMM........",
    ...APE_LEGS,
  ]),
};

// ---- the captive: a photographer (12 × 18) ----------------------------------------------------------------

export const CAPTIVE = {
  stand: sp(["....DDDD....", "...DDDDDD...", "...DSSSSD...", "...SWSWSS...", "...SSSSSS...", "....SSSS....", "...PPPPPP...", "..PPPpPPPP..", "..PPDDDDPP..", "..PPDLLDPP..", "..S.DDDDP.S.", "....PPPP....", "....PPPP....", "....NNNN....", "....NN.NN...", "....NN.NN...", "...BBB.BBB..", "............"]),
  wave: sp(["....DDDD....", "...DDDDDD...", "...DSSSSD.S.", "...SWSWSS.S.", "...SSSSSS.S.", "....SSSS..P.", "...PPPPPPPP.", "..PPPpPPP...", "..PPDDDDP...", "..PPDLLDP...", "..S.DDDDP...", "....PPPP....", "....PPPP....", "....NNNN....", "....NN.NN...", "....NN.NN...", "...BBB.BBB..", "............"]),
};

// ---- hazards -----------------------------------------------------------------------------------------------

const DRUM_BASE = ["...OOOO...", ".OOBBBBOO.", ".OBOOOOBO.", "OBOOOOOOBO", "OBOOOOOOBO", "OBOOOOOOBO", "OBOOOOOOBO", ".OBOOOOBO.", ".OOBBBBOO.", "...OOOO..."];
/** The spoke across a drum's face in each of its four turns. */
const SPOKES: [number, number][][] = [
  [[4, 2], [5, 2], [4, 3], [5, 3], [4, 4], [5, 4], [4, 5], [5, 5], [4, 6], [5, 6], [4, 7], [5, 7]],
  [[7, 2], [6, 3], [5, 4], [4, 5], [3, 6], [2, 7], [6, 2], [7, 3], [3, 7], [2, 6]],
  [[2, 4], [2, 5], [3, 4], [3, 5], [4, 4], [4, 5], [5, 4], [5, 5], [6, 4], [6, 5], [7, 4], [7, 5]],
  [[2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [3, 2], [2, 3], [7, 6], [6, 7]],
];
const drumFrame = (turn: number): Sprite => {
  const rows = DRUM_BASE.map((r) => r.split(""));
  for (const [x, y] of SPOKES[turn]) rows[y][x] = "T";
  return sp(rows.map((r) => r.join("")));
};
export const DRUM = [0, 1, 2, 3].map(drumFrame);
export const DRUM_SIDE = sp([".OOOOOOOOOO.", "OBOOBBOOBOOO", "OBOOBBOOBOOO", "OBOOBBOOBOOO", "OBOOBBOOBOOO", "OBOOBBOOBOOO", "OBOOBBOOBOOO", ".OOOOOOOOOO."]);
/** Blue drums swap their colours. */
export const BLUE_SWAP: Record<string, string> = { O: "C", B: "c", T: "W" };
export const WILD_SWAP: Record<string, string> = { O: "R", B: "D", T: "Y" };

export const SPARK = [
  sp(["....Y.....", "...YOY..Y.", ".Y.YRRY.Y.", "..YORWROY.", ".YORWWWRY.", ".YORWWWROY", "..YORRROY.", "...YOOOY..", "....YYY...", ".........."]),
  sp([".....Y....", ".Y..YOY...", ".Y.YRRY.Y.", ".YORWROY..", ".YORWWWRY.", "YORWWWRY..", ".YORRROY..", "..YOOOY...", "...YYYY...", ".........."]),
];

export const PAIL = sp(["..LLLLLLLL..", ".LWWWWWWWWL.", ".LLLLLLLLLL.", ".LMMMMMMMML.", "..LMMMMMML..", "..LMMHHMML..", "..LMMMMMML..", "...LLLLLL..."]);

export const SPRING = [
  sp([".CCCCCCCCCC.", "...c....c...", ".CCCCCCCCCC.", "...c....c...", ".CCCCCCCCCC.", "...c....c...", ".CCCCCCCCCC.", "...c....c...", ".CCCCCCCCCC.", "............"]),
  sp(["............", "............", "............", ".CCCCCCCCCC.", "..c......c..", ".CCCCCCCCCC.", "..c......c..", ".CCCCCCCCCC.", ".CCCCCCCCCC.", "............"]),
];

// ---- tools, things to pick up, scenery ----------------------------------------------------------------------

export const HAMMER = sp([".BBBBBB.", "BTTTTTTB", "BTTTTTTB", ".BBBBBB.", "...BB...", "...BB...", "...BB...", "...BB..."]);
export const HAMMER_SIDE = sp(["......BB..", ".....BTTB.", ".....BTTB.", "BBBBBBTTB.", "BBBBBBTTB.", ".....BTTB.", ".....BTTB.", "......BB.."]);

export const ITEMS: Record<string, Sprite> = {
  camera: sp(["..........", "...DDD....", ".DDDDDDDD.", ".DLLDDDLD.", ".DLDWWDLD.", ".DDWCCWDD.", ".DDWCCWDD.", ".DDDWWDDD.", ".DDDDDDDD.", ".........."]),
  satchel: sp(["...BBBB...", "..B....B..", "..B....B..", ".BBBBBBBB.", ".BTTTTTTB.", ".BTTYYTTB.", ".BBBBBBBB.", ".BTTTTTTB.", ".BTTTTTTB.", ".BBBBBBBB."]),
  scarf: sp(["..HHHHHH..", ".HRRHHRRH.", ".HH....HH.", ".HR....RH.", "..H....HH.", ".......HR.", ".......HH.", "......HRH.", "......HHH.", ".......R.."]),
};

export const HEART = sp([".HH...HH.", "HHHH.HHHH", "HHHHHHHHH", "HHHHHHHHH", ".HHHHHHH.", "..HHHHH..", "...HHH...", "....H...."]);
export const RIVET = sp([".YYYY.", "YOYYOY", "YYOOYY", "YYOOYY", "YOYYOY", ".YYYY."]);
export const LIFE = sp(["..YYY..", ".YYYYY.", "YYYYYYY", "..SSS..", "..SKS..", ".GGGGG.", ".G.G.G."]);
export const PUFF = [
  sp(["..W..W..", "W..WW..W", "..WYYW..", ".WYOOYW.", ".WYOOYW.", "..WYYW..", "W..WW..W", "..W..W.."]),
  sp(["W..W..W.", "........", "..Y..Y..", "W..OO..W", "...OO...", "..Y..Y..", "........", ".W..W..W"]),
];

export const FURNACE = sp([
  ".MMMMMMMMMMMMMM.",
  "MDDDDDDDDDDDDDDM",
  "MDRRRRRRRRRRRRDM",
  "MDROOOOOOOOOORDM",
  "MDRRRRRRRRRRRRDM",
  "MDDDDDDDDDDDDDDM",
  "MLLLLLLLLLLLLLLM",
  "MDDDDDDDDDDDDDDM",
  "MDLDLDLDLDLDLDDM",
  "MDDDDDDDDDDDDDDM",
  "MDLDLDLDLDLDLDDM",
  "MDDDDDDDDDDDDDDM",
  "MLLLLLLLLLLLLLLM",
  "MDDDDDDDDDDDDDDM",
  "MMMMMMMMMMMMMMMM",
  ".MM..........MM.",
]);
export const FLAMES = [
  sp([".....Y....Y.....", "....YOY..YOY....", "..Y.YOY..YRY.Y..", ".YOYYROYYRRYYOY.", ".YORRRROORRROOY.", "YORRWRRRRRWRROOY", "YOORRRRRRRRRROOY", ".YOOOOOOOOOOOOY.", "..YYYYYYYYYYYY.."]),
  sp(["...Y.......Y....", "..YOY.Y...YOY...", "..YRY.YOY.YOY.Y.", ".YRRYYROYYRRYYOY", ".YORRROORRRRROY.", "YORRRWRRRRWRROOY", "YOORRRRRRRRRROOY", ".YOOOOOOOOOOOOY.", "..YYYYYYYYYYYY.."]),
];

// ---- the font: the repository's 5 × 7 capitals -------------------------------------------------------------

const G: Record<string, string> = {
  A: ".###.#...##...#######...##...##...#", B: "####.#...##...#####.#...##...#####.",
  C: ".###.#...##....#....#....#...#.###.", D: "####.#...##...##...##...##...#####.",
  E: "######....#....####.#....#....#####", F: "######....#....####.#....#....#....",
  G: ".###.#...##....#.####...##...#.####", H: "#...##...##...#######...##...##...#",
  I: ".###...#....#....#....#....#...###.", J: "..###...#....#....#....#.#..#..##..",
  K: "#...##..#.#.#..##...#.#..#..#.#...#", L: "#....#....#....#....#....#....#####",
  M: "#...###.###.#.##.#.##...##...##...#", N: "#...##...###..##.#.##..###...##...#",
  O: ".###.#...##...##...##...##...#.###.", P: "####.#...##...#####.#....#....#....",
  Q: ".###.#...##...##...##.#.##..#..##.#", R: "####.#...##...#####.#.#..#..#.#...#",
  S: ".#####....#.....###.....#....#####.", T: "#####..#....#....#....#....#....#..",
  U: "#...##...##...##...##...##...#.###.", V: "#...##...##...##...##...#.#.#...#..",
  W: "#...##...##...##.#.##.#.##.#.#.#.#.", X: "#...##...#.#.#...#...#.#.#...##...#",
  Y: "#...##...#.#.#...#....#....#....#..", Z: "#####....#...#...#...#...#....#####",
  "0": ".###.#...##..###.#.###..##...#.###.", "1": "..#...##....#....#....#....#...###.",
  "2": ".###.#...#....#...#...#...#...#####", "3": "#####...#...#.....#.....##...#.###.",
  "4": "...#...##..#.#.#..#.#####...#....#.", "5": "######....####.....#....##...#.###.",
  "6": "..##..#...#....####.#...##...#.###.", "7": "#####....#...#...#...#....#....#...",
  "8": ".###.#...##...#.###.#...##...#.###.", "9": ".###.#...##...#.####....#...#..##..",
  "-": "...............#####...............", ".": "..............................##...",
  ":": "......##...##.........##...##......", "!": "..#....#....#....#....#.........#..",
  "?": ".###.#...#....#...#...#.........#..", "/": ".........#...#...#...#...#.........",
  "=": "..........#####.....#####..........", "(": "...#...#...#....#....#.....#.....#.",
  ")": ".#.....#.....#....#....#...#...#...", ",": "....................##....#...#....",
  "'": "..#....#...#..." + ".".repeat(20), "+": ".......#....#..#####..#....#.......",
  "<": "...#...#...#...#.....#.....#.....#.", ">": ".#.....#.....#.....#...#...#...#...",
  "*": ".......#..#.#.#.###.#.#.#..#.......", "_": "..............................#####", " ": ".".repeat(35),
};

export const FONT_W = 5;
export const FONT_H = 7;
export const ADVANCE = 6;

/** The lit pixels of a character as rows of "#"/".", or undefined if the font lacks it. */
export function glyph(ch: string): string[] | undefined {
  const g = G[ch];
  if (!g) return undefined;
  return Array.from({ length: FONT_H }, (_, r) => g.slice(r * FONT_W, r * FONT_W + FONT_W));
}

export const FONT_CHARS = Object.keys(G);
