// main.js — BotArena app controller. Flow: pick two bots + a seed -> run the duel
// (the engine computes all 60 orders at once) -> play it back order by order,
// step through the replay, check the leaderboard, or compare bot versions.
// Playback never re-rolls anything: it only walks the duel log.
import { BOTS, BOT_IDS } from './bots.js';
import { runDuel, stateAt, SEAT_PRIORITY } from './duel.js';
import { ORDER_COUNT, START_CAPACITY } from './orders.js';
import { drawArena } from './render.js';
import { exportDuelLog, importDuelLog, downloadText, hashDuelLog } from './replay.js';
import { roundRobin } from './leaderboard.js';
import { compareVersions, COMPARE_SEEDS } from './versions.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const TOTAL = ORDER_COUNT * 2;
const SPEEDS = { '1': 1200, '4': 300, '16': 90 };
const HISTORY_KEY = 'botarena-history-v1';
const DEFAULT_SEED = 'BOTARENA-7';

const state = {
  view: 'arena',
  duel: null,
  index: 0,
  progress: 1,
  playing: false,
  speed: '1',
  timer: null,
  lastAdvance: 0,
  board: null,
  versions: null,
  shot: false,
};

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function botOptions(selected) {
  return BOT_IDS.map((id) => `<option value="${id}"${id === selected ? ' selected' : ''}>${BOTS[id].name} — ${BOTS[id].tagline}</option>`).join('');
}

function versionOptions(selected) {
  return ['v1', 'v2'].map((v) => `<option value="${v}"${v === selected ? ' selected' : ''}>${v}</option>`).join('');
}

// ---------- duel lifecycle ----------

function currentSeed() {
  const v = $('seedInput').value.trim();
  return v === '' ? DEFAULT_SEED : v;
}

function runNewDuel(autoplay) {
  const botA = $('botASelect').value;
  const botB = $('botBSelect').value;
  const versionA = $('verASelect').value;
  const versionB = $('verBSelect').value;
  state.duel = runDuel(botA, botB, currentSeed(), versionA, versionB);
  state.index = 0;
  state.progress = 0;
  state.playing = false;
  stopTimer();
  if (autoplay) startPlaying();
  renderAll();
}

function startPlaying() {
  if (!state.duel || state.index >= TOTAL) return;
  state.playing = true;
  state.lastAdvance = performance.now();
  stopTimer();
  state.timer = setInterval(advanceTick, SPEEDS[state.speed]);
}

function stopTimer() {
  if (state.timer !== null) {
    clearInterval(state.timer);
    state.timer = null;
  }
}

function pausePlaying() {
  state.playing = false;
  stopTimer();
  renderAll();
}

function advanceTick() {
  if (!state.duel) return;
  if (state.index >= TOTAL) {
    pausePlaying();
    saveHistory();
    return;
  }
  state.index += 1;
  state.progress = 0;
  state.lastAdvance = performance.now();
  if (state.index >= TOTAL) {
    pausePlaying();
    saveHistory();
  }
  renderAll();
}

function step(delta) {
  if (!state.duel) return;
  pausePlaying();
  state.index = Math.min(TOTAL, Math.max(0, state.index + delta));
  state.progress = 1;
  renderAll();
}

// ---------- persistence ----------

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveHistory() {
  if (!state.duel) return;
  try {
    const hist = loadHistory();
    const rec = {
      seed: state.duel.seed,
      botA: state.duel.botA,
      botB: state.duel.botB,
      versionA: state.duel.versionA,
      versionB: state.duel.versionB,
      totals: state.duel.totals,
      winner: state.duel.winner,
      logHash: hashDuelLog(state.duel),
      at: new Date().toISOString(),
    };
    if (!hist.some((h) => h.seed === rec.seed && h.botA === rec.botA && h.botB === rec.botB && h.logHash === rec.logHash)) {
      hist.unshift(rec);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(hist.slice(0, 20)));
    }
  } catch {
    // Storage unavailable: history is a convenience, not part of the duel.
  }
}

