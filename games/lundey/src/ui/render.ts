// Draws Gobble Gobble onto a 224 × 288 canvas: three rows of score at the top, the 28 × 31 board, two rows of
// puffins and treats at the bottom. The page scales the canvas up with nearest-neighbour sampling, so every pixel
// stays a crisp square.
import { Game, Hunter } from "../engine/game";
import { DEN, DOOR, FEATHER as FEATHER_TILE, LAYOUT, TILES, TREAT_SPOT, WALL, tileAt } from "../engine/maze";
import { BOARD_H, COLS, LEFT, RIGHT, ROWS, TILE, treatFor } from "../engine/rules";
import {
  DOOR_COLOUR, DUST, EEL_COLOUR, FEATHER, HUNTERS, PALETTE, PUFFIN, PUFFIN_FALL, SEA, Sprite, TERN, TREAT_ART, TURF,
  TURF_DARK, TURF_EDGE,
} from "./art";
import { CELL, glyph } from "./font";

export const W = 224;
export const H = 288;
/** The board starts three rows down. */
export const TOP = 3 * TILE;

type Ctx = CanvasRenderingContext2D;

export const COLOURS = {
  white: "#f2f2ec", yellow: "#ffd84a", orange: "#ff8a24", red: "#e8402a", grey: "#9aa0b8", dim: "#5a6078",
  mint: "#8fd6b0", sky: "#6ec8ff", fox: "#ff8a24", mink: "#b07cff", skua: "#d9b27a", raven: "#7a8cff",
};
const CAST_COLOURS = [COLOURS.fox, COLOURS.mink, COLOURS.skua, COLOURS.raven];

/** A row of the high-score table, as the game shows it. */
export interface TableRow { name: string; score: number; level: number }

/** What the page is showing besides the game itself. */
export interface View {
  screen: "title" | "table" | "game" | "entry";
  /** Steps since this screen began, for its animation. */
  t: number;
  table: TableRow[] | null;
  high: number;
  entry?: { name: string; cursor: number; score: number; state: "typing" | "sending" | "sent" | "failed"; rank?: number };
}

// ---- Text -----------------------------------------------------------------------------------------------------------

export function text(ctx: Ctx, s: string, x: number, y: number, colour: string, scale = 1): void {
  ctx.fillStyle = colour;
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const g = glyph(ch);
    if (g) g.forEach((row, ry) => row.forEach((on, rx) => { if (on) ctx.fillRect(cx + rx * scale, y + ry * scale, scale, scale); }));
    cx += CELL * scale;
  }
}
/** Text on the 8-pixel grid: column and row. */
const at = (ctx: Ctx, s: string, c: number, r: number, colour: string) => text(ctx, s, c * CELL, r * CELL, colour);
const centred = (ctx: Ctx, s: string, r: number, colour: string, scale = 1) =>
  text(ctx, s, Math.round((W - s.length * CELL * scale) / 2), r * CELL, colour, scale);
const right = (ctx: Ctx, s: string, endCol: number, r: number, colour: string) => at(ctx, s, endCol - s.length + 1, r, colour);

// ---- Sprites --------------------------------------------------------------------------------------------------------

/** Draws a sprite with its middle at (x, y), mirrored if `flip`, every colour replaced by `tint` if given, `scale` times the size. */
export function sprite(ctx: Ctx, s: Sprite, x: number, y: number, flip = false, tint?: (letter: string) => string | null, scale = 1): void {
  const h = s.rows.length, w = s.rows[0].length;
  const ox = Math.round(x - (w * scale) / 2), oy = Math.round(y - (h * scale) / 2);
  for (let r = 0; r < h; r++) {
    const row = s.rows[r];
    for (let c = 0; c < w; c++) {
      const letter = row[c];
      if (letter === ".") continue;
      const colour = tint ? tint(letter) : PALETTE[letter];
      if (!colour) continue;
      ctx.fillStyle = colour;
      ctx.fillRect(ox + (flip ? w - 1 - c : c) * scale, oy + r * scale, scale, scale);
    }
  }
}

// ---- The board ------------------------------------------------------------------------------------------------------

