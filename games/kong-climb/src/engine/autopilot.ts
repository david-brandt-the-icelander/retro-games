// The climber in the attract-mode demo: a few plain habits, not a strong player. It heads for the
// nearest whole ladder up, climbs, and jumps when a drum or a spark comes close along its girder.
// The demo is only shown, never scored, so this lives beside the engine without being part of the rules.
import { NO_INPUT, type Game, type Input } from "./game";

export function autopilot(g: Game): Input {
  const h = g.hero;
  if (g.mode !== "play" || h.state === "dead" || h.state === "air") return NO_INPUT;
  if (h.state === "climb") {
    // Near the head of the ladder, wait while a drum rolls past above.
    const l = h.ladder;
    if (l && h.y - l.yTop < 18 && g.drums.some((d) => d.plat === l.high && Math.abs(d.x - l.x) < 26)) return NO_INPUT;
    return { ...NO_INPUT, up: true };
  }
  const here = h.plat;
  // A hazard coming along this girder.
  for (const o of [...g.drums, ...g.sparks]) {
    if (Math.abs(o.y - h.y) > 6) continue;
    const gap = o.x - h.x;
    const coming = "vx" in o && o.vx !== 0 ? Math.sign(o.vx) === -Math.sign(gap) : true;
    if (coming && Math.abs(gap) > 7 && Math.abs(gap) < 18) return { ...NO_INPUT, jump: true };
  }
  const goal = g.def.goal;
  const ups = g.def.ladders.filter((l) => l.low === here && !l.broken && l.ext === 1 && (goal === null || l.high <= goal));
  if (ups.length === 0) return NO_INPUT;
  let best = ups[0];
  for (const l of ups) if (Math.abs(l.x - h.x) < Math.abs(best.x - h.x)) best = l;
  // Wait at the foot while a drum is coming down this ladder, or is about to roll over its head.
  if (g.drums.some((d) => d.ladder === best || (d.plat === best.high && Math.abs(d.x - best.x) < 30))) return NO_INPUT;
  if (Math.abs(best.x - h.x) <= 2) return { ...NO_INPUT, up: true };
  return { ...NO_INPUT, left: best.x < h.x, right: best.x > h.x };
}
