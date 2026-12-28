#!/usr/bin/env node
// Check the game target against the real scoring.
// Sources:
//   app/Game/Scoring.php: TARGETS = [3, 5, 7, 10, 15], DEFAULT_TARGET = 5,
//     winners($totals, $target) takes the room's target.
//   app/Models/Round.php:169-184: result() reads room->target and calls winners().
//
// cards-sim has NUMBERS.TARGET = 5 and no CLI/config target option; --target=...
// is silently ignored. (DECIDED cards-on target 10 is a known pre-DECIDED gap;
// this also shows cards-off target choices from Scoring::TARGETS are not modelled.)

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const simPath = path.resolve(here, '../cards-sim.mjs');
const repoRoot = path.resolve(here, '../../..');
const scoring = readFileSync(path.join(repoRoot, 'app/Game/Scoring.php'), 'utf8');
const simSource = readFileSync(simPath, 'utf8');

const targetsLine = scoring.split('\n').find((l) => l.includes('const TARGETS'));
console.log('Scoring.php:', targetsLine.trim());
console.log('Scoring.php:', scoring.split('\n').find((l) => l.includes('DEFAULT_TARGET')).trim());

const baseArgs = ['--games=80', '--players=3', '--modes=auto', '--conditions=none', '--workers=1'];
const out5 = execFileSync(process.execPath, [simPath, ...baseArgs], { encoding: 'utf8' });
const out10 = execFileSync(process.execPath, [simPath, ...baseArgs, '--target=10'], { encoding: 'utf8' });
const out3 = execFileSync(process.execPath, [simPath, ...baseArgs, '--target=3'], { encoding: 'utf8' });

const rep5 = JSON.parse(out5);
const rep10 = JSON.parse(out10);
console.log('\nmeta.numbers.TARGET =', rep5.meta.numbers.TARGET);
console.log('roundsMean (default):', rep5.combos[0].roundsMean.toFixed(3));
console.log('roundsMean (--target=10 requested, ignored):', rep10.combos[0].roundsMean.toFixed(3));
console.log('--target=10 output identical to default:', out5 === out10);
console.log('--target=3 output identical to default:', out5 === out3);
console.log(
  'winner loop in cards-sim:',
  simSource.split('\n').find((l) => l.includes('winnersOf(totals, NUMBERS.TARGET)')).trim(),
);

if (out5 === out10 || out5 === out3 || rep10.meta.numbers.TARGET !== 10) {
  console.error(
    '\nFAIL: the real game lets the host pick target 3/5/7/10/15 (Scoring::TARGETS, room->target in Round::result), ' +
      'but cards-sim hard-codes target 5 and silently ignores --target. All RESULTS.md numbers are target 5 only.',
  );
  process.exit(1);
}
console.log('\nPASS');
