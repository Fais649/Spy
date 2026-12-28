#!/usr/bin/env node
// Independent checks of energy, draw weights, card legality/limits, player
// roster/skill formulas, voting distribution and Second guess, written from
// HANDOVER.md, cards.md and mockup.html (not copied from rules.test.mjs).
// Exits 0 when all agree.

import assert from 'node:assert/strict';
import {
  AI,
  ALL_CARDS,
  DEFAULT_CARDS,
  NUMBERS,
  answerWeight,
  applySecondGuesses,
  bestGuesserOf,
  distributionFor,
  energyOf,
  legalPlays,
  makeDrawPool,
  rosterFor,
  spotProbability,
} from '../rules.mjs';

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

check('energy: round 1.. is 1,2,3,4,5,5 (HANDOVER: +1 per round, at most 5)', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map(energyOf), [1, 2, 3, 4, 5, 5, 5]);
});

check('draw pool: common weight 3, rare weight 1 (mockup drawRandom)', () => {
  const pool = makeDrawPool(DEFAULT_CARDS);
  const counts = {};
  for (const c of pool) counts[c] = (counts[c] || 0) + 1;
  for (const c of ALL_CARDS) {
    assert.equal(counts[c], DEFAULT_CARDS[c].rare ? 1 : 3, c);
  }
  assert.equal(counts.peek, 3);
  assert.equal(counts.gag, 1);
  assert.equal(counts.disguise, 1);
});

const state = (over = {}) => ({
  n: 4,
  mode: 'one',
  askerId: 0,
  answerers: [1, 2, 3],
  energyLeft: 5,
  playedTargets: new Set(),
  playedSelf: new Set(),
  lastHit: new Set(),
  cards: DEFAULT_CARDS,
  ...over,
});

check('card limits: asker restrictions, one card on a player per round, not same player next round', () => {
  const s = state();
  // asker can't disguise / peek / swap
  for (const c of ['disguise', 'peek', 'swap']) assert.equal(legalPlays(c, 0, s).ok, false, c);
  // target lists: gag/swap/frame can't target asker, pickpocket can
  assert.deepEqual(legalPlays('gag', 1, s).targets, [2, 3]);
  assert.deepEqual(legalPlays('swap', 1, s).targets, [2, 3]);
  assert.deepEqual(legalPlays('frame', 1, s).targets, [2, 3]);
  assert.deepEqual(legalPlays('pickpocket', 1, s).targets, [0, 2, 3]);
  // asker can attack answerers
  assert.deepEqual(legalPlays('gag', 0, s).targets, [1, 2, 3]);
  // lastHit blocks next round; playedTargets blocks a second card on them this round
  const s2 = state({ lastHit: new Set([2]), playedTargets: new Set([3]) });
  assert.deepEqual(legalPlays('gag', 1, s2).targets, []);
  assert.deepEqual(legalPlays('pickpocket', 1, s2).targets, [0]);
  // pickpocket can target asker even though attacked asker restriction
  assert.deepEqual(legalPlays('pickpocket', 0, s).targets, [1, 2, 3]);
  // Peek targets other answerers (not self, not asker in one)
  assert.deepEqual(legalPlays('peek', 1, s).targets, [2, 3]);
  // duplicate Disguise/Peek blocked via playedSelf
  const s3 = state({ playedSelf: new Set(['disguise', 'peek']) });
  assert.equal(legalPlays('disguise', 1, s3).ok, false);
  assert.equal(legalPlays('peek', 1, s3).ok, false);
  // cost > energyLeft
  const s4 = state({ energyLeft: DEFAULT_CARDS.mirror.cost - 1 });
  assert.equal(legalPlays('mirror', 1, s4).ok, false);
  // auto: no asker, everyone can answer/play
  const auto = state({ mode: 'auto', askerId: null, answerers: [0, 1, 2, 3] });
  assert.equal(legalPlays('disguise', 0, auto).ok, true);
  assert.deepEqual(legalPlays('gag', 0, auto).targets, [1, 2, 3]);
});

check('roster: fixed g spacing 0.1..0.9, w a permutation of the same grid, independent of run seed', () => {
  for (const n of [3, 4, 5, 6, 7, 8]) {
    const a = rosterFor(n);
    const b = rosterFor(n);
    assert.deepEqual(a, b);
    assert.equal(a.length, n);
    for (let i = 0; i < n; i++) {
      assert.ok(Math.abs(a[i].g - (0.1 + 0.8 * i / (n - 1))) < 1e-12);
    }
    const gs = a.map((x) => x.g.toFixed(6)).sort();
    const ws = a.map((x) => x.w.toFixed(6)).sort();
    assert.deepEqual(ws, gs);
    assert.equal(bestGuesserOf(a), n - 1);
  }
});

