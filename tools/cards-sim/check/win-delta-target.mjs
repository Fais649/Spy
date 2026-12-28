#!/usr/bin/env node
// Check the per-card win-rate delta under DECIDED rules.
// With cards on the target is 10; with cards off it is 5 (DECIDED #1).
// cards-sim compares each card's cards-on win rate (target 10) to the same
// player's cards-off win rate (target 5) in aggregate() (cards-sim.mjs:1075-1086).
// That delta mixes the card effect with the target change. Recomputing the same
// cards-on runs against targetNoCards=10 shows large shifts and sign flips.
//
// Usage: node tools/cards-sim/check/win-delta-target.mjs [path-to-tools/cards-sim]
// Exits 1 when the baseline target changes the deltas noticeably (as it does).

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const simDir = path.resolve(process.argv[2] || path.join(here, '..'));
const simPath = path.join(simDir, 'cards-sim.mjs');
const source = readFileSync(simPath, 'utf8');
const modeIdxLine = source.split('\n').find((l) => l.includes('modeIdx =')) || '';
if (!source.includes('targetNoCards')) {
  console.error('This simulator has no targetNoCards option (pre-DECIDED?); run against the decided-rules version.');
  process.exit(2);
}

function run(extra) {
  const out = execFileSync(
    process.execPath,
    [
      simPath,
      '--games=600',
      '--players=3,4,5,6,7,8',
      '--modes=auto,all',
      '--conditions=none,sensible',
      '--workers=2',
      ...extra,
    ],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  return JSON.parse(out);
}

const base = run([]); // targetNoCards=5 (default)
const sameTarget = run(['--target-no-cards=10']);

const avgBG = (r, mode) => {
  const cs = r.combos.filter((c) => c.mode === mode && c.condition === 'none');
  return cs.reduce((s, c) => s + c.bestGuesserWinRate, 0) / cs.length;
};

console.log('cards-off best-guesser win rate, target 5 vs target 10 (600 games/N/mode):');
let maxDiff = 0;
const diffs = [];
for (const mode of ['auto', 'all']) {
  const b5 = avgBG(base, mode);
  const b10 = avgBG(sameTarget, mode);
  console.log(`  ${mode}: target5=${b5.toFixed(3)} target10=${b10.toFixed(3)} (shift ${(b10 - b5).toFixed(3)})`);
  const c5 = base.cards[`${mode}|sensible`].cards;
  const c10 = sameTarget.cards[`${mode}|sensible`].cards;
  for (const card of c5) {
    const other = c10.find((x) => x.card === card.card);
    const d = other.winDelta - card.winDelta;
    maxDiff = Math.max(maxDiff, Math.abs(d));
    diffs.push({ mode, card: card.card, before: card.winDelta, sameTarget: other.winDelta, shift: d });
    if (Math.abs(d) >= 0.015) {
      console.log(
        `  ${mode} ${card.card.padEnd(10)} delta vs cards-off target5 ${card.winDelta.toFixed(3)} -> vs target10 ${other.winDelta.toFixed(3)} (shift ${d >= 0 ? '+' : ''}${d.toFixed(3)})`,
      );
    }
  }
}
console.log('largest per-card delta shift:', maxDiff.toFixed(3));
console.log('modeIdx source line:', modeIdxLine.trim());

if (maxDiff > 0.01) {
  console.error(
    '\nFAIL: per-card winDelta compares cards-on (target 10) with cards-off target 5; ' +
      'using a same-target cards-off baseline changes deltas by up to ' +
      maxDiff.toFixed(3) +
      ' and flips signs (e.g. Second/Frame/Swap/Peek). The RESULTS.md threshold/delta conclusions inherit this.',
  );
  process.exit(1);
}
console.log('\nPASS');
