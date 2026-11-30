// The public high-score page, /games/recreations/arcade/kong-climb/scores/: the table the game shows
// between its title screens, as a web page in icelander.net's look.
import { escapeHtml, sitePage } from "./look";
import type { Row } from "./scores";

export function scoresPage(rows: Row[] | null, base: string): Response {
  const body = !rows
    ? `<tr><td colspan="5">The table can't be read just now.</td></tr>`
    : rows.length
      ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td class="num">${r.score}</td><td class="num">${r.level}</td><td class="num">${r.height} m</td></tr>`).join("\n")
      : `<tr><td colspan="5">No score recorded yet. Be the first.</td></tr>`;
  const main = `<div>
<p class="eyebrow">Games · King Kong</p>
<h1>High scores</h1>
<p class="lede">The highest climbers. Every score is checked: the server plays the whole game again from its recorded controls before it is listed.</p>
</div>
<table>
<thead><tr><th>No</th><th>Name</th><th class="num">Score</th><th class="num">Level</th><th class="num">Reached</th></tr></thead>
<tbody>
${body}
</tbody>
</table>`;
  const side = `<div class="block">
<p class="label">King Kong</p>
<a class="button" href="${base}/">Play King Kong</a>
<a class="link" href="/games/">← All the games</a>
</div>
<p class="note">A score that makes the top ten asks for a name of up to ten letters when the game ends. Only the name is kept: no email or other personal data. Reached is the stage, in metres, where the game ended.</p>`;
  return sitePage("King Kong high scores", main, side);
}
