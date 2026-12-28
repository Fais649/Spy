#!/usr/bin/env node
// Independent check of tools/cards-sim/rules.mjs scoring against:
//   1. app/Game/Scoring.php  (score(), winners())   — the real scoring
//   2. ~/work/spy-cards-ref/mockup.html score()     — the card layer (Double/Swap/Frame)
//
// Written from the source files, not copied from rules.test.mjs.
// Exits 0 when every check agrees, 1 on the first disagreement.

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const simDir = path.resolve(process.argv[2] || path.join(here, '..'));
const {
  AI,
  NUMBERS,
  emptyEffects,
  scoreRound,
  winnersOf,
  makeRng,
} = await import(pathToFileURL(path.join(simDir, 'rules.mjs')));

// ---- reference: PHP Scoring::score ----
// foreach guesses: author = authors[answer_id]; skip null/own; AI -> voter +1 & found++; else author +1.
function realScore(guesses, authors) {
  const points = new Map();
  let found = 0;
  for (const g of guesses) {
    const author = Object.hasOwn(authors, g.answer_id) ? authors[g.answer_id] : null;
    if (author === null || author === g.voter_id) continue;
    if (author === 'AI') {
      points.set(g.voter_id, (points.get(g.voter_id) || 0) + 1);
      found++;
    } else {
      points.set(author, (points.get(author) || 0) + 1);
    }
  }
  return { points, found };
}

// ---- reference: mockup.html score() for the card layer ----
// Same scoring rule, then Double (hit +2, miss -1), Swap names, Frame after names,
// skip when the final scorer is the voter (mockup line 566 / HANDOVER traps).
function mockupScore({ n, votes, effects }) {
  const pts = new Array(n).fill(0);
  let found = 0;
  for (let v = 0; v < n; v++) {
    const ans = votes[v];
    if (ans === -2 || ans === undefined) continue;
    const dbl = effects.doubles.has(v);
    if (ans === AI) {
      pts[v] += dbl ? 2 : 1;
      found++;
      continue;
    }
    if (dbl) pts[v] -= 1;
    const named = effects.names[ans];
    const scorer = effects.framedBy[named] !== AI ? effects.framedBy[named] : named;
    if (scorer === v) continue;
    pts[scorer] += 1;
  }
  return { points: pts, found };
}

// ---- reference: PHP Scoring::winners ----
function realWinners(totals, target) {
  const best = totals.length === 0 ? 0 : Math.max(...totals);
  if (best < target) return [];
  const out = [];
  totals.forEach((t, i) => {
    if (t === best) out.push(i);
  });
  out.sort((a, b) => a - b);
  return out;
}

let checks = 0;
function check(label, fn) {
  checks++;
  try {
    fn();
  } catch (err) {
    console.error(`FAIL: ${label}`);
    console.error(err.message);
    process.exit(1);
  }
}

// Fixed cases taken directly from Scoring.php and mockup.html.
check('real base: AI pick -> voter +1; human pick -> writer +1; own pick skipped; no guess no point', () => {
  const n = 4;
  const effects = emptyEffects(n);
  const votes = [AI, 2, 0, -2]; // voter 0,1,2 vote; 3 does not vote
  const authors = { [AI]: 'AI', 0: 0, 1: 1, 2: 2, 3: 3 }; // answer id = player index here
  const guesses = votes
    .map((a, v) => ({ voter_id: v, answer_id: a }))
    .filter((g) => g.answer_id !== -2);
  const real = realScore(guesses, authors);
  const sim = scoreRound({ n, players: [0, 1, 2, 3], votes, effects });
  // 0 found AI (+1); 1 picked 2's answer (+1 to 2); 2 picked 0's answer (+1 to 0)
  assert.deepEqual(sim.points, [2, 0, 1, 0]);
  assert.deepEqual(
    sim.points,
    [0, 1, 2, 3].map((p) => real.points.get(p) || 0),
  );
  assert.equal(sim.found, real.found);

  // own answer refused: voter 1 cannot pick answer 1; real scoring also skips it.
  const own = realScore([{ voter_id: 1, answer_id: 1 }], authors);
  assert.equal(own.points.get(1) || 0, 0);
  const simOwn = scoreRound({ n, players: [0, 1, 2, 3], votes: [-2, 1, -2, -2], effects });
  assert.deepEqual(simOwn.points, [0, 0, 0, 0]);
});

