// The public high-score page, /games/retro/deep-claim/scores/: the shared table as a web page in icelander.net's look.
import { escapeHtml, sitePage } from "./look";
import { PATH, type Row } from "./scores";

export function scoresPage(rows: Row[]): Response {
  const body = rows.length
    ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td class="num">${r.score.toLocaleString("en-US")}</td><td class="num">${r.shaft}</td></tr>`).join("\n")
    : `<tr><td colspan="4">No haul recorded yet. Be the first.</td></tr>`;
  const main = `<div>
<p class="eyebrow">Games · Deep Claim</p>
<h1>Best hauls</h1>
<p class="lede">The richest claims worked on asteroid 4471 Halvard, in credits, and the deepest shaft each miner reached. The game sends a haul when its run ends, and it is checked against how long the run lasted.</p>
</div>
<table>
<thead><tr><th>No</th><th>Name</th><th class="num">Credits</th><th class="num">Shaft</th></tr></thead>
<tbody>
${body}
</tbody>
</table>`;
  const side = `<div class="block">
<p class="label">Deep Claim</p>
<a class="button" href="${PATH}/">Play Deep Claim</a>
<a class="link" href="/games/">← All the games</a>
</div>
<p class="note">Players enter the table with a name of their choosing when their run ends.</p>`;
  return sitePage("Deep Claim high scores", main, side);
}