/** The turf, drawn once: green blocks with a bright edge wherever they meet open ground, the den's door a tan bar. */
function paintTurf(edge: string): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = BOARD_H;
  const ctx = cv.getContext("2d")!;
  const solid = (c: number, r: number) => {
    if (r < 0 || r >= ROWS) return true;
    if (c < 0 || c >= COLS) return tileAt(c, r) === WALL;
    return TILES[r * COLS + c] === WALL;
  };
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = TILES[r * COLS + c];
      const x = c * TILE, y = r * TILE;
      if (t === DOOR) {
        ctx.fillStyle = DOOR_COLOUR;
        ctx.fillRect(x, y + 3, TILE, 2);
        continue;
      }
      if (t !== WALL) continue;
      ctx.fillStyle = TURF;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = TURF_DARK;
      for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) if (((x + px) * 5 + (y + py) * 3) % 11 === 0) ctx.fillRect(x + px, y + py, 1, 1);
      ctx.fillStyle = edge;
      if (!solid(c, r - 1)) ctx.fillRect(x, y, TILE, 2);
      if (!solid(c, r + 1)) ctx.fillRect(x, y + TILE - 1, TILE, 1);
      if (!solid(c - 1, r)) ctx.fillRect(x, y, 1, TILE);
      if (!solid(c + 1, r)) ctx.fillRect(x + TILE - 1, y, 1, TILE);
      // Inner corners, so the edges join up.
      if (solid(c, r - 1) && solid(c - 1, r) && !solid(c - 1, r - 1)) ctx.fillRect(x, y, 1, 1);
      if (solid(c, r - 1) && solid(c + 1, r) && !solid(c + 1, r - 1)) ctx.fillRect(x + TILE - 1, y, 1, 1);
      if (solid(c, r + 1) && solid(c - 1, r) && !solid(c - 1, r + 1)) ctx.fillRect(x, y + TILE - 1, 1, 1);
      if (solid(c, r + 1) && solid(c + 1, r) && !solid(c + 1, r + 1)) ctx.fillRect(x + TILE - 1, y + TILE - 1, 1, 1);
    }
  }
  // The den's floor, a shade lighter than the sea.
  ctx.fillStyle = "#0a1020";
  LAYOUT.forEach((line, r) => [...line].forEach((_, c) => { if (TILES[r * COLS + c] === DEN) ctx.fillRect(c * TILE, r * TILE, TILE, TILE); }));
  return cv;
}

export class Renderer {
  private turf: HTMLCanvasElement;
  private turfFlash: HTMLCanvasElement;
  /** Which way each sprite last faced sideways: the puffin, then the four hunters. */
  private facing = [LEFT, LEFT, LEFT, LEFT, LEFT];

  constructor(private ctx: Ctx) {
    this.turf = paintTurf(TURF_EDGE);
    this.turfFlash = paintTurf(COLOURS.white);
    ctx.imageSmoothingEnabled = false;
  }