// ---------- rendering ----------

function scoreCard(botId, otherId, st, isLeader) {
  const bot = BOTS[botId];
  const capPct = Math.round((st.cap[botId] / START_CAPACITY) * 100);
  const total = st.won[botId] + st.won[otherId];
  const rate = total ? Math.round((st.won[botId] / total) * 100) : 0;
  return `<div class="botcard" style="border-color:${bot.color}">
    <div class="botname" style="color:${bot.color}">${isLeader ? '▸ ' : ''}${bot.name}</div>
    <div class="botdesc">${bot.tagline}</div>
    <div class="bigscore">${st.score[botId]} <span class="unit">pts</span></div>
    <div class="statrow"><span>Orders won</span><b>${st.won[botId]}</b></div>
    <div class="statrow"><span>Win rate</span><b>${rate}%</b></div>
    <div class="statrow"><span>Capacity left</span><b>${st.cap[botId]} / ${START_CAPACITY}</b></div>
    <div class="capbar"><div style="width:${capPct}%;background:${bot.color}"></div></div>
  </div>`;
}

function feedRow(e, duel) {
  const a = BOTS[e.seatA];
  const b = BOTS[e.seatB];
  const win = e.winner ? BOTS[e.winner].name : '—';
  return `<div class="feedrow">
    <span class="ford">L${e.leg} #${String(e.n).padStart(2, '0')}</span>
    <span class="fsize">${e.size}u · cap ${e.ceiling}</span>
    <span class="fbid" style="color:${a.color}">${e.bidA === null ? 'pass' : e.bidA}</span>
    <span class="fvs">vs</span>
    <span class="fbid" style="color:${b.color}">${e.bidB === null ? 'pass' : e.bidB}</span>
    <span class="fwin" style="color:${e.winner ? BOTS[e.winner].color : '#7d8db0'}">${win}${e.winner ? ` +${e.profit}` : ''}</span>
  </div>`;
}

function renderArena() {
  const d = state.duel;
  if (!d) return;
  const st = stateAt(d, state.index);
  const finished = state.index >= TOTAL;
  const leader = finished ? d.winner : st.score[d.botA] > st.score[d.botB] ? d.botA : st.score[d.botB] > st.score[d.botA] ? d.botB : null;
  $('scoreboard').innerHTML =
    scoreCard(d.botA, d.botB, st, leader === d.botA) + scoreCard(d.botB, d.botA, st, leader === d.botB);
  const leg = state.index >= ORDER_COUNT ? 2 : 1;
  const ord = state.index >= TOTAL ? TOTAL : (state.index % ORDER_COUNT) + 1;
  $('duelStatus').textContent = finished
    ? d.winner ? `Finished — ${BOTS[d.winner].name} wins ${d.totals[d.botA]}–${d.totals[d.botB]}` : `Finished — draw ${d.totals[d.botA]}–${d.totals[d.botB]}`
    : state.index === 0
      ? `Ready — leg 1 of 2 · ${TOTAL} orders · ${SEAT_PRIORITY}`
      : `Leg ${leg} · order ${ord} of ${ORDER_COUNT} · ${state.index}/${TOTAL} played · ${SEAT_PRIORITY}`;
  $('seedStrip').innerHTML = `<span class="seedlabel">SEED</span> <span class="seedval">${esc(d.seed)}</span>
    <span class="seedlabel">LOG</span> <span class="seedval">#${hashDuelLog(d).slice(0, 12)}</span>`;
  const e = d.entries[Math.min(state.index, TOTAL - 1)];
  if (e && state.index > 0) {
    const cur = d.entries[state.index - 1];
    $('orderCard').innerHTML = `<b>Last order — L${cur.leg} #${cur.n}</b>
      <div>Size ${cur.size}u · cost ${cur.cost} · ceiling ${cur.ceiling} · pickup (${cur.pickup.x}, ${cur.pickup.y}) → dest (${cur.dest.x}, ${cur.dest.y})</div>
      <div>${BOTS[cur.seatA].name} bid <b style="color:${BOTS[cur.seatA].color}">${cur.bidA === null ? 'pass' : cur.bidA}</b> · ${BOTS[cur.seatB].name} bid <b style="color:${BOTS[cur.seatB].color}">${cur.bidB === null ? 'pass' : cur.bidB}</b></div>
      <div class="why">${esc(cur.reason)}${cur.winner ? ` — ${BOTS[cur.winner].name} earns ${cur.profit} pts.` : '.'}</div>`;
  } else {
    $('orderCard').innerHTML = `<b>No order played yet</b><div>Press play or step to resolve the first order. Both bots bid blind; the lowest valid bid wins.</div><div class="why">${SEAT_PRIORITY}.</div>`;
  }
  const upcoming = d.entries.slice(state.index, state.index + 4);
  $('upcomingList').innerHTML = upcoming.length
    ? upcoming.map((o) => `<div class="uprow"><span>L${o.leg} #${o.n}</span><span>${o.size}u</span><span>ceiling ${o.ceiling}</span><span>cost ${o.cost}</span></div>`).join('')
    : '<div class="uprow"><span>All 60 orders played.</span></div>';
  const feed = $('feedList');
  feed.innerHTML = st.shown.map((x) => feedRow(x, d)).join('') || '<div class="feedempty">No bids yet.</div>';
  feed.scrollTop = feed.scrollHeight;
  $('btnPlay').textContent = state.playing ? '⏸ Pause' : '▶ Play';
  drawArena($('arenaCanvas'), d, state.index, state.progress);
}

