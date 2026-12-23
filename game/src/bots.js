// bots.js — the built-in bot strategies. A bot is a function that receives the
// visible state and returns one hidden integer bid, or null to pass:
//   bid(view, rng) -> number | null
//   view = { size, ceiling, cost, capacityLeft, ordersLeft, leg, seat }
//   rng  = () => [0, 1) — a seeded stream; only Zufall-fix uses it, so every bot
//          is deterministic for a given seed.
// Every strategy must respect the bid rules itself; the engine still validates
// every bid and treats an invalid one as a pass.

export const BOT_VERSIONS = ['v1', 'v2'];

function clampBid(bid, view) {
  if (!Number.isInteger(bid)) return null;
  if (bid <= view.cost || bid > view.ceiling) return null;
  if (view.capacityLeft < view.size) return null;
  return bid;
}

// Sprint — bids low to win volume. v1 takes a small slice of the available
// margin (30%) — still the lowest bid against margin-hungry rivals, but each
// win pays more than the bare minimum. v2 takes a bigger slice (45%), trading
// a few wins against random low bidders for a fatter margin on each win.
function bidSprint(view, _rng, version) {
  if (view.capacityLeft < view.size) return null;
  const share = version === 'v2' ? 0.45 : 0.3;
  const margin = view.ceiling - view.cost;
  if (margin < 1) return null;
  return clampBid(view.cost + Math.max(1, Math.floor(margin * share)), view);
}

// Marge — bids for margin and passes thin orders. v1 needs at least 8 points of
// margin and bids just under the ceiling. v2 accepts 6 points of margin and bids
// one point under the ceiling, winning a little more often for a little less.
function bidMarge(view, _rng, version) {
  if (view.capacityLeft < view.size) return null;
  const need = version === 'v2' ? 6 : 8;
  if (view.ceiling - view.cost < need) return null;
  return clampBid(view.ceiling - (version === 'v2' ? 1 : 2), view);
}

// Taktik — adapts to remaining capacity and orders left. When capacity is
// plentiful it bids cost + 1 to convert orders; when capacity is scarce it
// charges a share of the available margin. v2 converts earlier and charges less.
function bidTaktik(view, _rng, version) {
  if (view.capacityLeft < view.size) return null;
  const plenty = version === 'v2' ? 2.0 : 2.5;
  const share = version === 'v2' ? 0.4 : 0.6;
  if (view.capacityLeft > view.ordersLeft * plenty) return clampBid(view.cost + 1, view);
  const margin = view.ceiling - view.cost;
  if (margin < 1) return null;
  return clampBid(view.cost + Math.max(1, Math.ceil(margin * share)), view);
}

// Zufall-fix — seeded pseudo-random. v1 bids anywhere in the valid range and
// passes 15% of the time. v2 caps its bids at 70% of the margin and passes 8%,
// so it wastes less capacity on overpriced orders.
function bidZufallFix(view, rng, version) {
  if (view.capacityLeft < view.size) return null;
  const passChance = version === 'v2' ? 0.08 : 0.15;
  if (rng() < passChance) return null;
  const span = view.ceiling - view.cost;
  if (span < 1) return null;
  const top = version === 'v2' ? Math.max(1, Math.floor(span * 0.7)) : span;
  return clampBid(view.cost + 1 + Math.floor(rng() * top), view);
}

export const BOTS = {
  sprint: {
    id: 'sprint',
    name: 'Sprint',
    color: '#38bdf8',
    tagline: 'Bids low to win volume',
    desc: 'Takes a small slice of the available margin, so it stays the lowest bid against margin-hungry rivals. Wins the most orders at a modest profit each.',
    bid: bidSprint,
  },
  marge: {
    id: 'marge',
    name: 'Marge',
    color: '#f472b6',
    tagline: 'Bids for margin',
    desc: 'Passes thin orders and bids just under the ceiling. Wins few orders, but each one pays well.',
    bid: bidMarge,
  },
  taktik: {
    id: 'taktik',
    name: 'Taktik',
    color: '#a3e635',
    tagline: 'Adapts to capacity and orders left',
    desc: 'Converts cheaply while capacity is plentiful, charges a share of the margin once capacity gets scarce.',
    bid: bidTaktik,
  },
  zufall: {
    id: 'zufall',
    name: 'Zufall-fix',
    color: '#f59e0b',
    tagline: 'Seeded pseudo-random bids',
    desc: 'Bids a seeded random price inside the valid range. Unpredictable per order, fully reproducible per seed.',
    bid: bidZufallFix,
  },
};

export const BOT_IDS = Object.keys(BOTS);

export function botBid(botId, version, view, rng) {
  const bot = BOTS[botId];
  if (!bot) return null;
  const bid = bot.bid(view, rng, version);
  return Number.isInteger(bid) ? bid : null;
}
