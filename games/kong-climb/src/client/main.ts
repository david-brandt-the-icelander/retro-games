// The page: a 224 × 256 canvas scaled by whole numbers, keyboard and touch input, and a fixed 60 Hz loop.
// It cycles through the attract screens (title, a demo, the high-score table, the points chart) until a
// player starts; it records every frame of a game for the high-score server, and asks for a name when
// a score makes the table.
import { autopilot } from "../engine/autopilot";
import { Game, type Input, type Mode } from "../engine/game";
import { H, W } from "../engine/levels";
import { Recorder } from "../engine/replay";
import { Sound } from "./audio";
import { cleanName, NAME_MAX } from "./name";
import { box, drawEntry, drawHud, drawInterlude, drawPoints, drawStage, drawTable, drawTitle, KEYS, text, type Entry, type TableRow } from "./render";
import { PAL } from "./art";
import { loadTable, newTicket, qualifies, submitGame, type Ticket } from "./scores";

const canvas = document.getElementById("screen") as HTMLCanvasElement;
const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
const stage = document.getElementById("stage") as HTMLElement;
const sound = new Sound();
const touch = window.matchMedia("(pointer: coarse)").matches;

type Screen = "title" | "demo" | "table" | "points" | "starting" | "play" | "entry" | "sending";

let screen: Screen = "title";
let screenT = 0;
let frame = 0;
let game: Game | null = null;
let demo: Game | null = null;
let ticket: Ticket | null = null;
let recorder = new Recorder();
let paused = false;
let high = 0;
let table: TableRow[] | null = null;
let mine = -1;
let entry: Entry | null = null;
let beat = 0;
let lastMode: Mode | null = null;
let scale = 1;

try {
  high = Number(localStorage.getItem("king-kong-high") ?? localStorage.getItem("kong-climb-high") ?? 0) || 0;
} catch {
  /* private mode: no stored best */
}
void loadTable().then((t) => (table = t));

// ---- the screen ------------------------------------------------------------------------------------------

function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min(stage.clientWidth / W, stage.clientHeight / H);
  scale = Math.max(1, Math.floor(fit * dpr));
  canvas.width = W * scale;
  canvas.height = H * scale;
  canvas.style.width = `${(W * scale) / dpr}px`;
  canvas.style.height = `${(H * scale) / dpr}px`;
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener("resize", resize);
resize();

function go(s: Screen): void {
  screen = s;
  screenT = 0;
}

// ---- input -----------------------------------------------------------------------------------------------

const held = new Set<string>();
const keyMap: Record<string, string> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "up",
  KeyW: "up",
  ArrowDown: "down",
  KeyS: "down",
  Space: "jump",
  KeyZ: "jump",
  KeyX: "jump",
};

const readInput = (): Input => ({ left: held.has("left"), right: held.has("right"), up: held.has("up"), down: held.has("down"), jump: held.has("jump") });

const attract = () => screen === "title" || screen === "demo" || screen === "table" || screen === "points";

async function start(): Promise<void> {
  if (screen === "starting") return;
  sound.unlock();
  go("starting");
  ticket = await newTicket();
  const seed = ticket ? ticket.seed : Math.floor(Math.random() * 2 ** 32);
  game = new Game(seed);
  recorder = new Recorder();
  paused = false;
  lastMode = null;
  held.clear();
  demo = null;
  go("play");
  sound.jingle("start");
}

/** A key or button press that means "go": starts a game from the attract screens. */
function pressGo(): void {
  if (attract()) void start();
  else if (screen === "play" && paused) paused = false;
}

function entryKey(k: string): void {
  if (!entry) return;
  if (k === "left") entry.cursor = (entry.cursor + KEYS.length - 1) % KEYS.length;
  else if (k === "right") entry.cursor = (entry.cursor + 1) % KEYS.length;
  else if (k === "up") entry.cursor = (entry.cursor + KEYS.length - 10) % KEYS.length;
  else if (k === "down") entry.cursor = (entry.cursor + 10) % KEYS.length;
  else if (k === "jump") typeKey(KEYS[entry.cursor]);
  sound.tone(600, 0.03, "square", 0.03);
}