function renderReplay() {
  const d = state.duel;
  if (!d) return;
  $('replaySeed').innerHTML = `<span class="seedlabel">SEED</span> <span class="seedval">${esc(d.seed)}</span>
    <span class="seedlabel">LOG</span> <span class="seedval">#${hashDuelLog(d).slice(0, 12)}</span>`;
  const slider = $('timeline');
  slider.max = TOTAL;
  slider.value = state.index;
  $('timelineLabel').textContent = `Order ${Math.min(state.index, TOTAL)} / ${TOTAL}${state.index === 0 ? ' — nothing played yet' : ''}`;
  const idx = Math.min(Math.max(state.index - 1, 0), TOTAL - 1);
  const e = d.entries[idx];
  if (state.index === 0) {
    $('orderDetail').innerHTML = '<b>Step forward to inspect an order.</b><div>Every order shows both hidden bids, the winner, and exactly why it was won or lost.</div>';
  } else {
    const st = stateAt(d, state.index);
    $('orderDetail').innerHTML = `<b>Leg ${e.leg} · order #${e.n} — ${e.winner ? BOTS[e.winner].name + ' wins' : 'nobody wins'}</b>
      <div>Size ${e.size}u · cost ${e.cost} · ceiling ${e.ceiling}</div>
      <div>${BOTS[e.seatA].name} (Seat A) bid <b style="color:${BOTS[e.seatA].color}">${e.bidA === null ? 'pass' : e.bidA}</b> · ${BOTS[e.seatB].name} (Seat B) bid <b style="color:${BOTS[e.seatB].color}">${e.bidB === null ? 'pass' : e.bidB}</b></div>
      <div class="why">${esc(e.reason)}${e.winner ? ` — profit ${e.profit} pts.` : '.'}</div>
      <div>Running score — ${BOTS[d.botA].name} ${st.score[d.botA]} · ${BOTS[d.botB].name} ${st.score[d.botB]} · capacity ${st.cap[d.botA]} / ${st.cap[d.botB]}</div>`;
  }
  const hist = loadHistory();
  $('historyList').innerHTML = hist.length
    ? hist.map((h, i) => `<div class="histrow" data-i="${i}"><span class="hseed">${esc(h.seed)}</span><span>${BOTS[h.botA].name} ${h.totals[h.botA]} – ${h.totals[h.botB]} ${BOTS[h.botB].name}</span><span class="hhash">#${h.logHash.slice(0, 8)}</span><button data-load="${i}">Replay</button></div>`).join('')
    : '<div class="feedempty">No finished duels yet — play one to the end and it lands here.</div>';
  $('historyList').querySelectorAll('[data-load]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const h = loadHistory()[Number(btn.dataset.load)];
      if (!h) return;
      $('botASelect').value = h.botA;
      $('botBSelect').value = h.botB;
      $('verASelect').value = h.versionA;
      $('verBSelect').value = h.versionB;
      $('seedInput').value = h.seed;
      state.duel = runDuel(h.botA, h.botB, h.seed, h.versionA, h.versionB);
      state.index = 0;
      state.progress = 1;
      pausePlaying();
      showView('replay');
    });
  });
  drawArena($('replayCanvas'), d, state.index, state.progress);
}

