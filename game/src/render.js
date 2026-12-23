// render.js — the arena canvas. Draws the city grid, the current order's pickup
// and destination, both couriers, and the trail of delivered orders. Pure drawing:
// all state comes from the duel log, so the same step always draws the same frame.
import { BOTS } from './bots.js';
import { MAP_W, MAP_H } from './orders.js';

const BG = '#0c1424';
const STREET = '#1b2a44';
const BLOCK = '#13203a';

function toPx(x, y, w, h) {
  return [(x / MAP_W) * w, (y / MAP_H) * h];
}

export function drawArena(canvas, duel, index, progress) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);

  // City blocks and streets.
  ctx.fillStyle = BLOCK;
  for (let gx = 0; gx < 10; gx++) {
    for (let gy = 0; gy < 6; gy++) {
      if ((gx * 7 + gy * 3) % 5 === 0) continue;
      const [x, y] = toPx(gx * 10 + 1.2, gy * 10.6 + 1.2, w, h);
      const [x2, y2] = toPx(gx * 10 + 8.8, gy * 10.6 + 9.4, w, h);
      ctx.fillRect(x, y, x2 - x, y2 - y);
    }
  }
  ctx.strokeStyle = STREET;
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= 10; gx++) {
    const [x] = toPx(gx * 10, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let gy = 0; gy <= 6; gy++) {
    const [, y] = toPx(0, gy * 10.6, w, h);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  if (!duel) {
    ctx.fillStyle = '#7d8db0';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Pick two bots and a seed, then run the duel.', w / 2, h / 2);
    return;
  }

  const entries = duel.entries;
  const shown = Math.min(index, entries.length);
  const current = entries[Math.min(index, entries.length - 1)];

  // Faint dots for orders still to come, brighter for the current one.
  for (let k = shown; k < entries.length; k++) {
    const e = entries[k];
    const [px, py] = toPx(e.pickup.x, e.pickup.y, w, h);
    ctx.fillStyle = 'rgba(125,141,176,0.35)';
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delivered trail: small line from pickup to dest for every won order so far.
  for (let k = 0; k < shown; k++) {
    const e = entries[k];
    if (!e.winner) continue;
    const [px, py] = toPx(e.pickup.x, e.pickup.y, w, h);
    const [dx, dy] = toPx(e.dest.x, e.dest.y, w, h);
    ctx.strokeStyle = BOTS[e.winner].color + '55';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }

  if (current) {
    const [px, py] = toPx(current.pickup.x, current.pickup.y, w, h);
    const [dx, dy] = toPx(current.dest.x, current.dest.y, w, h);
    // Route of the current order.
    ctx.strokeStyle = '#e8eefc';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(dx, dy);
    ctx.stroke();
    ctx.setLineDash([]);
    // Pickup marker.
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06281a';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', px, py + 0.5);
    // Destination marker.
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(dx, dy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d1503';
    ctx.fillText('D', dx, dy + 0.5);
    ctx.textBaseline = 'alphabetic';
    // Order label.
    ctx.fillStyle = '#e8eefc';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Order #${current.n}  ·  leg ${current.leg}  ·  size ${current.size}  ·  ceiling ${current.ceiling}`, 12, 22);
  }

  // Couriers. The winner of the latest shown order rides pickup -> dest with the
  // tick progress; the other waits at its depot corner.
  const depots = {
    [duel.botA]: { x: 4, y: MAP_H - 4 },
    [duel.botB]: { x: MAP_W - 4, y: 4 },
  };
  for (const botId of [duel.botA, duel.botB]) {
    const bot = BOTS[botId];
    let pos = depots[botId];
    let label = bot.name;
    if (shown > 0) {
      const last = entries[shown - 1];
      if (last.winner === botId) {
        const t = Math.min(1, Math.max(0, progress));
        pos = {
          x: last.pickup.x + (last.dest.x - last.pickup.x) * t,
          y: last.pickup.y + (last.dest.y - last.pickup.y) * t,
        };
        label = `${bot.name} delivering #${last.n}`;
      }
    }
    const [x, y] = toPx(pos.x, pos.y, w, h);
    ctx.fillStyle = bot.color;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c1424';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#0c1424';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bot.name[0], x, y + 0.5);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = bot.color;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    const ly = botId === duel.botA ? h - 30 : h - 12;
    ctx.fillText(`● ${label}`, w - 12, ly);
    ctx.textAlign = 'left';
  }
}