function typeKey(ch: string): void {
  if (!entry) return;
  if (ch === "<") entry.name = entry.name.slice(0, -1);
  else if (ch === ">") void finishEntry();
  else if (entry.name.length < NAME_MAX) entry.name += ch;
}

window.addEventListener("keydown", (e) => {
  const k = keyMap[e.code];
  if (k || ["KeyP", "KeyM", "Escape", "Enter", "Backspace"].includes(e.code)) e.preventDefault();
  if (e.code === "KeyM" && screen !== "entry") {
    sound.muted = !sound.muted;
    document.getElementById("mute")?.setAttribute("aria-pressed", String(sound.muted));
    return;
  }
  if (screen === "entry") {
    if (e.code === "Enter") void finishEntry();
    else if (e.code === "Backspace") typeKey("<");
    else if (e.code.startsWith("Arrow") || e.code === "Space") {
      if (!e.repeat || e.code !== "Space") entryKey(keyMap[e.code]);
    } else if (e.key.length === 1 && /[A-Za-z0-9.'_-]/.test(e.key)) typeKey(e.key.toUpperCase());
    return;
  }
  if (e.repeat) return;
  if (attract()) {
    if (k === "jump" || e.code === "Enter") pressGo();
    return;
  }
  if (screen === "play" && (e.code === "KeyP" || e.code === "Escape")) {
    paused = !paused;
    return;
  }
  if (k) held.add(k);
  if (screen === "play" && paused && k) paused = false;
});
window.addEventListener("keyup", (e) => {
  const k = keyMap[e.code];
  if (k) held.delete(k);
});
window.addEventListener("blur", () => {
  held.clear();
  if (screen === "play" && game && game.mode !== "over") paused = true;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && screen === "play") paused = true;
});

for (const btn of document.querySelectorAll<HTMLElement>("[data-key]")) {
  const k = btn.dataset.key as string;
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    sound.unlock();
    btn.classList.add("down");
    if (screen === "entry") return entryKey(k);
    if (attract()) {
      if (k === "jump") pressGo();
      return;
    }
    held.add(k);
    if (paused) paused = false;
  });
  const off = (e: Event) => {
    e.preventDefault();
    held.delete(k);
    btn.classList.remove("down");
  };
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) btn.addEventListener(ev, off);
}
canvas.addEventListener("pointerdown", () => {
  sound.unlock();
  if (attract()) pressGo();
  else if (paused) paused = false;
});
document.getElementById("pause")?.addEventListener("click", () => {
  if (screen === "play") paused = !paused;
});
document.getElementById("mute")?.addEventListener("click", (e) => {
  sound.muted = !sound.muted;
  (e.currentTarget as HTMLElement).setAttribute("aria-pressed", String(sound.muted));
});

// ---- the end of a game -----------------------------------------------------------------------------------

async function gameOver(g: Game): Promise<void> {
  if (g.score > high) {
    high = g.score;
    try {
      localStorage.setItem("king-kong-high", String(high));
    } catch {
      /* ignore */
    }
  }
  table = (await loadTable()) ?? table;
  mine = -1;
  if (ticket && qualifies(g.score, table)) {
    entry = { name: "", cursor: 0, left: 45 * 60, score: g.score };
    go("entry");
    sound.jingle("hiscore");
  } else go("table");
}

async function finishEntry(): Promise<void> {
  if (!entry || screen !== "entry") return;
  const name = cleanName(entry.name) || "CLIMBER";
  entry = null;
  go("sending");
  if (ticket) {
    const res = await submitGame(ticket, recorder.runs, name);
    ticket = null;
    table = (await loadTable()) ?? table;
    if (res && table) mine = table.findIndex((r) => r.name === res.entry.name && r.score === res.entry.score);
  }
  go("table");
}

// ---- the loop --------------------------------------------------------------------------------------------

