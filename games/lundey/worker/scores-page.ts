// The public high-score page, /games/lundey/scores/: the table the game shows between title screens, as a web page
// in icelander.net's look.
import { BASE } from "./config";
import { escapeHtml, sitePage } from "./look";

export interface Row { name: string; score: number; level: number; created: number }

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function scoresPage(rows: Row[]): Response {
  const body = rows.length
    ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td class="num">${r.score}</td><td class="num">${r.level}</td><td><time datetime="${day(r.created)}">${day(r.created)}</time></td></tr>`).join("\n")
    : `<tr><td colspan="5">No score recorded yet. Be the first.</td></tr>`;
  const main = `<div>
<p class="eyebrow">Games · Gobble Gobble</p>
<h1>High scores</h1>
<p class="lede">The hungriest puffins on the island. A score sent from the game is checked before it is listed: the server plays the whole game again from its recorded controls.</p>
</div>
<table>
<thead><tr><th>No</th><th>Name</th><th class="num">Score</th><th class="num">Level</th><th>Date</th></tr></thead>
<tbody>
${body}
</tbody>
</table>`;
  const side = `<div class="block">
<p class="label">Gobble Gobble</p>
<a class="button" href="${BASE}/">Play Gobble Gobble</a>
<a class="link" href="/games/">← All the games</a>
</div>
<p class="note">Players sign the table with a name of their choosing when their game ends. Only the name, the score, the level reached and the day are kept.</p>`;
  return sitePage("Gobble Gobble high scores", main, side);
}
