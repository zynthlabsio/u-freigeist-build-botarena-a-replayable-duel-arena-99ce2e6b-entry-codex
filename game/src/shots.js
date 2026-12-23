// shots.js — deterministic screenshot staging (?shot=N). Every staged state is a
// real sim result computed at load from the seed; nothing is hard-coded. Staging
// is disclosed here and in README.md.
import { runDuel } from './duel.js';
import { compareVersions } from './versions.js';
import { roundRobin } from './leaderboard.js';

export const SHOT_SEED = 'BOTARENA-7';
export const SHOT_BOT_A = 'sprint';
export const SHOT_BOT_B = 'zufall';

// Returns the staged state for shot N, or null when N is not 1-4.
export function stageShot(n) {
  const duel = runDuel(SHOT_BOT_A, SHOT_BOT_B, SHOT_SEED, 'v1', 'v1');
  if (n === 1) {
    // Live duel in progress: arena view, mid-duel, courier mid-route.
    return { view: 'arena', duel, index: 14, progress: 0.6, playing: false };
  }
  if (n === 2) {
    // Replay stepped to a specific order, with the seed and log hash on screen.
    return { view: 'replay', duel, index: 23, progress: 1, playing: false };
  }
  if (n === 3) {
    // Leaderboard after the round-robin.
    return { view: 'board', duel, index: 60, progress: 1, playing: false, board: roundRobin('v1') };
  }
  if (n === 4) {
    // Version comparison: Sprint v1 vs v2 against the same opponents and seeds.
    return { view: 'versions', duel, index: 60, progress: 1, playing: false, versions: compareVersions('sprint', 'v1', 'v2') };
  }
  return null;
}