check('voting: base chance P_AI(g,M)=1/M+g(1-1/M); human weights 1+2w; sum to 1; no own answer', () => {
  assert.equal(spotProbability(0, 4), 0.25);
  assert.equal(spotProbability(1, 4), 1);
  assert.ok(Math.abs(spotProbability(0.5, 4) - 0.625) < 1e-12);
  assert.equal(spotProbability(0.2, 1), 1);

  const n = 4;
  const roster = rosterFor(n);
  for (const mode of ['one', 'auto']) {
    const answerers = mode === 'one' ? [1, 2, 3] : [0, 1, 2, 3];
    const voters = mode === 'one' ? [0] : [0, 1, 2, 3];
    for (const v of voters) {
      const ctx = {
        n,
        roster,
        answerers,
        disguised: new Set(),
        gagged: new Set(),
        peekByVoter: new Map(),
      };
      const d = distributionFor(ctx, v);
      assert.equal(d.has(v), false);
      let sum = 0;
      for (const p of d.values()) sum += p;
      assert.ok(Math.abs(sum - 1) < 1e-12);
      const M = n; // one: N answers; auto: N+1 minus own = N
      assert.ok(Math.abs(d.get(AI) - spotProbability(roster[v].g, M)) < 1e-12);
      // human shares proportional to 1 + 2*w among pickable humans
      const humans = [AI, ...answerers].filter((a) => a !== AI && a !== v);
      const weights = humans.map((a) => 1 + NUMBERS.WRITE_WEIGHT_K * roster[a].w);
      const totalW = weights.reduce((a, b) => a + b, 0);
      humans.forEach((a, i) => {
        assert.ok(
          Math.abs(d.get(a) - (1 - d.get(AI)) * (weights[i] / totalW)) < 1e-12,
        );
      });
    }
  }
});

check('voting: Disguise group K=C-1 for the disguised voter; K=C for others (C=1+disguised)', () => {
  const n = 5;
  const roster = rosterFor(n);
  // two disguises (1 and 3): C=3
  const mk = (disguised, voter) => ({
    n,
    roster,
    answerers: [0, 1, 2, 3, 4],
    disguised,
    gagged: new Set(),
    peekByVoter: new Map(),
  });
  const d0 = distributionFor(mk(new Set([1, 3]), 0), 0);
  const p3 = spotProbability(roster[0].g, 3);
  assert.ok(Math.abs(d0.get(AI) - p3) < 1e-12);
  assert.ok(Math.abs(d0.get(1) - (1 - p3) / 2) < 1e-12);
  assert.ok(Math.abs(d0.get(3) - (1 - p3) / 2) < 1e-12);
  assert.equal(d0.has(2), false);
  // disguised voter 1: own excluded -> K=2 (AI + other disguise 3)
  const d1 = distributionFor(mk(new Set([1, 3]), 1), 1);
  const p2 = spotProbability(roster[1].g, 2);
  assert.ok(Math.abs(d1.get(AI) - p2) < 1e-12);
  assert.ok(Math.abs(d1.get(3) - (1 - p2)) < 1e-12);
  assert.equal(d1.has(1), false);
});

check('voting: Gag multiplies gagged human weight by 0.2 and renormalises AI/human', () => {
  const n = 4;
  const roster = rosterFor(n);
  const baseCtx = { n, roster, answerers: [0, 1, 2, 3], disguised: new Set(), gagged: new Set(), peekByVoter: new Map() };
  const gagged = new Set([2]);
  const ctx = { ...baseCtx, gagged };
  const base = distributionFor(baseCtx, 0);
  const g = distributionFor(ctx, 0);
  // reconstruct the pseudo-weights from the documented formula
  const pAI = spotProbability(roster[0].g, 4);
  const humans = [1, 2, 3];
  const raw = humans.map((a) => answerWeight(roster[a].w));
  const sumRaw = raw.reduce((a, b) => a + b, 0);
  const perceived = humans.map((a, i) => (raw[i] / sumRaw) * (gagged.has(a) ? 0.2 : 1));
  const sumPerceived = perceived.reduce((a, b) => a + b, 0);
  const total = pAI + (1 - pAI) * sumPerceived;
  assert.ok(Math.abs(g.get(AI) - pAI / total) < 1e-12);
  humans.forEach((a, i) => {
    assert.ok(Math.abs(g.get(a) - ((1 - pAI) * perceived[i]) / total) < 1e-12);
  });
  assert.ok(g.get(2) < base.get(2));
  assert.ok(g.get(AI) > base.get(AI));
  assert.ok(g.get(1) > base.get(1));
  // ratio to the un-gagged base is 0.2/total (renormalised), not just 0.2
  assert.ok(Math.abs(g.get(2) / base.get(2) - 0.2 / total) < 1e-12);
  // sum still 1
  assert.ok(Math.abs([...g.values()].reduce((a, b) => a + b, 0) - 1) < 1e-12);
});

check('Second guess: most-voted among others, excludes own answer, ties by slot order, switches only count>0', () => {
  const slots = [AI, 0, 1, 2];
  // voters 1,2 both pick 2; voter 0 second-guesses -> 2 is majority
  let out = applySecondGuesses([-2, 2, 2], new Set([0]), [0, 1, 2], slots, 3);
  assert.equal(out[0], 2);
  // tie between 2 and AI: slot order [AI,0,1,2] -> AI first
  out = applySecondGuesses([-2, AI, 2], new Set([0]), [0, 1, 2], slots, 3);
  assert.equal(out[0], AI);
  // other voters only voted second-guesser's own answer -> count 0 -> keep first vote
  out = applySecondGuesses([2, 0, 0], new Set([0]), [0, 1, 2], slots, 3);
  assert.equal(out[0], 2);
  // own answer never chosen
  out = applySecondGuesses([0, 0, 0], new Set([0]), [0, 1, 2], slots, 3);
  assert.equal(out[0], 0);
});

console.log(`PASS basics: ${checks} checks agree with HANDOVER.md/cards.md/mockup.html formulas`);
