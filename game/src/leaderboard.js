// leaderboard.js — round-robin of all built-in bots. Each pair plays one duel
// (which already plays both seat orders inside it) on a fixed seed derived from
// the pair, so the table is identical on every load. League points: 3 per win,
// 1 per draw. Average score = total points over duels played.
import { BOT_IDS } from './bots.js';
import { runDuel } from './duel.js';

export function roundRobin(version = 'v1') {
  const rows = {};
  for (const id of BOT_IDS) {
    rows[id] = { bot: id, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0 };
  }
  const matches = [];
  for (let i = 0; i < BOT_IDS.length; i++) {
    for (let j = i + 1; j < BOT_IDS.length; j++) {
      const a = BOT_IDS[i];
      const b = BOT_IDS[j];
      const seed = `rr-${a}-vs-${b}`;
      const duel = runDuel(a, b, seed, version, version);
      const sa = duel.totals[a];
      const sb = duel.totals[b];
      const ra = rows[a];
      const rb = rows[b];
      ra.played += 1;
      rb.played += 1;
      ra.scoreFor += sa;
      ra.scoreAgainst += sb;
      rb.scoreFor += sb;
      rb.scoreAgainst += sa;
      let result = 'draw';
      if (sa > sb) {
        ra.wins += 1;
        rb.losses += 1;
        ra.points += 3;
        result = `${a} wins`;
      } else if (sb > sa) {
        rb.wins += 1;
        ra.losses += 1;
        rb.points += 3;
        result = `${b} wins`;
      } else {
        ra.draws += 1;
        rb.draws += 1;
        ra.points += 1;
        rb.points += 1;
      }
      matches.push({ a, b, seed, scoreA: sa, scoreB: sb, result, winner: duel.winner });
    }
  }
  const table = Object.values(rows)
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreFor / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.scoreFor - x.scoreFor || x.bot.localeCompare(y.bot));
  return { table, matches };
}
