// Every picture in Gobble Gobble, drawn for this game as pixel maps: "." is see-through and each letter is a colour
// from PALETTE. The cast is drawn side on, facing right; the renderer mirrors them to face left.
import type { Treat } from "../engine/rules";

/** The whole palette: sixteen colours. */
export const PALETTE: Record<string, string> = {
  k: "#4a5478", // puffin's back and cap
  w: "#f2f2ec", // white
  e: "#0c0c14", // eyes
  o: "#ff8a24", // orange
  r: "#e8402a", // red
  y: "#ffd84a", // yellow
  v: "#b07cff", // the mink's violet
  t: "#d9b27a", // the skua's tan
  b: "#7a5230", // dark brown
  n: "#5a70f0", // the raven's blue-black sheen
  g: "#9aa0b8", // grey
  s: "#c8e8ff", // silver
  m: "#8fd6b0", // mobbed: pale mint
  l: "#d8d8d0", // dust
  p: "#c050c0", // urchin purple
  u: "#3a6ad8", // shell blue
};

export interface Sprite { rows: string[] }
const S = (...rows: string[]): Sprite => ({ rows });

/** The puffin: walking with its beak shut, then gobbling. */
export const PUFFIN: Sprite[] = [
  S(
    "................",
    "....kkkkk.......",
    "...kkkkkkk......",
    "..kkwwwwwkk.....",
    "..kwwwewwwkyo...",
    "..kwwwwwwwkooo..",
    "..kwwwwwwkrooor.",
    "..kkwwwwkkrrr...",
    "..kkkkkkkk......",
    ".kkkkkwwwwk.....",
    ".kkkkwwwwwwk....",
    ".kkkkwwwwwwk....",
    "..kkkwwwwwk.....",
    "...kkkkkkk......",
    "....o...o.......",
    "...oo..oo.......",
  ),
  S(
    "................",
    "....kkkkk..oo...",
    "...kkkkkkkooor..",
    "..kkwwwwwkoor...",
    "..kwwwewwwk.....",
    "..kwwwwwwwk.....",
    "..kwwwwwwkyoo...",
    "..kkwwwwkkooorr.",
    "..kkkkkkkk......",
    ".kkkkkwwwwk.....",
    ".kkkkwwwwwwk....",
    ".kkkkwwwwwwk....",
    "..kkkwwwwwk.....",
    "...kkkkkkk......",
    ".....o.o........",
    "....oo.oo.......",
  ),
];

/** The puffin tumbling when caught: three pictures, played in turn. */
export const PUFFIN_FALL: Sprite[] = [
  S(
    "................", "................", "....kkkkk.......", "...kkwwwkk......", "..kkwwewwk......", "..kwwwwwwkoo....",
    "..kwwwwwwkooor..", "..kkkwwwkkrr....", ".kkkkkkkkk......", ".kkkkwwwwk......", ".kkkwwwwwwk.....", "..kkwwwwwk......",
    "...kkkkkkk......", "....o..o........", "...oo.oo........", "................",
  ),
  S(
    "................", "................", "................", "................", "................", "...kkkkkkk......",
    "..kkwwwwwwkk....", ".kkwwwewwwwk.oo.", ".kwwwwwwwwwkooor", ".kkwwwwwwwkkrr..", "..kkkkkkkkkk....", ".kkkkkwwwwwwk...",
    "..kkkkkkkkkk....", "..o.o...o.o.....", "................", "................",
  ),
  S(
    "................", "................", "................", "................", "................", "................",
    "................", "................", "................", "....w..w..w.....", "..w..kkkkk..w...", ".kkkkkkkkkkkkk..",
    "kkwwwwwwwwwwwkk.", ".kkkkkkkkkkkkoor", "................", "................",
  ),
];

