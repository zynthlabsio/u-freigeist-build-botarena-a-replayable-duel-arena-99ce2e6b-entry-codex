// versions.js — version comparison. Runs bot version X and version Y against
// the same three opponents on the same seeds, shows the score difference, and
// lists every order where the result changed between the two versions.
import { BOT_IDS, BOTS } from './bots.js';
import { runDuel } from './duel.js';

export const COMPARE_SEEDS = ['7', '42', '99'];

export function compareVersions(botId, versionX = 'v1', versionY = 'v2', seeds = COMPARE_SEEDS) {
  const opponents = BOT_IDS.filter((id) => id !== botId);
  const rows = [];
  const changed = [];
  let totalX = 0;
  let totalY = 0;
  for (const opp of opponents) {
    for (const seed of seeds) {
      const dx = runDuel(botId, opp, seed, versionX, 'v1');
      const dy = runDuel(botId, opp, seed, versionY, 'v1');
      const sx = dx.totals[botId];
      const sy = dy.totals[botId];
      totalX += sx;
      totalY += sy;
      rows.push({
        opponent: opp,
        seed,
        scoreX: sx,
        scoreY: sy,
        diff: sy - sx,
        winnerX: dx.winner,
        winnerY: dy.winner,
        resultX: dx.winner === botId ? 'win' : dx.winner === null ? 'draw' : 'loss',
        resultY: dy.winner === botId ? 'win' : dy.winner === null ? 'draw' : 'loss',
      });
      for (let k = 0; k < dx.entries.length; k++) {
        const ex = dx.entries[k];
        const ey = dy.entries[k];
        if (ex.winner !== ey.winner || ex.profit !== ey.profit) {
          changed.push({
            opponent: opp,
            seed,
            leg: ex.leg,
            order: ex.n,
            size: ex.size,
            ceiling: ex.ceiling,
            winnerX: ex.winner,
            winnerY: ey.winner,
            bidX: ex.winner === botId ? (ex.winner === ex.seatA ? ex.bidA : ex.bidB) : null,
            bidY: ey.winner === botId ? (ey.winner === ey.seatA ? ey.bidA : ey.bidB) : null,
            profitX: ex.winner === botId ? ex.profit : 0,
            profitY: ey.winner === botId ? ey.profit : 0,
          });
        }
      }
    }
  }
  return {
    bot: botId,
    botName: BOTS[botId].name,
    versionX,
    versionY,
    rows,
    changed,
    totalX,
    totalY,
    totalDiff: totalY - totalX,
    duels: rows.length,
  };
}