function renderBoard() {
  if (!state.board) state.board = roundRobin($('boardVersion').value);
  const { table, matches } = state.board;
  $('boardTable').innerHTML = `<table>
    <thead><tr><th>#</th><th>Bot</th><th>P</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>For</th><th>Against</th></tr></thead>
    <tbody>${table.map((r, i) => `<tr><td>${i + 1}</td><td style="color:${BOTS[r.bot].color}"><b>${BOTS[r.bot].name}</b></td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td><td>${r.scoreFor}</td><td>${r.scoreAgainst}</td></tr>`).join('')}</tbody></table>
    <p class="note">Round-robin of all ${BOT_IDS.length} built-in bots — each pair plays one duel (both seat orders inside it) on a fixed seed. 3 league points per win, 1 per draw.</p>`;
  $('boardMatches').innerHTML = matches.map((m) => `<div class="matchrow"><span>${BOTS[m.a].name} vs ${BOTS[m.b].name}</span><span>${m.scoreA} – ${m.scoreB}</span><span class="hhash">seed ${esc(m.seed)}</span><span>${m.result}</span></div>`).join('');
  $('boardRoster').innerHTML = BOT_IDS.map((id) => `<div class="botcard" style="border-color:${BOTS[id].color}">
    <div class="botname" style="color:${BOTS[id].color}">${BOTS[id].name}</div>
    <div class="botdesc">${BOTS[id].tagline}</div>
    <div style="font-size:13px;line-height:1.5">${BOTS[id].desc}</div>
  </div>`).join('');
}

