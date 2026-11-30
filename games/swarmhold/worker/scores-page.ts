// The public high-score page, /games/retro/swarmhold/scores/: the table the game shows, as a web page in icelander.net's look.
import { escapeHtml, sitePage } from "./look";
import { PATH, type Row } from "./scores";

export function scoresPage(rows: Row[]): Response {
  const body = rows.length
    ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td class="num">${r.score.toLocaleString("en-US")}</td><td class="num">${r.level}</td></tr>`).join("\n")
    : `<tr><td colspan="4">No score recorded yet. Be the first.</td></tr>`;
  const main = `<div>
<p class="eyebrow">Games · Swarmhold</p>
<h1>High scores</h1>
<p class="lede">The best rescuers of the fallen city, and the level each one reached before the swarm or the clock got them. Scores are sent by the game at the end of a run and checked against how long the run lasted.</p>
</div>
<table>
<thead><tr><th>No</th><th>Name</th><th class="num">Score</th><th class="num">Level</th></tr></thead>
<tbody>
${body}
</tbody>
</table>`;
  const side = `<div class="block">
<p class="label">Swarmhold</p>
<a class="button" href="${PATH}/">Play Swarmhold</a>
<a class="link" href="/games/">← All the games</a>
</div>
<p class="note">Players enter the table with a name of their choosing when their run ends.</p>`;
  return sitePage("Swarmhold high scores", main, side);
}
