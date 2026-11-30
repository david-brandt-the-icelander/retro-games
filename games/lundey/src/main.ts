// The page: runs the game at a steady 60 steps a second and draws it each animation frame on the 224 × 288 screen,
// scaled up crisply. Between games it shows the title, a demo and the high-score table in turn. A game started with a
// seed the server issued is recorded, so at game over the player can sign the shared table and the server can replay
// the game to check the score.
import { autopilot } from "./engine/autopilot";
import { Game, Input } from "./engine/game";
import { Recorder } from "./engine/replay";
import { EEL_COUNT, FEATHER_COUNT } from "./engine/maze";
import { STEPS_PER_SECOND } from "./engine/rules";
import { NAME_MAX, cleanName } from "./name";
import { Ticket, loadTable, newTicket, qualifies, submitGame } from "./scores";
import { Controls, EntryKey } from "./ui/input";
import { H, Renderer, TableRow, View, W } from "./ui/render";
import { Sound } from "./ui/sound";

const BEST_KEY = "gobble.best";
const OLD_BEST_KEY = "lundey.best";
const SOUND_KEY = "gobble.sound";
const NAME_KEY = "gobble.name";
const TITLE_STEPS = 10 * STEPS_PER_SECOND;
const TABLE_STEPS = 8 * STEPS_PER_SECOND;
const LETTERS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-'_";