function renderVersions() {
  if (!state.versions) state.versions = compareVersions($('verBotSelect').value, 'v1', 'v2');
  const v = state.versions;
  const better = v.totalDiff > 0 ? 'v2 ahead' : v.totalDiff < 0 ? 'v1 ahead' : 'level';
  $('verSummary').innerHTML = `<div class="versum">
    <div><span class="vbig">${BOTS[v.bot].name} v1</span><span class="vscore">${v.totalX} pts</span></div>
    <div class="vs">VS</div>
    <div><span class="vbig">${BOTS[v.bot].name} v2</span><span class="vscore">${v.totalY} pts</span></div>
    <div class="vdiff">${v.totalDiff >= 0 ? '+' : ''}${v.totalDiff} pts — ${better} over ${v.duels} duels (${COMPARE_SEEDS.length} seeds × ${BOT_IDS.length - 1} opponents)</div>
  </div>
  <table><thead><tr><th>Opponent</th><th>Seed</th><th>v1 score</th><th>v2 score</th><th>Diff</th><th>v1 result</th><th>v2 result</th></tr></thead>
  <tbody>${v.rows.map((r) => `<tr><td>${BOTS[r.opponent].name}</td><td>${esc(r.seed)}</td><td>${r.scoreX}</td><td>${r.scoreY}</td><td><b>${r.diff >= 0 ? '+' : ''}${r.diff}</b></td><td>${r.resultX}</td><td>${r.resultY}</td></tr>`).join('')}</tbody></table>`;
  $('verChanged').innerHTML = v.changed.length
    ? `<h3>Orders where the result changed (${v.changed.length})</h3>
      <table><thead><tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size</th><th>Ceil</th><th>v1 winner</th><th>v2 winner</th><th>v1 profit</th><th>v2 profit</th></tr></thead>
      <tbody>${v.changed.map((c) => `<tr><td>${BOTS[c.opponent].name}</td><td>${esc(c.seed)}</td><td>${c.leg}</td><td>#${c.order}</td><td>${c.size}u</td><td>${c.ceiling}</td><td>${c.winnerX ? BOTS[c.winnerX].name : 'nobody'}</td><td>${c.winnerY ? BOTS[c.winnerY].name : 'nobody'}</td><td>${c.profitX}</td><td>${c.profitY}</td></tr>`).join('')}</tbody></table>`
    : '<h3>Orders where the result changed (0)</h3><p class="note">No order changed hands between v1 and v2 on these seeds and opponents.</p>';
}

function renderDev() {
  const d = state.duel;
  $('devCurrent').textContent = d
    ? `Current duel: ${BOTS[d.botA].name} ${d.versionA} vs ${BOTS[d.botB].name} ${d.versionB} · seed ${d.seed} · log #${hashDuelLog(d).slice(0, 12)}`
    : 'No duel yet — run one from the Arena tab.';
}

