// A simple player, for the demo on the title screen and for tests: it heads for the nearest eel, feather or treat and
// shies away from hunters that come close, and chases mobbed ones. It is no champion.
import { Game } from "./game";
import { TREAT_SPOT, boardCol, col, open, row } from "./maze";
import { COLS, DX, DY, Dir, ROWS, opposite } from "./rules";

/** How near a hunter has to be before the autopilot minds it, in tiles. */
const WARY = 6;
const FAR = 1 << 20;

/** Steps from every tile to the nearest of `from`, along open tiles (the tunnels wrap). */
function distances(from: number[]): Int32Array {
  const d = new Int32Array(COLS * ROWS).fill(FAR);
  const queue: number[] = [];
  for (const t of from) if (d[t] === FAR) { d[t] = 0; queue.push(t); }
  for (let qi = 0; qi < queue.length; qi++) {
    const t = queue[qi], c = t % COLS, r = (t - c) / COLS;
    for (let w = 0; w < 4; w++) {
      const nc = (c + DX[w] + COLS) % COLS, nr = r + DY[w];
      if (!open(nc, nr)) continue;
      const n = nr * COLS + nc;
      if (d[n] === FAR) { d[n] = d[t] + 1; queue.push(n); }
    }
  }
  return d;
}

export function autopilot(g: Game): Dir | -1 {
  if (g.phase !== "play" && g.phase !== "ready") return -1;
  const p = g.puffin;
  const food: number[] = [];
  for (let i = 0; i < g.food.length; i++) if (g.food[i]) food.push(i);
  if (g.treat) food.push(row(TREAT_SPOT.y) * COLS + col(TREAT_SPOT.x));
  const tileOf = (x: number, y: number) => row(y) * COLS + boardCol(x);
  const out = g.hunters.filter((h) => h.state === "out");
  const lure = distances(food);
  const fear = distances(out.filter((h) => !h.scared).map((h) => tileOf(h.x, h.y)));
  const prey = distances(out.filter((h) => h.scared && g.fright > 90).map((h) => tileOf(h.x, h.y)));
  const worth = (t: number) => -2 * Math.min(lure[t], 60) - 3 * Math.min(prey[t], 20) * (prey[t] < 12 ? 1 : 0)
    - (fear[t] < WARY ? (WARY - fear[t]) * 50 : 0);

  const c = boardCol(p.x), r = row(p.y);
  let best: Dir | -1 = -1, bestWorth = 0;
  for (let d = 0; d < 4; d++) {
    const nc = (c + DX[d] + COLS) % COLS, nr = r + DY[d];
    if (!open(nc, nr)) continue;
    const w = worth(nr * COLS + nc) - (d === opposite(p.dir) ? 4 : 0);
    if (best < 0 || w > bestWorth) { best = d as Dir; bestWorth = w; }
  }
  return best;
}
