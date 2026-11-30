// Draws King Kong on a 224 × 256 canvas, scaled up by whole numbers with no smoothing. Every picture
// comes from art.ts; the layouts of the HUD, the tower screen and the attract screens are this game's own
// (docs/DESIGN.md, "Screens").
import { type Drum, type Game } from "../engine/game";
import { METERS, surface, W, H, type Ladder, type Platform } from "../engine/levels";
import { HAMMER_WARN } from "../engine/rules";
import {
  ADVANCE,
  APE,
  BLUE_SWAP,
  CAPTIVE,
  DRUM,
  DRUM_SIDE,
  FLAMES,
  FURNACE,
  glyph,
  HAMMER,
  HAMMER_SIDE,
  HEART,
  HERO,
  ITEMS,
  LIFE,
  PAIL,
  PAL,
  PUFF,
  RIVET,
  SPARK,
  SPRING,
  WILD_SWAP,
  type Sprite,
} from "./art";

type Ctx = CanvasRenderingContext2D;

// ---- sprites and text ----------------------------------------------------------------------------------------

const cache = new Map<string, HTMLCanvasElement>();

function bake(s: Sprite, swap: Record<string, string> | null, flipX: boolean, flipY: boolean): HTMLCanvasElement {
  const key = `${s.rows.join("/")}|${swap ? JSON.stringify(swap) : ""}|${flipX}|${flipY}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = s.w;
  c.height = s.h;
  const x = c.getContext("2d") as Ctx;
  for (let r = 0; r < s.h; r++) {
    for (let col = 0; col < s.w; col++) {
      let ch = s.rows[r][col];
      if (ch === ".") continue;
      if (swap && swap[ch]) ch = swap[ch];
      x.fillStyle = PAL[ch] ?? "#f0f";
      x.fillRect(flipX ? s.w - 1 - col : col, flipY ? s.h - 1 - r : r, 1, 1);
    }
  }
  cache.set(key, c);
  return c;
}

export function sprite(ctx: Ctx, s: Sprite, x: number, y: number, opts: { flip?: boolean; flipY?: boolean; swap?: Record<string, string> | null } = {}): void {
  ctx.drawImage(bake(s, opts.swap ?? null, !!opts.flip, !!opts.flipY), Math.round(x), Math.round(y));
}

export function text(ctx: Ctx, s: string, x: number, y: number, color = PAL.W, align: "left" | "center" | "right" = "left", scale = 1): void {
  const width = (s.length * ADVANCE - 1) * scale;
  let cx = Math.round(align === "center" ? x - width / 2 : align === "right" ? x - width : x);
  ctx.fillStyle = color;
  for (const ch of s.toUpperCase()) {
    const g = glyph(ch);
    if (g)
      for (let r = 0; r < g.length; r++)
        for (let c = 0; c < g[r].length; c++) if (g[r][c] === "#") ctx.fillRect(cx + c * scale, Math.round(y) + r * scale, scale, scale);
    cx += ADVANCE * scale;
  }
}

const pad = (n: number, w: number) => String(Math.max(0, Math.floor(n))).padStart(w, "0");

// ---- the HUD -------------------------------------------------------------------------------------------------

export function drawHud(ctx: Ctx, score: number, high: number, g: Game | null, frame: number): void {
  text(ctx, "1P", 4, 2, PAL.C);
  text(ctx, pad(score, 6), 20, 2, PAL.W);
  text(ctx, "BEST", 78, 2, PAL.H);
  text(ctx, pad(Math.max(high, score), 6), 106, 2, PAL.W);
  if (!g) return;
  for (let i = 0; i < Math.min(6, g.lives - (g.mode === "play" || g.mode === "dying" ? 0 : 0)); i++) sprite(ctx, LIFE, 4 + i * 9, 12);
  text(ctx, `LV${g.level}`, 78, 12, PAL.Y);
  text(ctx, `${g.meters}M`, 106, 12, PAL.Y);
  // The bonus, in a box of its own at the top right.
  const warn = g.bonus <= 1000 && g.mode === "play";
  ctx.fillStyle = PAL.e;
  ctx.fillRect(170, 1, 52, 20);
  ctx.fillStyle = PAL.K;
  ctx.fillRect(172, 3, 48, 16);
  text(ctx, "TIME", 196, 4, PAL.E, "center");
  if (!warn || Math.floor(frame / 12) % 2 === 0) text(ctx, pad(g.bonus, 4), 196, 12, warn ? PAL.R : PAL.W, "center");
}

// ---- scenery -------------------------------------------------------------------------------------------------

function girder(ctx: Ctx, p: Platform): void {
  for (let x = p.x1; x < p.x2; x += 8) {
    const w = Math.min(8, p.x2 - x);
    const y = Math.round(surface(p, x + w / 2));
    ctx.fillStyle = PAL.E;
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y + 6, w, 1);
    ctx.fillStyle = PAL.e;
    ctx.fillRect(x, y + 1, w, 5);
    ctx.fillStyle = PAL.E;
    for (let i = 0; i < 3 && i < w; i++) {
      ctx.fillRect(x + 1 + i, y + 2 + i, 1, 1);
      if (x + 6 - i < x + w) ctx.fillRect(x + 6 - i, y + 2 + i, 1, 1);
    }
  }
  for (const [a, b] of p.holes) {
    ctx.fillStyle = PAL.K;
    const y = Math.round(surface(p, a));
    ctx.fillRect(Math.round(a), y - 1, Math.round(b - a), 9);
  }
}

function belt(ctx: Ctx, p: Platform, frame: number): void {
  const y = Math.round(p.y1);
  ctx.fillStyle = PAL.D;
  ctx.fillRect(p.x1, y, p.x2 - p.x1, 7);
  ctx.fillStyle = PAL.M;
  ctx.fillRect(p.x1, y + 1, p.x2 - p.x1, 5);
  ctx.fillStyle = PAL.Y;
  const shift = ((Math.floor(frame / 3) * p.belt) % 8 + 8) % 8;
  for (let x = p.x1 + shift; x < p.x2 - 2; x += 8) {
    const dx = p.belt > 0 ? 0 : 2;
    ctx.fillRect(x + dx, y + 2, 1, 1);
    ctx.fillRect(x + 1, y + 3, 1, 1);
    ctx.fillRect(x + 2 - dx, y + 4, 1, 1);
  }
  for (const ex of [p.x1, p.x2 - 7]) {
    ctx.fillStyle = PAL.L;
    ctx.fillRect(ex + 1, y, 5, 7);
    ctx.fillRect(ex, y + 1, 7, 5);
    ctx.fillStyle = PAL.D;
    ctx.fillRect(ex + 3, y + 3, 1, 1);
  }
}

function lift(ctx: Ctx, p: Platform): void {
  const y = Math.round(p.y1);
  ctx.fillStyle = PAL.O;
  ctx.fillRect(p.x1, y, p.x2 - p.x1, 3);
  ctx.fillStyle = PAL.B;
  ctx.fillRect(p.x1, y + 3, p.x2 - p.x1, 1);
  ctx.fillRect(p.x1 + 2, y + 4, 2, 2);
  ctx.fillRect(p.x2 - 4, y + 4, 2, 2);
}

function ladder(ctx: Ctx, g: Game, l: Ladder): void {
  const top = Math.round(l.broken ? l.yTop : g.ladderTop(l));
  const bottom = Math.round(l.yBottom);
  const rail = (y1: number, y2: number) => {
    ctx.fillStyle = PAL.Y;
    ctx.fillRect(l.x - 4, y1, 1, y2 - y1);
    ctx.fillRect(l.x + 3, y1, 1, y2 - y1);
    ctx.fillStyle = PAL.O;
    for (let y = y2 - 3; y > y1; y -= 4) ctx.fillRect(l.x - 3, y, 6, 1);
  };
  if (l.broken) {
    rail(bottom - 12, bottom);
    rail(top + 1, top + 9);
  } else rail(top + 1, bottom);
}

function shafts(ctx: Ctx, g: Game): void {
  for (const s of g.def.shafts) {
    ctx.fillStyle = PAL.D;
    ctx.fillRect(s.x1 + 3, s.top, 1, s.bottom - s.top);
    ctx.fillRect(s.x2 - 4, s.top, 1, s.bottom - s.top);
    for (const y of [s.top - 10, s.bottom]) {
      ctx.fillStyle = PAL.M;
      ctx.fillRect(s.x1 - 2, y, s.x2 - s.x1 + 4, 8);
      ctx.fillStyle = PAL.Y;
      for (let x = s.x1; x < s.x2; x += 4) ctx.fillRect(x, y + 3, 2, 2);
    }
    // An arrow on the housing says which way the shaft runs.
    ctx.fillStyle = PAL.W;
    const mx = (s.x1 + s.x2) / 2;
    const ay = s.dir < 0 ? s.top - 8 : s.top - 4;
    for (let i = 0; i < 3; i++) ctx.fillRect(mx - i, s.dir < 0 ? ay + i : ay - i, 1 + 2 * i, 1);
  }
}

// ---- the stage ------------------------------------------------------------------------------------------------

function apeSprite(g: Game, t: number): Sprite {
  const a = g.ape;
  if (a.state === "lift") return APE.lift;
  if (a.state === "shove") return APE.shove;
  if (a.state === "stomp") return Math.floor(t / 10) % 2 === 0 ? APE.lift : APE.idle;
  return APE.idle;
}

function drawDrum(ctx: Ctx, b: Drum): void {
  if (b.kind === "pail") {
    sprite(ctx, PAIL, b.x - 6, b.y - 8);
    return;
  }
  const swap = b.variant === "blue" ? BLUE_SWAP : b.variant === "wild" ? WILD_SWAP : null;
  if (b.mode === "ladder") sprite(ctx, DRUM_SIDE, b.x - 6, b.y - 8, { swap });
  else {
    const turn = Math.floor(b.spin / 5) % 4;
    sprite(ctx, DRUM[b.vx < 0 ? 3 - turn : turn], b.x - 5, b.y - 10, { swap });
  }
}

function drawHero(ctx: Ctx, g: Game, x: number, y: number): void {
  const h = g.hero;
  const flip = h.dir < 0;
  if (h.state === "dead") {
    const t = g.modeT;
    if (t < 70) {
      const spin = [HERO.stand, HERO.climb1, HERO.stand, HERO.climb2][Math.floor(t / 6) % 4];
      sprite(ctx, spin, x - 6, y - 16, { flip: Math.floor(t / 12) % 2 === 1 });
    } else sprite(ctx, HERO.down, x - 8, y - 16, { flip });
    return;
  }
  if (h.state === "climb") {
    sprite(ctx, Math.floor(h.anim / 8) % 2 === 0 ? HERO.climb1 : HERO.climb2, x - 6, y - 16);
    return;
  }
  if (h.hammer > 0) {
    const flash = h.hammer < HAMMER_WARN && Math.floor(g.frame / 4) % 2 === 0 ? { O: "W", T: "Y", B: "Y" } : null;
    if (g.hammerUp) {
      sprite(ctx, HERO.hammerUp, x - 6, y - 16, { flip });
      sprite(ctx, HAMMER, x - 4 + (flip ? -2 : 2), y - 26, { swap: flash });
    } else {
      sprite(ctx, HERO.hammerDown, x - 6, y - 16, { flip });
      sprite(ctx, HAMMER_SIDE, flip ? x - 16 : x + 6, y - 9, { flip, swap: flash });
    }
    return;
  }
  if (h.state === "air") {
    sprite(ctx, HERO.jump, x - 6, y - 16, { flip });
    return;
  }
  const walk = h.moving ? [HERO.stand, HERO.walk1, HERO.stand, HERO.walk2][Math.floor(h.anim / 5) % 4] : HERO.stand;
  sprite(ctx, walk, x - 6, y - 16, { flip });
}

function captiveSpot(g: Game) {
  const c = g.def.captive;
  return { x: c.x, y: surface(g.plat(c.plat), c.x) };
}

/** Draws a stage and whatever is on it; also the clear and finale scenes. */
export function drawStage(ctx: Ctx, g: Game, frame: number): void {
  const d = g.def;
  shafts(ctx, g);
  const finale = g.mode === "finale" ? g.modeT : -1;
  for (const l of d.ladders) if (!(finale >= 40 && d.kind === "rivets" && l.high === 4)) ladder(ctx, g, l);
  for (const p of g.platforms) {
    if (p.lift !== 0) lift(ctx, p);
    else if (p.belt !== 0) belt(ctx, p, frame);
    else if (!(finale >= 40 && d.kind === "rivets" && p.id === 4)) girder(ctx, p);
  }
  for (const r of g.rivets) if (!r.removed) sprite(ctx, RIVET, r.x - 3, r.y - 1);
  if (d.furnace) {
    const fy = surface(g.plat(d.furnace.plat), d.furnace.x);
    sprite(ctx, FURNACE, d.furnace.x - 8, fy - 16);
    if (g.furnaceLit) {
      const tall = g.furnaceFlare > 0 ? 3 : 0;
      sprite(ctx, FLAMES[Math.floor(frame / 8) % 2], d.furnace.x - 8, fy - 25 - tall);
    }
  }
  if (d.kind === "girders") {
    // A pile of spare drums beside the ape.
    const p6 = g.plat(d.ape.plat);
    sprite(ctx, DRUM[0], 0, surface(p6, 4) - 10);
    sprite(ctx, DRUM[2], 0, surface(p6, 4) - 20);
  }
  for (const m of g.hammers) if (!m.taken) sprite(ctx, HAMMER, m.x - 4, m.y - 8);
  for (const it of g.items) if (!it.taken) sprite(ctx, ITEMS[it.kind], it.x - 5, it.y - 10);

  // The captive, the ape and the climber.
  const cap = captiveSpot(g);
  const a = g.ape;
  let ax = a.x;
  let ay = a.y;
  let capX = cap.x;
  let capY = cap.y;
  let apeFrame = apeSprite(g, frame);
  let apeFlipY = false;
  const t = g.modeT;
  if (g.mode === "clear") {
    if (t >= 60) apeFrame = APE.lift;
    if (t >= 70) {
      const k = Math.min(1, (t - 70) / 30);
      capX = cap.x + (a.x - cap.x) * k;
      capY = cap.y + (a.y - 30 - cap.y) * k;
    }
    if (t >= 100) {
      const up = (t - 100) * 1.6;
      ay -= up;
      capY -= up;
    }
  }
  if (finale >= 0) {
    if (finale < 40) apeFrame = Math.floor(finale / 6) % 2 === 0 ? APE.lift : APE.idle;
    else {
      const k = Math.min(1, (finale - 40) / 70);
      ay = a.y + (246 - a.y) * k * k;
      apeFrame = APE.lift;
      apeFlipY = finale < 110;
    }
  }
  sprite(ctx, apeFrame, ax - 16, ay - 28, { flipY: apeFlipY });
  if (a.holding && (g.mode === "play" || g.mode === "ready")) {
    if (a.holding === "spring") sprite(ctx, SPRING[0], ax - 6, ay - 40);
    else sprite(ctx, DRUM[0], ax - 5, ay - 38, { swap: a.holding === "blue" ? BLUE_SWAP : a.holding === "wild" ? WILD_SWAP : null });
  }
  if (finale >= 110) {
    // Dazed: stars circle the ape's head.
    for (let i = 0; i < 3; i++) {
      const k = (Math.floor(finale / 4) + i * 5) % 15;
      ctx.fillStyle = PAL.Y;
      ctx.fillRect(ax - 10 + k * 1.4, ay - 30 + (k % 5 === 0 ? 0 : 1), 2, 2);
    }
  }
  const waving = g.mode === "play" && Math.floor(frame / 20) % 6 < 2;
  if (finale >= 140) {
    sprite(ctx, CAPTIVE.wave, cap.x + 6, cap.y - 18);
  } else sprite(ctx, waving ? CAPTIVE.wave : CAPTIVE.stand, capX - 6, capY - 18, { flip: d.kind === "girders" });
  if (g.mode === "play" && Math.floor(frame / 60) % 5 === 0) {
    const left = cap.x > W / 2;
    text(ctx, "UP HERE!", left ? cap.x - 12 : cap.x + 12, cap.y - 16, PAL.H, left ? "right" : "left");
  }

  for (const b of g.drums) drawDrum(ctx, b);
  for (const s of g.sparks) sprite(ctx, SPARK[Math.floor((frame + s.id * 3) / 6) % 2], s.x - 5, s.y - 10);
  for (const s of g.springs) sprite(ctx, SPRING[s.vy < 0 ? 0 : 1], s.x - 6, s.y - 10);
  for (const p of g.puffs) sprite(ctx, PUFF[p.t < 12 ? 0 : 1], p.x - 4, p.y - 4);

  if (finale >= 140) {
    g.hero.dir = 1;
    drawHero(ctx, g, cap.x - 10, cap.y);
    if (finale >= 160) sprite(ctx, HEART, cap.x - 4, cap.y - 30);
    if (finale >= 190) {
      box(ctx, 40, 120, 144, 22);
      text(ctx, "YOU MADE IT!", W / 2, 128, PAL.Y, "center");
    }
  } else if (!(g.mode === "dying" && t > 140 && Math.floor(t / 4) % 2 === 0)) drawHero(ctx, g, g.hero.x, g.hero.y);
  if (g.mode === "clear") {
    if (t < 70) sprite(ctx, HEART, (g.hero.x + cap.x) / 2 - 4, Math.min(g.hero.y, cap.y) - 30);
    else if (t > 80) text(ctx, "!?", g.hero.x, g.hero.y - 26, PAL.W, "center");
  }
  for (const p of g.popups) text(ctx, p.text, Math.min(W - 20, Math.max(20, p.x)), Math.max(26, p.y - p.t / 4), PAL.W, "center");

  if (g.mode === "ready") {
    box(ctx, 52, 112, 120, 32);
    text(ctx, `LEVEL ${g.level}   ${g.meters}M`, W / 2, 118, PAL.Y, "center");
    if (Math.floor(t / 15) % 2 === 0) text(ctx, "READY!", W / 2, 130, PAL.W, "center");
  }
  if (g.mode === "over") {
    box(ctx, 56, 116, 112, 24);
    text(ctx, "GAME OVER", W / 2, 125, PAL.R, "center");
  }
}

export function box(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = PAL.e;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = PAL.K;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
}

// ---- the tower between stages ---------------------------------------------------------------------------------

export function drawInterlude(ctx: Ctx, g: Game, frame: number): void {
  const stages = g.stages;
  text(ctx, "KEEP CLIMBING!", W / 2, 34, PAL.Y, "center");
  const floors = g.stageIdx + 1;
  const base = 226;
  const step = 26;
  const cx = W / 2;
  // The scaffold: one floor for every stage climbed on this level, and the one to climb now.
  for (let i = 0; i < floors; i++) {
    const y = base - i * step;
    ctx.fillStyle = PAL.e;
    ctx.fillRect(cx - 28, y - step + 7, 2, step - 7);
    ctx.fillRect(cx + 26, y - step + 7, 2, step - 7);
    girder(ctx, { id: -1, x1: cx - 32, y1: y, x2: cx + 32, y2: y, belt: 0, lift: 0, holes: [] });
    const now = i === floors - 1;
    const label = `${(i + 1) * 25}M`;
    if (!now || Math.floor(frame / 10) % 2 === 0) text(ctx, label, cx - 40, y - 3, now ? PAL.W : PAL.M, "right");
    text(ctx, stages[i] === "rivets" ? "R" : stages[i] === "elevators" ? "L" : stages[i] === "conveyors" ? "B" : "G", cx + 40, y - 3, PAL.M);
  }
  const topY = base - (floors - 1) * step;
  sprite(ctx, APE.idle, cx - 16, topY - 54 + (Math.floor(frame / 16) % 2));
  const climbY = topY + 22 - Math.min(22, (frame % 200) / 4);
  sprite(ctx, HERO.climb1, cx - 6 - 20, climbY - 16);
  text(ctx, `LEVEL ${g.level}`, W / 2, 50, PAL.W, "center");
  text(ctx, `NEXT: ${METERS[g.kind]} M`, W / 2, 240, PAL.C, "center");
}

// ---- attract screens -------------------------------------------------------------------------------------------

/** The title: the name in big two-tone letters, with the ape on top of them. */
export function drawTitle(ctx: Ctx, frame: number, touch: boolean): void {
  const lines = ["KING", "KONG"];
  for (let i = 0; i < lines.length; i++) {
    const y = 72 + i * 36;
    text(ctx, lines[i], W / 2 + 4, y + 4, PAL.N, "center", 4);
    text(ctx, lines[i], W / 2, y, PAL.O, "center", 4);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, W, 12);
    ctx.clip();
    text(ctx, lines[i], W / 2, y, PAL.Y, "center", 4);
    ctx.restore();
  }
  sprite(ctx, Math.floor(frame / 30) % 4 === 0 ? APE.lift : APE.idle, W / 2 + 20, 44);
  sprite(ctx, HERO.stand, W / 2 - 52, 128);
  sprite(ctx, DRUM[Math.floor(frame / 5) % 4], W / 2 - 30 + ((frame / 2) % 60), 134);
  if (Math.floor(frame / 30) % 2 === 0) text(ctx, touch ? "TAP JUMP TO PLAY" : "PRESS SPACE TO PLAY", W / 2, 168, PAL.W, "center");
  text(ctx, "CLIMB THE GIRDERS", W / 2, 192, PAL.C, "center");
  text(ctx, "RESCUE THE PHOTOGRAPHER", W / 2, 202, PAL.C, "center");
  text(ctx, "ICELANDER.NET 2026", W / 2, 236, PAL.M, "center");
}

export interface TableRow {
  name: string;
  score: number;
  level: number;
  height: number;
}

export function drawTable(ctx: Ctx, rows: TableRow[] | null, frame: number, mine = -1): void {
  text(ctx, "TOP CLIMBERS", W / 2, 34, PAL.Y, "center");
  text(ctx, "NO  SCORE   NAME       LV  M", 8, 52, PAL.M);
  if (!rows) {
    text(ctx, "THE TABLE IS OFFLINE", W / 2, 120, PAL.M, "center");
    return;
  }
  if (rows.length === 0) text(ctx, "NO SCORES YET", W / 2, 120, PAL.M, "center");
  rows.slice(0, 10).forEach((r, i) => {
    const y = 66 + i * 15;
    const hl = i === mine && Math.floor(frame / 10) % 2 === 0;
    const col = hl ? PAL.Y : i === 0 ? PAL.O : PAL.W;
    text(ctx, String(i + 1).padStart(2, " "), 8, y, col);
    text(ctx, pad(r.score, 6), 32, y, col);
    text(ctx, r.name.slice(0, 10).toUpperCase(), 80, y, col);
    text(ctx, String(r.level), 152, y, col);
    text(ctx, String(r.height), 176, y, col);
  });
}

/** What everything is worth, with the pictures. */
export function drawPoints(ctx: Ctx, frame: number): void {
  text(ctx, "WHAT IT IS WORTH", W / 2, 34, PAL.Y, "center");
  const drum = DRUM[Math.floor(frame / 5) % 4];
  const rows: [Sprite[], string, Record<string, string> | null][] = [
    [[drum], "JUMP ONE          100", null],
    [[drum, drum], "JUMP TWO          300", null],
    [[drum, drum, drum], "JUMP MORE         800", null],
    [[HAMMER, drum], "SMASH A DRUM      300", null],
    [[HAMMER, SPARK[Math.floor(frame / 6) % 2]], "SMASH THE REST 300-800", null],
    [[ITEMS.camera, ITEMS.satchel, ITEMS.scarf], "PICK UP   300-800", null],
    [[RIVET], "PULL A RIVET      100", null],
  ];
  rows.forEach(([pics, label, swap], i) => {
    const y = 56 + i * 21;
    pics.forEach((s, k) => sprite(ctx, s, 6 + k * 11, y - 2, { swap }));
    text(ctx, label, 44, y, PAL.W);
  });
  text(ctx, "TIME LEFT IS ADDED", W / 2, 214, PAL.C, "center");
  text(ctx, "EXTRA CLIMBER AT 7000", W / 2, 226, PAL.C, "center");
}

/** The screen where a high score gets its name. */
export interface Entry {
  name: string;
  cursor: number;
  left: number;
  score: number;
}

export const KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-_'<>";

export function drawEntry(ctx: Ctx, e: Entry, frame: number): void {
  text(ctx, "A NEW HIGH SCORE!", W / 2, 40, PAL.Y, "center");
  text(ctx, pad(e.score, 6), W / 2, 56, PAL.W, "center");
  text(ctx, "SIGN THE TOWER:", W / 2, 76, PAL.C, "center");
  const shown = e.name.padEnd(10, "_");
  text(ctx, shown, W / 2, 92, PAL.W, "center");
  const cols = 10;
  for (let i = 0; i < KEYS.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const k = KEYS[i];
    const label = k === "<" ? "DEL" : k === ">" ? "END" : k;
    const x = label.length > 1 ? 66 + col * 60 : 30 + col * 17;
    const y = 116 + row * 18;
    const on = i === e.cursor;
    if (on) {
      ctx.fillStyle = Math.floor(frame / 8) % 2 === 0 ? PAL.O : PAL.R;
      ctx.fillRect(x - 3, y - 3, label.length * 6 + 5, 13);
    }
    text(ctx, label, x, y, on ? PAL.K : PAL.W);
  }
  text(ctx, "ARROWS TO PICK, JUMP TO TYPE", W / 2, 210, PAL.M, "center");
  text(ctx, `${Math.max(0, Math.ceil(e.left / 60))}`, W / 2, 226, PAL.Y, "center");
}

export { W as SCREEN_W, H as SCREEN_H };
