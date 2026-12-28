#!/usr/bin/env node
// Check Peek + Disguise in rules.mjs distributionFor().
// Sources:
//   ~/work/spy-cards-ref/cards.md: Peek "must show human answers only"; Disguise
//     "two identical answers... everyone sees that one of the two is the AI...
//      the disguised player sees the twin pair and knows the other copy is the AI".
//   ~/work/spy-cards-ref/mockup.html:791-793: peeking a disguised player shows
//     "No answer of their own this round (Peek shows people's answers only)",
//     never an answer id or slot.
//   HANDOVER.md traps: card replies must not leak an order or an author, e.g. a
//     Peek reply must not carry an answer id or slot.
//   app/Models/Round.php:84-94 lockAnswers() + overview(): answers are anonymous
//     slots; the voter sees two identical texts, not which slot belongs to whom.
//
// When a non-disguised voter Peeked a disguised player, the two identical
// AI-text copies remain two anonymous slots. Expect P_AI = P_AI(g, 2) = .5+.5g.
// The simulator instead filters the peeked player out of the AI-copy group,
// leaving K = 1 and P_AI = 1 (certainty the rules do not give).

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const simDir = path.resolve(process.argv[2] || path.join(here, '..'));
const { AI, distributionFor, rosterFor, spotProbability } = await import(
  pathToFileURL(path.join(simDir, 'rules.mjs'))
);

let failed = 0;

const n = 4;
const roster = rosterFor(n);
const voter = 0;
const disguised = new Set([2]);
const baseCtx = {
  n,
  roster,
  answerers: [0, 1, 2, 3],
  disguised,
  gagged: new Set(),
  peekByVoter: new Map(),
};

// 1. Baseline without Peek: voter 0 sees two identical copies (AI and player 2).
//    Rules formula: P_AI(g, K=2), the other copy gets 1 - P_AI.
const expectedP = spotProbability(roster[voter].g, 2);
const base = distributionFor(baseCtx, voter);
console.log(
  `baseline (no Peek, player 2 disguised): AI=${base.get(AI).toFixed(6)} player2=${base.get(2).toFixed(6)} ` +
    `(expected P_AI(g,2)=${expectedP.toFixed(6)})`,
);
if (Math.abs(base.get(AI) - expectedP) > 1e-12 || Math.abs(base.get(2) - (1 - expectedP)) > 1e-12) {
  console.log('unexpected baseline');
  failed++;
}

// 2. Peek on the disguised player. Rules: Peek shows no human answer and no
//    slot/author; both identical slots stay possible -> same P_AI(g,2).
const peekCtx = {
  ...baseCtx,
  peekByVoter: new Map([[voter, 2]]),
};
const withPeek = distributionFor(peekCtx, voter);
console.log(
  `Peek on disguised player 2: AI=${withPeek.get(AI).toFixed(6)} player2=${withPeek.has(2) ? withPeek.get(2).toFixed(6) : 'absent'} ` +
    `(expected AI=${expectedP.toFixed(6)}, player2=${(1 - expectedP).toFixed(6)})`,
);
if (Math.abs(withPeek.get(AI) - expectedP) > 1e-12) {
  failed++;
}

// 3. Sanity: Peek on a normal human answer removes that human and reduces M by 1.
//    4 players auto -> M=4; after Peek M=3.
const humanPeek = distributionFor({ ...baseCtx, disguised: new Set(), peekByVoter: new Map([[voter, 2]]) }, voter);
const expHuman = spotProbability(roster[voter].g, 3);
console.log(
  `control (Peek on human, no disguise): AI=${humanPeek.get(AI).toFixed(6)} expected=${expHuman.toFixed(6)} has2=${humanPeek.has(2)}`,
);
if (Math.abs(humanPeek.get(AI) - expHuman) > 1e-12 || humanPeek.has(2)) failed++;

// 4. Sanity: a disguised voter's own copy is excluded (K = C-1 = 1 -> certain AI).
const d2 = distributionFor({ ...baseCtx, peekByVoter: new Map() }, 2);
console.log(`control (disguised voter 2, no Peek): AI=${d2.get(AI)}`);
if (d2.get(AI) !== 1) failed++;

if (failed > 0) {
  console.error(
    '\nFAIL: Peek on a disguised player removes that player from the AI-copy group in distributionFor(), ' +
      `turning P_AI from ${expectedP.toFixed(3)} into ${withPeek.get(AI).toFixed(3)} (certainty). ` +
      'The rules keep the two identical answers anonymous and Peek reveals no slot/author.',
  );
  process.exit(1);
}
console.log('\nPASS');
