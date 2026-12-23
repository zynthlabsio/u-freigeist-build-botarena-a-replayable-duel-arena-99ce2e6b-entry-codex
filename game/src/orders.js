// orders.js — the 30-order sequence of a duel. One sequence per seed, played twice
// with the seats swapped. Every field derives from the seed: size 1-5 capacity units,
// price ceiling 8-28 points, cost 3 points per unit, plus a pickup and a destination
// on the arena map (map coordinates only; they never affect scoring).
import { hashSeed, mulberry32, randInt } from './rng.js';

export const ORDER_COUNT = 30;
export const COST_PER_UNIT = 3;
export const START_CAPACITY = 24;
export const MAP_W = 100;
export const MAP_H = 64;

export function generateOrders(seed) {
  const rng = mulberry32(hashSeed(seed));
  const orders = [];
  for (let n = 0; n < ORDER_COUNT; n++) {
    const size = randInt(rng, 1, 5);
    const ceiling = randInt(rng, 8, 28);
    let px = randInt(rng, 4, MAP_W - 4);
    let py = randInt(rng, 4, MAP_H - 4);
    let dx = randInt(rng, 4, MAP_W - 4);
    let dy = randInt(rng, 4, MAP_H - 4);
    if (px === dx && py === dy) dx = (dx + 17) % (MAP_W - 4) + 4;
    orders.push({
      n: n + 1,
      size,
      ceiling,
      cost: size * COST_PER_UNIT,
      pickup: { x: px, y: py },
      dest: { x: dx, y: dy },
    });
  }
  return orders;
}

// A bid is valid only when it is a whole number above the bot's cost, not above the
// price ceiling, and the bot still has enough capacity left for the order.
export function bidIsValid(bid, order, capacityLeft) {
  return (
    Number.isInteger(bid) &&
    bid > order.cost &&
    bid <= order.ceiling &&
    capacityLeft >= order.size
  );
}
