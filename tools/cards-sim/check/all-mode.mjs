#!/usr/bin/env node
// Check the real Scoring rulesets ('one', 'all', 'auto') against cards-sim.
// Sources:
//   app/Game/Scoring.php:6-8 and effectiveRuleset() lines 40-48
//   app/Http/Controllers/RoundController.php:58-67, 81-87
//   ~/work/spy-cards-ref/cards.md ("Three rulesets, not two")
//
// Proves that ruleset 'all' is not simulated, and that asking cards-sim for
// --modes=all silently runs the 'auto' model instead (and with cards on, a
// different hybrid because nobody is marked a voter for the strategy).

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { rosterFor, spotProbability } from '../rules.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const simPath = path.resolve(here, '../cards-sim.mjs');
const repoRoot = path.resolve(here, '../../..');
const scoring = readFileSync(path.join(repoRoot, 'app/Game/Scoring.php'), 'utf8');
const controller = readFileSync(path.join(repoRoot, 'app/Http/Controllers/RoundController.php'), 'utf8');
const simSource = readFileSync(simPath, 'utf8');

function run(args) {
  const out = execFileSync(process.execPath, [simPath, ...args], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return JSON.parse(out);
}

function combo(rep, mode, n, cond) {
  return rep.combos.find((c) => c.mode === mode && c.n === n && c.condition === cond);
}

console.log('--- real ruleset definitions in the app ---');
const defLine = scoring.split('\n').find((l) => l.includes("with 'all'"));
console.log(defLine.trim());
console.log("RoundController voters line:", controller.split('\n').find((l) => l.includes("'voters'")).trim());
console.log('cards-sim default modes:', simSource.match(/modes: \[[^\]]+\]/)[0]);

// 1. With cards off, --modes=all produces exactly the auto numbers.
const off = run(['--games=120', '--players=3,4', '--modes=auto,all', '--conditions=none', '--workers=1']);
console.log('\n--- cards off, 120 games: simulator auto vs --modes=all ---');
let identicalOff = true;
for (const n of [3, 4]) {
  const a = combo(off, 'auto', n, 'none');
  const b = combo(off, 'all', n, 'none');
  console.log(
    `N=${n} auto: rounds=${a.roundsMean.toFixed(3)} BG=${a.bestGuesserWinRate.toFixed(3)}`,
    `| all: rounds=${b.roundsMean.toFixed(3)} BG=${b.bestGuesserWinRate.toFixed(3)}`,
  );
  if (a.roundsMean !== b.roundsMean || a.bestGuesserWinRate !== b.bestGuesserWinRate || a.playerWinRates.some((v, i) => v !== b.playerWinRates[i])) {
    identicalOff = false;
  }
}

// 2. What real 'all' should be (from Scoring.php + RoundController.php):
//    N players; asker does not answer; N-1 players answer + AI = N answers;
//    all N players vote. Asker has no own answer -> M = N; each answerer excludes
//    own answer -> M = N - 1. Auto gives every voter M = N.
console.log('\n--- real all vs simulator options (spot chance P_AI(g,M)) ---');
for (const n of [3, 4, 5]) {
  const r = rosterFor(n);
  const askerG = r[0].g;
  const lowG = r[0].g;
  const highG = r[n - 1].g;
  const realAsker = spotProbability(askerG, n);
  const realLow = spotProbability(lowG, n - 1);
  const simLow = spotProbability(lowG, n);
  const realHigh = spotProbability(highG, n - 1);
  const simHigh = spotProbability(highG, n);
  console.log(
    `N=${n}: real all asker(g=${askerG.toFixed(2)}, M=${n}) P_AI=${realAsker.toFixed(3)}; ` +
      `answerer M=${n - 1} vs simulator M=${n}: ` +
      `g=${lowG.toFixed(2)} ${realLow.toFixed(3)} vs ${simLow.toFixed(3)} (diff ${(realLow - simLow).toFixed(3)}), ` +
      `g=${highG.toFixed(2)} ${realHigh.toFixed(3)} vs ${simHigh.toFixed(3)} (diff ${(realHigh - simHigh).toFixed(3)})`,
  );
}

// 3. With cards on sensible, 'all' is a hybrid: no player counts as a voter for
//    the sensible strategy (askerId is null and mode !== 'auto'), so voting cards
//    are valued at zero for everyone.
const on = run(['--games=120', '--players=3,4', '--modes=auto,all', '--conditions=sensible', '--workers=1']);
console.log('\n--- cards on sensible, 120 games: simulator auto vs --modes=all ---');
for (const n of [3, 4]) {
  const a = combo(on, 'auto', n, 'sensible');
  const b = combo(on, 'all', n, 'sensible');
  console.log(
    `N=${n} auto: rounds=${a.roundsMean.toFixed(2)} BG=${a.bestGuesserWinRate.toFixed(3)}`,
    `| all: rounds=${b.roundsMean.toFixed(2)} BG=${b.bestGuesserWinRate.toFixed(3)}`,
  );
}
const allSensiblePeek = on.cards['all|sensible'].cards.find((c) => c.card === 'peek');
const allSensibleSecond = on.cards['all|sensible'].cards.find((c) => c.card === 'second');
const allSensibleDouble = on.cards['all|sensible'].cards.find((c) => c.card === 'double');
console.log(
  `--modes=all sensible plays/game: peek=${allSensiblePeek.playsPerGame.toFixed(2)} second=${allSensibleSecond.playsPerGame.toFixed(2)} double=${allSensibleDouble.playsPerGame.toFixed(2)}`,
);

if (identicalOff) {
  console.error(
    '\nFAIL: real ruleset all is not simulated: cards-off --modes=all is byte-for-byte the auto model ' +
      '(N+1 answers, every voter picks among N), while real all has the asker not answering and N-1 answerers ' +
      'voting among N-1 options. Results.md has no all-mode balance numbers at all.',
  );
  process.exit(1);
}
console.log('\nPASS: all mode differs from auto');
