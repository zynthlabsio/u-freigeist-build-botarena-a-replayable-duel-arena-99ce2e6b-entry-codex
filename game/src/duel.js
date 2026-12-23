// duel.js — the sealed-bid duel engine. One duel = the same 30-order sequence
// played twice with the seats swapped; each bot starts each leg with 24 capacity.
// Lowest valid bid wins the order; on equal bids Seat A (the left seat) wins —
// a fixed priority, shown in the app. The winner spends the capacity and earns
// its bid minus its cost. An order with no valid bid goes to nobody. Higher
// total score wins the duel; equal totals are a draw.
import { hashSeed, mulberry32 } from './rng.js';
import { ORDER_COUNT, START_CAPACITY, bidIsValid, generateOrders } from './orders.js';
import { botBid } from './bots.js';

export const SEAT_PRIORITY = 'Seat A wins ties';

export function runDuel(botA, botB, seed, versionA = 'v1', versionB = 'v1') {
  const orders = generateOrders(seed);
  const entries = [];
  const totals = { [botA]: 0, [botB]: 0 };
  const wins = { [botA]: 0, [botB]: 0 };
  const capStart = { [botA]: START_CAPACITY, [botB]: START_CAPACITY };

  for (let leg = 0; leg < 2; leg++) {
    const seatA = leg === 0 ? botA : botB;
    const seatB = leg === 0 ? botB : botA;
    const verA = leg === 0 ? versionA : versionB;
    const verB = leg === 0 ? versionB : versionA;
    const cap = { [seatA]: START_CAPACITY, [seatB]: START_CAPACITY };
    // One seeded stream per seat per leg, so Zufall-fix is reproducible.
    const rngA = mulberry32(hashSeed(`${seed}|${seatA}|${verA}|leg${leg}`));
    const rngB = mulberry32(hashSeed(`${seed}|${seatB}|${verB}|leg${leg}`));
    for (let i = 0; i < ORDER_COUNT; i++) {
      const order = orders[i];
      const ordersLeft = ORDER_COUNT - i;
      const viewA = { size: order.size, ceiling: order.ceiling, cost: order.cost, capacityLeft: cap[seatA], ordersLeft, leg: leg + 1, seat: 'A' };
      const viewB = { size: order.size, ceiling: order.ceiling, cost: order.cost, capacityLeft: cap[seatB], ordersLeft, leg: leg + 1, seat: 'B' };
      let bidA = botBid(seatA, verA, viewA, rngA);
      let bidB = botBid(seatB, verB, viewB, rngB);
      const validA = bidA !== null && bidIsValid(bidA, order, cap[seatA]);
      const validB = bidB !== null && bidIsValid(bidB, order, cap[seatB]);
      if (!validA) bidA = null;
      if (!validB) bidB = null;
      let winner = null;
      let reason = '';
      if (bidA === null && bidB === null) {
        reason = 'No valid bid — order goes to nobody';
      } else if (bidA !== null && bidB === null) {
        winner = seatA;
        reason = `${seatA} bids alone`;
      } else if (bidA === null && bidB !== null) {
        winner = seatB;
        reason = `${seatB} bids alone`;
      } else if (bidA < bidB) {
        winner = seatA;
        reason = `Lower bid wins (${bidA} < ${bidB})`;
      } else if (bidB < bidA) {
        winner = seatB;
        reason = `Lower bid wins (${bidB} < ${bidA})`;
      } else {
        winner = seatA; // equal bids: fixed seat priority
        reason = `Equal bids ${bidA} = ${bidB} — Seat A wins ties`;
      }
      let profit = 0;
      if (winner !== null) {
        const bid = winner === seatA ? bidA : bidB;
        profit = bid - order.cost;
        cap[winner] -= order.size;
        totals[winner] += profit;
        wins[winner] += 1;
      }
      entries.push({
        leg: leg + 1,
        n: order.n,
        size: order.size,
        ceiling: order.ceiling,
        cost: order.cost,
        pickup: order.pickup,
        dest: order.dest,
        seatA,
        seatB,
        bidA,
        bidB,
        winner,
        profit,
        reason,
        capA: cap[seatA],
        capB: cap[seatB],
        scoreA: totals[seatA],
        scoreB: totals[seatB],
      });
    }
  }

  const scoreA = totals[botA];
  const scoreB = totals[botB];
  const winner = scoreA > scoreB ? botA : scoreB > scoreA ? botB : null;
  return {
    seed: String(seed),
    botA,
    botB,
    versionA,
    versionB,
    orders,
    entries,
    totals: { [botA]: scoreA, [botB]: scoreB },
    wins,
    capStart,
    winner,
    draw: winner === null,
  };
}

// State of a duel after the first `count` entries: running scores, capacities,
// orders won — everything the scoreboard and the map need at a given step.
export function stateAt(duel, count) {
  const shown = duel.entries.slice(0, count);
  const score = { [duel.botA]: 0, [duel.botB]: 0 };
  const won = { [duel.botA]: 0, [duel.botB]: 0 };
  const cap = { [duel.botA]: START_CAPACITY, [duel.botB]: START_CAPACITY };
  for (const e of shown) {
    if (e.winner !== null) {
      score[e.winner] += e.profit;
      won[e.winner] += 1;
      cap[e.winner] -= e.size;
    }
  }
  // Capacity resets at the start of leg 2 (entry index 30).
  if (count > ORDER_COUNT) {
    cap[duel.botA] = START_CAPACITY;
    cap[duel.botB] = START_CAPACITY;
    for (const e of shown.slice(ORDER_COUNT)) {
      if (e.winner !== null) cap[e.winner] -= e.size;
    }
  }
  return { score, won, cap, shown };
}