  draw(g: Game, v: View): void {
    const ctx = this.ctx;
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, W, H);
    this.hud(g, v);
    if (v.screen === "title") return this.title(g, v);
    if (v.screen === "table") return this.tableScreen(v);
    if (v.screen === "entry") return this.entryScreen(v);
    if (g.phase === "interlude") return this.interlude(g);
    this.board(g);
    this.actors(g);
    this.messages(g);
    this.footer(g);
    if (g.paused) {
      ctx.fillStyle = SEA;
      ctx.fillRect(7 * CELL, 16 * CELL - 4, 14 * CELL, 16);
      centred(ctx, "PAUSED", 16, COLOURS.yellow);
    }
  }

  // ---- Score lines ----------------------------------------------------------------------------------------------

  private hud(g: Game, v: View): void {
    const ctx = this.ctx;
    const playing = v.screen === "game" && !g.demo;
    if (!playing || g.phase !== "play" || Math.floor(g.frame / 16) % 2 === 0) at(ctx, "1UP", 2, 0, COLOURS.white);
    at(ctx, "HIGH SCORE", 9, 0, COLOURS.white);
    const score = playing || g.phase === "over" ? g.score : 0;
    right(ctx, score > 0 ? String(score) : "00", 7, 1, COLOURS.white);
    const high = Math.max(v.high, playing ? g.score : 0);
    if (high > 0) right(ctx, String(high), 17, 1, COLOURS.white);
    if (v.screen === "game" && !g.demo) { at(ctx, "LV", 22, 0, COLOURS.grey); right(ctx, String(g.level), 25, 1, COLOURS.grey); }
  }

  /** Puffins in reserve at the bottom left; the treats of this level and the six before it at the bottom right. */
  private footer(g: Game): void {
    const ctx = this.ctx;
    const y = TOP + BOARD_H + 8;
    if (!g.demo) for (let i = 0; i < Math.min(g.lives - 1, 5); i++) sprite(ctx, PUFFIN[0], 16 + i * 16, y);
    const first = Math.max(1, g.level - 6);
    for (let lv = g.level, i = 0; lv >= first; lv--, i++) sprite(ctx, TREAT_ART[treatFor(lv)], W - 16 - i * 14, y + 1);
  }

  // ---- Play -----------------------------------------------------------------------------------------------------

  private board(g: Game): void {
    const ctx = this.ctx;
    const flashing = g.phase === "cleared" && g.timer < 120 && Math.floor(g.timer / 12) % 2 === 0;
    ctx.drawImage(flashing ? this.turfFlash : this.turf, 0, TOP);
    if (g.phase === "cleared") return;
    const blink = g.phase !== "play" || Math.floor(g.frame / 10) % 2 === 0;
    ctx.fillStyle = EEL_COLOUR;
    for (let i = 0; i < g.food.length; i++) {
      if (!g.food[i]) continue;
      const c = i % COLS, r = (i - c) / COLS;
      const x = c * TILE + 4, y = TOP + r * TILE + 4;
      if (TILES[i] === FEATHER_TILE) { if (blink) sprite(ctx, FEATHER, x, y); continue; }
      // A sand eel: a tiny silver squiggle.
      ctx.fillRect(x - 2, y, 1, 1);
      ctx.fillRect(x - 1, y - 1, 2, 1);
      ctx.fillRect(x + 1, y, 1, 1);
    }
    if (g.treat) sprite(ctx, TREAT_ART[g.treat.kind], TREAT_SPOT.x, TOP + TREAT_SPOT.y);
  }

  private actors(g: Game): void {
    const ctx = this.ctx;
    const p = g.puffin;
    if (p.dir === LEFT || p.dir === RIGHT) this.facing[0] = p.dir;
    const showHunters = g.phase !== "dying" && g.phase !== "cleared" && g.phase !== "over" && g.phase !== "attract";
    if (showHunters) g.hunters.forEach((h, i) => this.hunter(g, h, i));
    for (const pop of g.popups) {
      const s = String(pop.points);
      text(ctx, s, Math.round(pop.x - (s.length * CELL) / 2), TOP + pop.y - 3, pop.kind === "rout" ? COLOURS.sky : COLOURS.yellow);
    }
    if (g.phase === "rout" || g.phase === "over" || g.phase === "attract") return;
    if (g.phase === "dying") {
      const k = Math.min(PUFFIN_FALL.length - 1, Math.floor((96 - g.timer) / 24));
      if (g.timer > 12 || Math.floor(g.timer / 3) % 2 === 0) sprite(ctx, PUFFIN_FALL[k], p.x, TOP + p.y, this.facing[0] === LEFT);
      return;
    }
    const gobble = p.moving && Math.floor(g.frame / 6) % 2 === 1;
    sprite(ctx, PUFFIN[gobble ? 1 : 0], p.x, TOP + p.y, this.facing[0] === LEFT);
  }

  private hunter(g: Game, h: Hunter, i: number): void {
    const ctx = this.ctx;
    if (g.phase === "rout" && h.state === "routed" && g.popups.some((p) => p.kind === "rout" && p.x === h.x && p.y === h.y)) return;
    if (h.dir === LEFT || h.dir === RIGHT) this.facing[i + 1] = h.dir;
    const flip = this.facing[i + 1] === LEFT;
    const step = Math.floor(g.frame / 8) % 2;
    const y = TOP + h.y;
    if (h.state === "routed" || h.state === "entering") { sprite(ctx, DUST[step], h.x, y, flip); return; }
    if (h.scared) {
      const pale = g.flashing ? "#f2f2ec" : PALETTE.m;
      sprite(ctx, HUNTERS[h.kind][step], h.x, y, flip, (l) => (l === "e" ? PALETTE.e : pale));
      sprite(ctx, TERN[Math.floor(g.frame / 5) % 2], h.x + (Math.floor(g.frame / 20) % 2 ? 2 : -2), y - 10);
      return;
    }
    sprite(ctx, HUNTERS[h.kind][step], h.x, y, flip);
  }

  private messages(g: Game): void {
    const ctx = this.ctx;
    if (g.phase === "ready") centred(ctx, "GET SET!", 3 + 18, COLOURS.orange);
    if (g.phase === "over") {
      ctx.fillStyle = SEA;
      ctx.fillRect(8 * CELL, (3 + 18) * CELL - 1, 12 * CELL, 9);
      centred(ctx, "GAME OVER", 3 + 18, COLOURS.red);
    }
    if (g.demo) centred(ctx, "DEMO - PRESS ENTER", 3 + 18, COLOURS.yellow);
  }

  // ---- Interludes -----------------------------------------------------------------------------------------------

  /** Three short scenes on the cliff top, between some levels, drawn twice the size of play. `t` runs from 0 to 360. */
  private interlude(g: Game): void {
    const ctx = this.ctx;
    const t = 360 - g.timer;
    const ground = 200;
    const big = (sp: Sprite, x: number, y: number, flip = false) => sprite(ctx, sp, x, y - 16, flip, undefined, 2);
    // The cliff top: turf with a bright edge, the sea below it, a moon.
    ctx.fillStyle = TURF;
    ctx.fillRect(0, ground, W, 24);
    ctx.fillStyle = TURF_EDGE;
    ctx.fillRect(0, ground, W, 2);
    ctx.fillStyle = PALETTE.u;
    ctx.fillRect(0, ground + 24, W, 40);
    ctx.fillStyle = COLOURS.white;
    for (let x = (t % 16) - 16; x < W; x += 16) ctx.fillRect(x, ground + 26, 6, 1);
    sprite(ctx, { rows: ["...yyyy.", ".yyyy...", "yyyy....", "yyy.....", "yyy.....", "yyyy....", ".yyyy...", "...yyyy."] }, 182, 54, false, undefined, 2);
    const flap = Math.floor(t / 6) % 2;
    const burrow = (x: number) => { ctx.fillStyle = SEA; ctx.fillRect(x - 12, ground, 24, 12); };
    const eels = (x: number, y: number) => { ctx.fillStyle = EEL_COLOUR; for (let k = 0; k < 4; k++) ctx.fillRect(x + 12, y - 22 + k * 3, 8, 1); };
    const wings = (x: number, y: number) => { ctx.fillStyle = PALETTE.k; if (flap) ctx.fillRect(x - 12, y - 34, 14, 8); else ctx.fillRect(x - 12, y - 12, 14, 6); };
    if (g.interlude === 0) {
      // Supper: the puffin flies home with a beak full of eels, and its puffling pops out of the burrow for them.
      burrow(160);
      const px = Math.min(136, -24 + t * 1.2), py = t < 134 ? 120 + Math.round(((t % 40) - 20) / 5) : Math.min(ground, 120 + (t - 134) * 2);
      big(PUFFIN[0], px, py);
      if (py < ground) wings(px, py);
      if (t < 230) eels(px, py);
      if (t > 200) sprite(ctx, { rows: ["..kkk..", ".kwwwk.", "kwewwwk", "kwwwwwo", ".kkkkk."] }, 162, ground - (t < 224 ? (t - 200) / 3 : 8), true, undefined, 2);
      if (t > 230) eels(136, ground - 4 - (Math.floor(t / 10) % 2) * 2);
      if (t > 250) centred(ctx, "SUPPER IS SERVED", 30, COLOURS.yellow);
    } else if (g.interlude === 1) {
      // The skua's mistake: it dives after the puffin, which drops into its burrow; the skua hits the turf.
      burrow(176);
      const px = Math.min(176, -24 + t * 1.4), py = px >= 176 ? Math.min(ground + 24, 110 + (t - 143) * 3) : 110;
      if (py < ground + 20) { big(PUFFIN[0], px, py); if (px < 176) { wings(px, py); eels(px, py); } }
      const sx = Math.min(150, -80 + t * 1.5), sy = t < 160 ? 96 : Math.min(ground, 96 + (t - 160) * 3);
      big(HUNTERS[2][sy >= ground ? 0 : flap], sx, sy);
      if (sy >= ground) {
        ctx.fillStyle = COLOURS.yellow;
        for (let k = 0; k < 4; k++) { const a = (t * 3 + k * 90) % 360; ctx.fillRect(sx - 14 + ((a * 28) / 360), ground - 40 + (k % 2) * 4, 3, 3); }
        if (t > 250) centred(ctx, "MIND THE TURF", 30, COLOURS.skua);
      }
    } else {
      // A wet raven: it struts along after an eel, and a wave rolls up over the cliff top and soaks it.
      const rx = Math.min(112, -24 + t), eelX = 140;
      if (t < 200) { ctx.fillStyle = EEL_COLOUR; ctx.fillRect(eelX, ground - 3, 8, 2); }
      big(HUNTERS[3][rx < 112 ? flap : 0], rx, ground);
      if (t > 150 && t < 260) {
        const front = W - (t - 150) * 3;
        ctx.fillStyle = PALETTE.u;
        ctx.fillRect(front, ground - 28, W - front, 28);
        ctx.fillStyle = COLOURS.white;
        for (let x = front; x < W; x += 6) ctx.fillRect(x, ground - 29 + (x % 4 === 0 ? 1 : 0), 3, 2);
      }
      if (t >= 260) {
        ctx.fillStyle = PALETTE.s;
        for (let k = 0; k < 8; k++) ctx.fillRect(rx - 16 + k * 4, ground - 40 + ((t + k * 7) % 12), 1, 3);
        centred(ctx, "ALL WASHED UP", 30, COLOURS.white);
      }
    }
  }

  // ---- The title screens ----------------------------------------------------------------------------------------

  /** The name in letters three times the size: orange, the top half lit yellow, a brown copy behind. */
  private logo(row: number): void {
    const ctx = this.ctx;
    for (const r of [row, row + 3]) {
      const word = "GOBBLE", x = Math.round((W - word.length * CELL * 3) / 2), y = r * CELL;
      text(ctx, word, x + 2, y + 2, PALETTE.b, 3);
      text(ctx, word, x, y, COLOURS.orange, 3);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, W, 9);
      ctx.clip();
      text(ctx, word, x, y, COLOURS.yellow, 3);
      ctx.restore();
    }
  }

  private title(g: Game, v: View): void {
    const ctx = this.ctx;
    const t = v.t;
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 3 * CELL, W, H);
    this.logo(4);
    // A puffin waddles across under the name, gobbling a row of eels.
    const px = ((t * 1.2) % (W + 64)) - 32;
    ctx.fillStyle = EEL_COLOUR;
    for (let x = 12; x < W; x += 12) if (x > px + 6) { ctx.fillRect(x - 2, 104, 1, 1); ctx.fillRect(x - 1, 103, 2, 1); ctx.fillRect(x + 1, 104, 1, 1); }
    sprite(ctx, PUFFIN[Math.floor(t / 6) % 2], px, 102);

    const cast = [
      ["REFUR THE FOX", "MAKES STRAIGHT FOR YOU"],
      ["MINKUR THE MINK", "HEADS YOU OFF"],
      ["SKUMUR THE SKUA", "WORKS WITH THE FOX"],
      ["HRAFN THE RAVEN", "KEEPS ITS DISTANCE"],
    ];
    cast.forEach(([name, way], i) => {
      if (t < 40 + i * 50) return;
      const r = 15 + i * 3;
      sprite(ctx, HUNTERS[i][Math.floor(t / 10) % 2], 2 * CELL + 4, r * CELL + 6);
      at(ctx, name, 5, r, CAST_COLOURS[i]);
      if (t >= 60 + i * 50) at(ctx, way, 5, r + 1, COLOURS.grey);
    });
    if (t >= 260) {
      ctx.fillStyle = EEL_COLOUR;
      ctx.fillRect(3 * CELL, 28 * CELL + 3, 1, 1); ctx.fillRect(3 * CELL + 1, 28 * CELL + 2, 2, 1); ctx.fillRect(3 * CELL + 3, 28 * CELL + 3, 1, 1);
      at(ctx, "10", 5, 28, COLOURS.white);
      sprite(ctx, FEATHER, 10 * CELL + 2, 28 * CELL + 3);
      at(ctx, "50", 12, 28, COLOURS.white);
      sprite(ctx, TREAT_ART.crab, 17 * CELL + 2, 28 * CELL + 3);
      at(ctx, "100+", 19, 28, COLOURS.white);
    }
    if (Math.floor(t / 30) % 2 === 0) centred(ctx, "PRESS ENTER OR TAP", 31, COLOURS.yellow);
    centred(ctx, "EXTRA PUFFIN AT 10000", 33, COLOURS.mint);
    void g;
  }

  private tableScreen(v: View): void {
    const ctx = this.ctx;
    centred(ctx, "BEST PUFFINS", 4, COLOURS.yellow);
    at(ctx, "NO", 2, 7, COLOURS.grey);
    at(ctx, "NAME", 6, 7, COLOURS.grey);
    right(ctx, "SCORE", 22, 7, COLOURS.grey);
    right(ctx, "LV", 26, 7, COLOURS.grey);
    if (!v.table) { centred(ctx, "THE TABLE IS OFFLINE", 16, COLOURS.dim); return; }
    if (v.table.length === 0) centred(ctx, "NO SCORES YET", 16, COLOURS.dim);
    const colours = [COLOURS.yellow, COLOURS.orange, COLOURS.mink, COLOURS.sky, COLOURS.mint];
    v.table.slice(0, 10).forEach((row, i) => {
      const r = 9 + i * 2, colour = colours[i % colours.length];
      right(ctx, String(i + 1), 3, r, colour);
      at(ctx, row.name.toUpperCase().slice(0, 10), 6, r, colour);
      right(ctx, String(row.score), 22, r, colour);
      right(ctx, String(row.level), 26, r, colour);
    });
    if (Math.floor(v.t / 30) % 2 === 0) centred(ctx, "PRESS ENTER OR TAP", 31, COLOURS.yellow);
  }

  private entryScreen(v: View): void {
    const ctx = this.ctx;
    const e = v.entry!;
    centred(ctx, "WHAT A GOBBLE!", 6, COLOURS.yellow);
    centred(ctx, `SCORE ${e.score}`, 9, COLOURS.white);
    if (e.state === "typing") {
      centred(ctx, "SIGN THE TABLE", 13, COLOURS.orange);
      const slots = 10, x0 = Math.round((W - slots * CELL) / 2);
      for (let i = 0; i < slots; i++) {
        const ch = e.name[i] ?? "";
        const x = x0 + i * CELL;
        ctx.fillStyle = i === e.cursor && Math.floor(v.t / 15) % 2 === 0 ? COLOURS.yellow : COLOURS.dim;
        ctx.fillRect(x, 17 * CELL + 9, 6, 1);
        if (ch) text(ctx, ch, x, 17 * CELL, i === e.cursor ? COLOURS.yellow : COLOURS.white);
      }
      centred(ctx, "TYPE, OR UP AND DOWN", 22, COLOURS.grey);
      centred(ctx, "LEFT AND RIGHT TO MOVE", 24, COLOURS.grey);
      centred(ctx, "ENTER WHEN DONE", 26, COLOURS.grey);
      centred(ctx, "ESC TO SKIP", 28, COLOURS.dim);
    } else if (e.state === "sending") centred(ctx, "CHECKING YOUR GAME...", 16, COLOURS.grey);
    else if (e.state === "sent") {
      centred(ctx, e.name.toUpperCase(), 15, COLOURS.orange);
      centred(ctx, e.rank ? `IS NUMBER ${e.rank}` : "IS ON THE TABLE", 17, COLOURS.white);
    } else centred(ctx, "THE TABLE COULD NOT BE REACHED", 16, COLOURS.red);
  }
}
