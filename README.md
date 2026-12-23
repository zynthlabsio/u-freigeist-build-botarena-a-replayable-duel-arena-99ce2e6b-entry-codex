# BotArena — Sealed-Bid Duel Arena

A complete, playable browser app where autonomous bot strategies duel over
delivery orders. Two bots bid blind on 30 orders, twice, with the seats
swapped. The lowest valid bid wins each order; the winner spends capacity and
earns its bid minus its cost. Same seed + same bots = the same duel, every
time — replays step through the log order by order.

## How to open the app

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network, no accounts. `game/index.html` opens from any
static server (ES modules do not load from a `file://` URL in Chrome).

## The duel rules

- 30 delivery orders per leg, 2 legs per duel (seats swap, capacity resets).
- Each order: size 1–5 capacity units, price ceiling 8–28 points, cost 3
  points per unit. Each bot starts each leg with 24 capacity.
- Both bots see the order size, the ceiling and their own remaining capacity,
  then submit one hidden integer bid — or pass.
- A bid is valid only above the bot's cost, not above the ceiling, and with
  enough capacity left. The lowest valid bid wins. Equal bids go to **Seat A**
  (fixed priority, shown in the app). An order with no valid bid goes to
  nobody. The winner spends the capacity and earns `bid − cost`.
- Higher total score wins the duel; equal totals are a draw.

## Screens

1. **Arena** — pick bot A, bot B, versions and a seed; run the duel live or
   fast-forward (1×/4×/16×); play, pause, step forward and back; live bid
   feed, scoreboard, map with couriers, next orders.
2. **Replay** — open any finished duel from its seed, step through all 60
   orders, see both bids and exactly why each order was won or lost. The seed
   and the duel-log hash are shown in large type.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders inside one duel), wins/draws/losses, league points (3 per win,
   1 per draw), average score.
4. **Version Compare** — v1 vs v2 of one bot against the same 3 opponents on
   the same seeds (7, 42, 99), with the orders where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full
   duel log (import is verified against a fresh run of the seed).

## Built-in bots (`game/src/bots.js`)

- **Sprint** — bids low to win volume (cost + 1; v2 pays one more when the
  ceiling leaves room).
- **Marge** — bids for margin, passes thin orders (v2 accepts a smaller
  margin).
- **Taktik** — adapts to remaining capacity and orders left (v2 converts
  earlier, charges less).
- **Zufall-fix** — seeded pseudo-random bids (v2 caps bids at 70% of the
  margin, passes less).

## Bot interface

```js
bid(view, rng) -> number | null
// view = { size, ceiling, cost, capacityLeft, ordersLeft, leg, seat }
// rng  = () => [0, 1) — a seeded stream; only random bots use it
```

Add your own bot: copy one entry of `src/bots.js`, give it a new id, name,
colour and `bid` function, add it to `BOTS` — it appears in the pickers, the
leaderboard and the version comparison automatically.

## Determinism

Every stream derives from the seed (`src/rng.js`: FNV-1a + mulberry32). No
`Math.random` anywhere in sim logic. Re-running a seed reproduces the
identical 60-entry log; the log hash (`hashDuelLog` in `src/replay.js`) is
shown on the Arena and Replay screens.

## Screenshots

Staged deterministically with `?shot=N` (all staged states are real sim
results computed at load — see `game/src/shots.js`):

- `?shot=1` live duel in progress · `?shot=2` replay stepped to order 23 ·
  `?shot=3` leaderboard · `?shot=4` version comparison

## Files

- `game/index.html`, `game/game.css`, `game/src/` — the app (plain ES modules)
- `main.ts` — Node 22 program that writes `game/`, `screenshots/` and
  `dossier.json` to `/output` (see `MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged from the kit
- `serve.ts` — local static server for playtesting