function renderAll() {
  if (state.view === 'arena') renderArena();
  else if (state.view === 'replay') renderReplay();
  else if (state.view === 'board') renderBoard();
  else if (state.view === 'versions') renderVersions();
  else if (state.view === 'dev') renderDev();
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === state.view));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${state.view}`));
  // Playtest/shoot hook: the page is staged and rendered.
  window.__shotReady = true;
}

function showView(view) {
  state.view = view;
  if (view === 'board') state.board = roundRobin($('boardVersion').value);
  if (view === 'versions') state.versions = compareVersions($('verBotSelect').value, 'v1', 'v2');
  renderAll();
}

// ---------- animation loop (courier rides the current order) ----------

function loop(now) {
  if (state.duel && state.playing) {
    const tickMs = SPEEDS[state.speed];
    state.progress = Math.min(1, (now - state.lastAdvance) / tickMs);
  }
  if (state.view === 'arena' || state.view === 'replay') {
    const canvas = state.view === 'arena' ? $('arenaCanvas') : $('replayCanvas');
    drawArena(canvas, state.duel, state.index, state.progress);
  }
  requestAnimationFrame(loop);
}

// ---------- wiring ----------

function init() {
  $('botASelect').innerHTML = botOptions('sprint');
  $('botBSelect').innerHTML = botOptions('zufall');
  $('verASelect').innerHTML = versionOptions('v1');
  $('verBSelect').innerHTML = versionOptions('v1');
  $('verBotSelect').innerHTML = BOT_IDS.map((id) => `<option value="${id}">${BOTS[id].name}</option>`).join('');
  $('seedInput').value = DEFAULT_SEED;

  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));
  $('btnRun').addEventListener('click', () => runNewDuel(true));
  $('btnPlay').addEventListener('click', () => (state.playing ? pausePlaying() : startPlaying()));
  $('btnStepBack').addEventListener('click', () => step(-1));
  $('btnStepFwd').addEventListener('click', () => step(1));
  $('speedSel').addEventListener('change', () => {
    state.speed = $('speedSel').value;
    if (state.playing) startPlaying();
  });
  $('seedInput').addEventListener('change', () => runNewDuel(false));
  $('botASelect').addEventListener('change', () => runNewDuel(false));
  $('botBSelect').addEventListener('change', () => runNewDuel(false));
  $('verASelect').addEventListener('change', () => runNewDuel(false));
  $('verBSelect').addEventListener('change', () => runNewDuel(false));

  $('replayPlay').addEventListener('click', () => (state.playing ? pausePlaying() : startPlaying()));
  $('replayBack').addEventListener('click', () => step(-1));
  $('replayFwd').addEventListener('click', () => step(1));
  $('timeline').addEventListener('input', (ev) => {
    // Capture the value first: pausePlaying re-renders, which resets the
    // slider to the current index — reading it afterwards would lose the scrub.
    const v = Number(ev.target.value);
    pausePlaying();
    state.index = v;
    state.progress = 1;
    renderAll();
  });

  $('boardVersion').addEventListener('change', () => {
    state.board = roundRobin($('boardVersion').value);
    renderAll();
  });
  $('verBotSelect').addEventListener('change', () => {
    state.versions = compareVersions($('verBotSelect').value, 'v1', 'v2');
    renderAll();
  });

  $('btnExport').addEventListener('click', () => {
    if (!state.duel) return;
    downloadText(`botarena-duel-${state.duel.seed}.json`, exportDuelLog(state.duel));
  });
  $('btnCopyLog').addEventListener('click', async () => {
    if (!state.duel) return;
    try {
      await navigator.clipboard.writeText(exportDuelLog(state.duel));
      $('importMsg').textContent = 'Duel log copied to clipboard.';
    } catch {
      $('importMsg').textContent = 'Clipboard blocked — use Download JSON instead.';
    }
  });
  $('btnImport').addEventListener('click', () => {
    const res = importDuelLog($('importText').value);
    if (!res.ok) {
      $('importMsg').textContent = `Import failed: ${res.error}`;
      return;
    }
    state.duel = res.duel;
    $('botASelect').value = res.duel.botA;
    $('botBSelect').value = res.duel.botB;
    $('verASelect').value = res.duel.versionA;
    $('verBSelect').value = res.duel.versionB;
    $('seedInput').value = res.duel.seed;
    state.index = 0;
    state.progress = 1;
    pausePlaying();
    $('importMsg').textContent = `Imported — log #${res.logHash.slice(0, 12)} verified against a fresh run. Open the Replay tab to step through it.`;
    showView('replay');
  });
  $('importFile').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    $('importText').value = await file.text();
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'SELECT')) return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      state.playing ? pausePlaying() : startPlaying();
    } else if (ev.key === 'ArrowRight') step(1);
    else if (ev.key === 'ArrowLeft') step(-1);
    else if (ev.key.toLowerCase() === 'r') runNewDuel(true);
  });

  // Screenshot staging (?shot=1..4): real sim state, no autoplay, no timers.
  const params = new URLSearchParams(location.search);
  const shotN = Number(params.get('shot'));
  if (shotN >= 1 && shotN <= 4) {
    state.shot = true;
    const staged = stageShot(shotN);
    state.duel = staged.duel;
    state.index = staged.index;
    state.progress = staged.progress;
    // The staged duel is a real, fully computed duel log: record it as a
    // finished duel so the Replay tab's history shows it.
    saveHistory();
    if (staged.board) state.board = staged.board;
    if (staged.versions) state.versions = staged.versions;
    $('seedInput').value = state.duel.seed;
    $('botASelect').value = state.duel.botA;
    $('botBSelect').value = state.duel.botB;
    showView(staged.view);
    renderAll();
    return;
  }

  runNewDuel(true);
  requestAnimationFrame(loop);
}

// Playtest hook (read-only): the live duel state for headless verification.
window.__botarena = {
  state,
  logHash: () => (state.duel ? hashDuelLog(state.duel) : null),
  totals: () => (state.duel ? { ...state.duel.totals } : null),
};

init();