check('mockup cards: Double hit +2, miss -1 and writer +1; author still gets 1', () => {
  const n = 3;
  const effects = emptyEffects(n);
  effects.doubles.add(0);
  effects.doubles.add(1);
  const votes = [AI, 2, -2];
  const sim = scoreRound({ n, players: [0, 1, 2], votes, effects });
  const ref = mockupScore({ n, votes, effects });
  assert.deepEqual(sim.points, [2, -1, 1]);
  assert.deepEqual(sim.points, ref.points);
  assert.equal(sim.found, ref.found);
  assert.equal(sim.points[0], 2); // +2 total, not +1 + 2
  assert.equal(sim.points[1], -1); // wrong voter loses 1
  assert.equal(sim.points[2], 1); // writer still gets the normal 1
});

check('mockup cards: Swap changes the writer name; Frame redirects after Swap; own vote gives nothing', () => {
  const n = 4;
  const effects = emptyEffects(n);
  effects.names[1] = 2;
  effects.names[2] = 1;
  effects.framedBy[1] = 3;
  const votes = [-2, 1, -2, -2]; // voter 1 picks answer 1 -> named 2 -> 2 scores
  const sim1 = scoreRound({ n, players: [0, 1, 2, 3], votes, effects });
  const ref1 = mockupScore({ n, votes, effects });
  assert.deepEqual(sim1.points, [0, 0, 1, 0]);
  assert.deepEqual(sim1.points, ref1.points);

  const votes2 = [2, -2, -2, -2]; // answer 2 -> named 1 -> framed by 3
  const sim2 = scoreRound({ n, players: [0, 1, 2, 3], votes: votes2, effects });
  const ref2 = mockupScore({ n, votes: votes2, effects });
  assert.deepEqual(sim2.points, [0, 0, 0, 1]);
  assert.deepEqual(sim2.points, ref2.points);

  // voter 0 picks the answer whose name is now 0 (after Swap 0<->1): own vote, no point
  const effects3 = emptyEffects(n);
  effects3.names[0] = 1;
  effects3.names[1] = 0; // answer 1 carries name 0
  const votes3 = [1, -2, -2, -2];
  const sim3 = scoreRound({ n, players: [0, 1, 2, 3], votes: votes3, effects: effects3 });
  const ref3 = mockupScore({ n, votes: votes3, effects: effects3 });
  assert.deepEqual(sim3.points, [0, 0, 0, 0]);
  assert.deepEqual(sim3.points, ref3.points);
});

check('winners: Scoring::winners (target gate, highest total only, shared wins)', () => {
  const cases = [
    [[4, 3, 1], 5],
    [[5, 3, 1], 5],
    [[5, 5, 1], 5],
    [[6, 5, 6, 1], 5],
    [[3, 3], 3],
    [[], 5],
  ];
  for (const [totals, target] of cases) {
    assert.deepEqual(winnersOf(totals, target), realWinners(totals, target));
  }
  assert.equal(NUMBERS.TARGET, 5); // Scoring::DEFAULT_TARGET
});

check('randomised comparison: scoreRound vs independent real+mockup reference', () => {
  const rng = makeRng(424242);
  const ri = (m) => Math.floor(rng() * m);
  for (let t = 0; t < 3000; t++) {
    const n = 3 + ri(5);
    const effects = emptyEffects(n);
    for (let i = 0; i < n; i++) {
      if (rng() < 0.25) effects.doubles.add(i);
      if (rng() < 0.2) effects.framedBy[i] = ri(n);
    }
    // random swaps (not necessarily a valid set, just names)
    for (let i = 0; i < ri(3); i++) {
      const a = ri(n);
      const b = ri(n);
      [effects.names[a], effects.names[b]] = [effects.names[b], effects.names[a]];
    }
    const votes = new Array(n).fill(-2);
    for (let v = 0; v < n; v++) {
      if (rng() < 0.85) {
        const opts = [AI];
        for (let p = 0; p < n; p++) if (p !== v) opts.push(p);
        votes[v] = opts[ri(opts.length)];
      }
    }
    const sim = scoreRound({ n, players: [...Array(n).keys()], votes, effects });
    const ref = mockupScore({ n, votes, effects });
    assert.deepEqual(sim.points, ref.points);
    assert.equal(sim.found, ref.found);
  }
});

console.log(`PASS scoring: ${checks} checks agree with Scoring.php and mockup.html score()`);