function modeSounds(g: Game): void {
  if (g.mode === lastMode) return;
  if (g.mode === "interlude" && lastMode !== null) sound.jingle("interlude");
  if (g.mode === "over") sound.jingle("over", 0.1);
  lastMode = g.mode;
}

function tick(): void {
  frame++;
  screenT++;
  switch (screen) {
    case "title":
      if (screenT > 420) {
        demo = new Game((Math.random() * 2 ** 32) >>> 0);
        go("demo");
      }
      break;
    case "demo":
      if (demo) {
        demo.step(autopilot(demo));
        if (demo.mode === "dying" && demo.modeT > 100) go("table");
      }
      if (screenT > 1800) go("table");
      break;
    case "table":
      if (screenT > 420) go(mine >= 0 ? "title" : "points");
      if (screenT > 420) mine = -1;
      break;
    case "points":
      if (screenT > 420) go("title");
      break;
    case "entry":
      if (entry && --entry.left <= 0) void finishEntry();
      break;
    case "play": {
      const g = game as Game;
      if (paused) break;
      if (g.mode === "over") {
        if (screenT > 0 && g.modeT > 150) {
          go("sending");
          void gameOver(g);
        }
        g.modeT++;
        break;
      }
      const input = readInput();
      recorder.push(input);
      g.step(input);
      for (const e of g.events) sound.event(e);
      modeSounds(g);
      if (g.mode === "play") {
        if (g.hero.moving && g.hero.state === "ground" && g.hero.anim % 10 === 0) sound.step();
        const hurry = g.bonus <= 1000;
        if (frame % (hurry ? 6 : 9) === 0) sound.music(g.kind, beat++, hurry, g.hero.hammer > 0);
      }
      if (g.score > high) high = g.score;
      break;
    }
  }
}

function draw(): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  switch (screen) {
    case "title":
    case "starting":
      drawHud(ctx, 0, high, null, frame);
      drawTitle(ctx, frame, touch);
      if (screen === "starting") text(ctx, "GET SET...", W / 2, 180, PAL.Y, "center");
      break;
    case "demo":
      if (demo) {
        drawHud(ctx, demo.score, high, demo, frame);
        if (demo.mode === "interlude") drawInterlude(ctx, demo, frame);
        else drawStage(ctx, demo, frame);
        box(ctx, 76, 228, 72, 20);
        text(ctx, "DEMO", W / 2, 235, PAL.Y, "center");
      }
      break;
    case "table":
    case "sending":
      drawHud(ctx, game?.score ?? 0, high, null, frame);
      if (screen === "sending") text(ctx, "CHECKING THE CLIMB...", W / 2, 120, PAL.Y, "center");
      else drawTable(ctx, table, frame, mine);
      break;
    case "points":
      drawHud(ctx, 0, high, null, frame);
      drawPoints(ctx, frame);
      break;
    case "entry":
      drawHud(ctx, game?.score ?? 0, high, null, frame);
      if (entry) drawEntry(ctx, entry, frame);
      break;
    case "play": {
      const g = game as Game;
      drawHud(ctx, g.score, high, g, frame);
      if (g.mode === "interlude") drawInterlude(ctx, g, frame);
      else drawStage(ctx, g, frame);
      if (paused) {
        ctx.fillStyle = "rgba(0,0,0,.6)";
        ctx.fillRect(0, 0, W, H);
        box(ctx, 64, 112, 96, 32);
        text(ctx, "PAUSED", W / 2, 118, PAL.Y, "center");
        text(ctx, touch ? "TAP TO GO ON" : "P TO GO ON", W / 2, 130, PAL.W, "center");
      }
      break;
    }
  }
}

let last = performance.now();
let acc = 0;
function loop(now: number): void {
  acc += Math.min(100, now - last);
  last = now;
  while (acc >= 1000 / 60) {
    tick();
    acc -= 1000 / 60;
  }
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// For the browser tests and for tinkering in the console.
(window as unknown as { kingKong: unknown }).kingKong = {
  get game() {
    return game;
  },
  get screen() {
    return screen;
  },
  start,
  held,
};