/** The four hunters, two pictures each. */
const FOX = [
  S(
    "................", "................", "...........o..o.", "...........oooo.", "..........ooeoo.", "w.........oooowk",
    "ww...ooooooowww.", "wwooooooooooww..", ".ooooooooooo....", "..oooooooooo....", "...owwwwwwo.....", "...k.k...k.k....",
    "...k..k..k..k...", "................", "................", "................",
  ),
  S(
    "................", "................", "...........o..o.", "...........oooo.", "..........ooeoo.", "..........oooowk",
    "w....ooooooowww.", "wwooooooooooww..", "wwooooooooooo...", "..oooooooooo....", "...owwwwwwo.....", "....kk....kk....",
    "....k.k..k.k....", "................", "................", "................",
  ),
];
const MINK = [
  S(
    "................", "................", "................", "................", "................", "...........vv...",
    "..........vvvvv.", "v........vvevvve", "vv.vvvvvvvvvvww.", ".vvvvvvvvvvvvw..", "..vvvvvvvvvvv...", "...v.v....v.v...",
    "...v..v...v..v..", "................", "................", "................",
  ),
  S(
    "................", "................", "................", "................", "................", "...........vv...",
    "v.........vvvvv.", "vv.......vvevvve", ".vvvvvvvvvvvvww.", "..vvvvvvvvvvvw..", "..vvvvvvvvvvv...", "....vv....vv....",
    "....v.v...v.v...", "................", "................", "................",
  ),
];
const SKUA = [
  S(
    "................", "...bb...........", "...bbb..........", "....bbb.........", ".....bbb..ttt...", "......bbtttetyy.",
    "tt..ttttttttty..", ".tttttttttttt...", "..tttttttttt....", "....ttwwttt.....", "......k..k......", ".....kk.kk......",
    "................", "................", "................", "................",
  ),
  S(
    "................", "................", "................", "................", "..........ttt...", "..........ttetyy",
    "tt..ttttttttty..", ".ttbbbbbttttt...", "..tbbbbbbbtt....", "....bbbbbtt.....", ".....bbb.k.k....", "......b.kk.kk...",
    "................", "................", "................", "................",
  ),
];
const RAVEN = [
  S(
    "................", "................", "................", "..........nnn...", ".........nnnnn..", ".........nnwnngg",
    "nn......nnnnnggg", "nnn...nnnnnnnn..", ".nnnnnnnnnnnnn..", "..nnnnnnnnnnn...", "...nnnnnnnnn....", ".....g...g......",
    "....gg..gg......", "................", "................", "................",
  ),
  S(
    "................", "................", "..........nnn...", ".........nnnnn..", ".........nnwnngg", "nn......nnnnnggg",
    "nnn...nnnnnnnn..", ".nnnnnnnnnnnnn..", "..nnnnnnnnnnn...", "...nnnnnnnnn....", "....g.....g.....", "...gg....gg.....",
    "................", "................", "................", "................",
  ),
];
export const HUNTERS: Sprite[][] = [FOX, MINK, SKUA, RAVEN];

/** A tern, hovering over a mobbed hunter: wings up, wings down. */
export const TERN: Sprite[] = [
  S("w.....w", ".w...w.", "..www..", "...r..."),
  S(".......", "wwwwwww", "..www..", "...r..."),
];

/** A routed hunter running home: a little cloud of dust. */
export const DUST: Sprite[] = [
  S("....ll......", "..lllll.ll..", ".llgglllll..", "lllgggglll..", ".llggggll...", "..lllllll...", "....ll.l...."),
  S("......ll....", "..ll.lllll..", "..lllllggll.", "..llggggglll", "...llggggll.", "...lllllll..", "....l.ll...."),
];

/** A tern feather: the power-up. */
export const FEATHER = S(
  "......ww", ".....www", "....wwws", "...wwww.", "..wwsw..", ".wwsw...", ".wsw....", "g.......",
);

/** The treats, one picture each. */
export const TREAT_ART: Record<Treat, Sprite> = {
  herring: S("............", "...uuuuu....", "..ussssssu.u", ".usseesssuuu", ".ussssssssuu", "..uwwwwwwu.u", "...uuuuu....", "............"),
  crab: S("r..........r", "rr........rr", ".r..e..e..r.", ".rrrrrrrrrr.", "..rrrrrrrr..", ".r.r.rr.r.r.", "r..r....r..r", "............"),
  mussel: S("....uuu.....", "...uuuuu....", "..uuusuuu...", ".uuusuuuuu..", ".uusuuuuuuu.", "..uuuuuuuuu.", "...uuuuuuu..", ".....uuu...."),
  starfish: S(".....o......", "....ooo.....", "oooooyooooo.", ".ooooooooo..", "..ooyoyoo...", "..oo...oo...", ".oo.....oo..", "............"),
  urchin: S("..p.p.p.p...", "p.ppppppp.p.", ".ppplppppp..", "pppplppppppp", ".ppppppppp..", "p.ppppppp.p.", "..p.p.p.p...", "............"),
  lobster: S("r.........r.", ".r.......r..", "..rr.ee.rr..", "...rrrrrr...", "..rrrrrrrr..", "...rrrrrr...", "....rrrr....", "..rr.rr.rr.."),
  pearl: S("....wwww....", "...wwwwww...", "..wwlwwwww..", "..wwwwwwww..", "...wwwwww...", "uuuuwwwwuuuu", ".uuuuuuuuuu.", "..uuuuuuuu.."),
  egg: S(".....yy.....", "....yyyy....", "...yywyyy...", "...ywyyyy...", "..yyyyyyyy..", "..yyyyyyyy..", "...yyyyyy...", "....yyyy...."),
};

/** The board's colours. */
export const TURF = "#14401f";
export const TURF_EDGE = "#5fd35f";
export const TURF_DARK = "#0b2a14";
export const EEL_COLOUR = "#c8e8ff";
export const DOOR_COLOUR = "#e0b070";
export const SEA = "#000008";
