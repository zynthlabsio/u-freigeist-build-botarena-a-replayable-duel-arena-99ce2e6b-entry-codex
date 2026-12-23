// replay.js — duel-log export, import and hash. The same seed and the same two
// bots always produce exactly the same duel log, so the log's hash is the proof
// of determinism shown on the replay screen.
import { hash53 } from './rng.js';
import { runDuel } from './duel.js';

export function hashDuelLog(duel) {
  return hash53(JSON.stringify(duel.entries));
}

// Canonical JSON of a full duel log: seed, bots, versions, every order and bid.
export function exportDuelLog(duel) {
  return JSON.stringify(
    {
      app: 'BotArena',
      format: 'duel-log/1',
      seed: duel.seed,
      botA: duel.botA,
      botB: duel.botB,
      versionA: duel.versionA,
      versionB: duel.versionB,
      totals: duel.totals,
      wins: duel.wins,
      winner: duel.winner,
      logHash: hashDuelLog(duel),
      entries: duel.entries,
    },
    null,
    2,
  );
}

// Validate an imported log and rebuild the duel from its seed (the engine is the
// source of truth: the imported entries must match a fresh run exactly).
export function importDuelLog(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Not valid JSON.' };
  }
  if (!data || data.format !== 'duel-log/1' || typeof data.seed !== 'string') {
    return { ok: false, error: 'Not a BotArena duel log (format duel-log/1).' };
  }
  if (!Array.isArray(data.entries) || data.entries.length !== 60) {
    return { ok: false, error: 'A duel log holds exactly 60 entries (2 legs x 30 orders).' };
  }
  const rebuilt = runDuel(data.botA, data.botB, data.seed, data.versionA || 'v1', data.versionB || 'v1');
  const same = JSON.stringify(rebuilt.entries) === JSON.stringify(data.entries);
  if (!same) return { ok: false, error: 'Entries do not match a fresh run of this seed — log rejected.' };
  return { ok: true, duel: rebuilt, logHash: hashDuelLog(rebuilt) };
}

export function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
