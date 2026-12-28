#!/usr/bin/env node
// Recompute the claim in RESULTS.md §4 "What was achieved":
//   "One-mode win-rate deltas are nearly flat and non-negative: 0.001–0.043"
// using the simulator's own default configuration for mode one / sensible vs none
// (all N=3..8, 2000 games, seed 12345). The Gag delta is negative (-0.000331).
// Also checks the RESULTS.md statement that the real spec selects the lowest score
// as asker against the app's GameStore.pickAsker(), which rotates round-robin in
// id order.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const simPath = path.resolve(here, '../cards-sim.mjs');
const repoRoot = path.resolve(here, '../../..');
const results = readFileSync(path.resolve(here, '../RESULTS.md'), 'utf8');
const gameStore = readFileSync(
  path.join(repoRoot, 'resources/js/stores/GameStore.svelte.ts'),
  'utf8',
);

let failed = 0;

// 1. Gag delta in one-mode sensible play.
const out = execFileSync(
  process.execPath,
  [
    simPath,
    '--modes=one',
    '--players=3,4,5,6,7,8',
    '--conditions=none,sensible',
    '--workers=2',
  ],
  { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
);
const report = JSON.parse(out);
const cards = report.cards['one|sensible'].cards;
const gag = cards.find((c) => c.card === 'gag');
console.log('one-mode sensible win deltas recomputed at default seed 12345:');
for (const c of cards) {
  console.log(
    `  ${c.card.padEnd(10)} delta ${c.winDelta === null ? '—' : c.winDelta.toFixed(6)}`,
  );
}
const claimLine = results.split('\n').find((l) => l.includes('non-negative'));
console.log('\nRESULTS.md claim:', claimLine?.trim());
console.log('gag one delta =', gag.winDelta);
if (gag.winDelta >= 0) {
  console.log('unexpected: gag delta not negative');
} else {
  console.log(
    'FAIL: Gag is negative, contradicting RESULTS.md "non-negative: 0.001–0.043" ' +
      '(the table itself shows -0.000).',
  );
  failed++;
}

// 2. Asker selection in apps: GameStore.pickAsker rotates in id order, not lowest score.
const askerStart = gameStore.indexOf('private pickAsker');
const pickAsker = gameStore.slice(askerStart, gameStore.indexOf('/**', askerStart));
const hasRotate = pickAsker.includes('next one after the last asker in id order');
const hasLowest = /lowest|min.*score|score.*lowest/i.test(pickAsker);
console.log('\nGameStore.pickAsker comment:', pickAsker.split('\n').find((l) => l.includes('next one after')));
console.log('pickAsker mentions lowest score:', hasLowest);
const askerClaim = results.split('\n').find((l) => l.includes('selects lowest score'));
console.log('RESULTS.md asker claim:', askerClaim?.trim());
if (hasRotate && !hasLowest) {
  console.log(
    'FAIL: RESULTS.md says the real spec selects lowest score, but pickAsker() rotates round-robin by id ' +
      '(the simulator\'s round-robin matches the app, not the stated reason; balance numbers unaffected).',
  );
  failed++;
}

if (failed > 0) process.exit(1);
console.log('\nPASS');