function load(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function save(key: string, value: string): void { try { localStorage.setItem(key, value); } catch { /* private window */ } }

const canvas = document.getElementById("screen") as HTMLCanvasElement;
canvas.width = W;
canvas.height = H;
const renderer = new Renderer(canvas.getContext("2d")!);

const game = new Game((Math.random() * 2 ** 32) >>> 0);
let best = Number(load(BEST_KEY) ?? load(OLD_BEST_KEY)) || 0;
let table: TableRow[] | null = null;
const view: View = { screen: "title", t: 0, table: null, high: best };

// ---- The shared table ------------------------------------------------------------------------------------------

let ticket: Ticket | null = null;
let playing: { ticket: Ticket | null; recorder: Recorder } | null = null;
let finished: { ticket: Ticket; runs: number[]; score: number } | null = null;

async function refreshTable(): Promise<void> {
  const t = await loadTable();
  if (t) { table = t; view.table = t; }
  view.high = Math.max(best, table?.[0]?.score ?? 0);
}
async function fetchTicket(): Promise<void> { ticket = await newTicket(); }
void refreshTable();
void fetchTicket();

// ---- Sound and controls ----------------------------------------------------------------------------------------

const sound = new Sound();
sound.on = load(SOUND_KEY) !== "off";
const soundButton = document.getElementById("sound") as HTMLButtonElement;
const showSound = () => {
  soundButton.textContent = sound.on ? "SOUND ON (M)" : "SOUND OFF (M)";
  soundButton.setAttribute("aria-pressed", String(sound.on));
};
const toggleSound = () => { sound.on = !sound.on; if (!sound.on) sound.stopHum(); save(SOUND_KEY, sound.on ? "on" : "off"); showSound(); };
showSound();

const controls = new Controls(document, canvas);
controls.onActivity = () => sound.unlock();
controls.onMute = toggleSound;
soundButton.addEventListener("click", (e) => { e.preventDefault(); sound.unlock(); toggleSound(); soundButton.blur(); });
document.querySelectorAll<HTMLElement>("[data-action]").forEach((el) => controls.bindButton(el, el.dataset.action!));

const inGame = () => view.screen === "game" && !game.demo && game.phase !== "attract";
const setMode = () => { document.body.dataset.phase = inGame() ? "playing" : view.screen === "entry" ? "entry" : "attract"; };

document.addEventListener("visibilitychange", () => {
  if (document.hidden && !game.paused && inGame() && (game.phase === "ready" || game.phase === "play")) controls.queuePause();
});

// ---- Screen size: as large as fits, in whole multiples of 224 × 288 when there is room for two or more ----------

function fit(): void {
  const pad = document.getElementById("pad")!;
  const landscape = matchMedia("(orientation: landscape) and (max-height: 540px) and (pointer: coarse)").matches;
  const availW = window.innerWidth - (landscape ? pad.offsetWidth + 48 : 32);
  const availH = window.innerHeight - (landscape ? 16 : pad.offsetHeight + 24);
  const dpr = window.devicePixelRatio || 1;
  let scale = Math.min(availW / W, availH / H);
  const device = Math.floor(scale * dpr);
  if (device >= 2) scale = device / dpr; // whole device pixels per game pixel: every pixel the same size
  canvas.style.width = `${Math.max(1, Math.floor(W * scale))}px`;
  canvas.style.height = `${Math.max(1, Math.floor(H * scale))}px`;
}
window.addEventListener("resize", fit);
fit();

// ---- Starting a game --------------------------------------------------------------------------------------------

const START: Input = { dir: -1, start: true, pause: false };

function startGame(): void {
  sound.stopHum();
  game.demo = false;
  game.phase = "attract";
  const t = ticket;
  ticket = null;
  game.nextSeed = t ? t.seed >>> 0 : (Math.random() * 2 ** 32) >>> 0;
  playing = { ticket: t, recorder: new Recorder() };
  view.screen = "game";
  view.t = 0;
  stepGame(START);
  void fetchTicket();
}

function stepGame(input: Input): void {
  game.step(input);
  playing?.recorder.push(input);
  for (const e of game.takeEvents()) if (!game.demo) sound.play(e);
  if (playing && game.phase === "over") {
    if (game.score > best) { best = game.score; save(BEST_KEY, String(best)); view.high = Math.max(view.high, best); }
    if (playing.ticket && qualifies(game.score, table)) finished = { ticket: playing.ticket, runs: playing.recorder.runs, score: game.score };
    playing = null;
  }
}

// ---- Signing the table ------------------------------------------------------------------------------------------

function beginEntry(): void {
  const name = (load(NAME_KEY) ?? "").toUpperCase().slice(0, NAME_MAX);
  view.screen = "entry";
  view.t = 0;
  view.entry = { name, cursor: Math.min(name.length, NAME_MAX - 1), score: finished!.score, state: "typing" };
  controls.onKey = entryKey;
}

function entryKey(k: EntryKey): void {
  const e = view.entry;
  if (!e || e.state !== "typing") return;
  const chars = e.name.padEnd(NAME_MAX, " ").split("");
  if ("char" in k) {
    const c = k.char.toUpperCase();
    if (!LETTERS.includes(c)) return;
    chars[e.cursor] = c;
    e.cursor = Math.min(NAME_MAX - 1, e.cursor + 1);
  } else if (k.key === "up" || k.key === "down") {
    const i = LETTERS.indexOf(chars[e.cursor]);
    chars[e.cursor] = LETTERS[(i + (k.key === "up" ? 1 : LETTERS.length - 1)) % LETTERS.length];
  } else if (k.key === "left") e.cursor = Math.max(0, e.cursor - 1);
  else if (k.key === "right") e.cursor = Math.min(NAME_MAX - 1, e.cursor + 1);
  else if (k.key === "back") { e.cursor = Math.max(0, e.cursor - (chars[e.cursor] === " " ? 1 : 0)); chars[e.cursor] = " "; }
  else if (k.key === "skip") { endEntry(); return; }
  else if (k.key === "done") { void send(chars.join("")); return; }
  e.name = chars.join("").trimEnd();
}

async function send(raw: string): Promise<void> {
  const e = view.entry!;
  const name = cleanName(raw);
  if (!name || !finished) { endEntry(); return; }
  save(NAME_KEY, name);
  e.name = name;
  e.state = "sending";
  const r = await submitGame(finished.ticket, finished.runs, name);
  finished = null;
  if (r) { e.state = "sent"; e.rank = r.entry.rank; } else e.state = "failed";
  void refreshTable();
  setTimeout(endEntry, 3000);
}

function endEntry(): void {
  controls.onKey = null;
  finished = null;
  view.entry = undefined;
  view.screen = "table";
  view.t = 0;
}

// ---- The loop ---------------------------------------------------------------------------------------------------

function step(): void {
  view.t++;
  const input = controls.read(inGame());
  if (view.screen === "entry") { setMode(); return; }
  if (input.start && !inGame()) { startGame(); setMode(); return; }

  if (view.screen === "title" || view.screen === "table") {
    if (view.t >= (view.screen === "title" ? TITLE_STEPS : TABLE_STEPS)) {
      if (view.screen === "title") { view.screen = "game"; game.newGame(true, (Math.random() * 2 ** 32) >>> 0); game.takeEvents(); }
      else view.screen = "title";
      view.t = 0;
    }
  } else {
    if (game.demo) input.dir = autopilot(game);
    stepGame(input);
    if (game.phase === "attract") {
      if (finished) beginEntry();
      else { view.screen = "table"; view.t = 0; void refreshTable(); }
    }
  }

  const routed = game.hunters.some((h) => h.state === "routed" || h.state === "entering");
  const mood = !inGame() || game.paused || game.phase !== "play" ? "none" : routed ? "routed" : game.fright > 0 ? "terns" : "sea";
  sound.background(mood, game.foodLeft / (EEL_COUNT + FEATHER_COUNT));
  setMode();
}

const STEP_MS = 1000 / STEPS_PER_SECOND;
let last = performance.now(), owed = 0;
function frame(now: number): void {
  owed += Math.min(250, now - last);
  last = now;
  while (owed >= STEP_MS) { step(); owed -= STEP_MS; }
  renderer.draw(game, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// So the game can be looked at from the browser's console (and by the browser tests).
(window as unknown as { gobble: { game: Game; view: View } }).gobble = { game, view };
