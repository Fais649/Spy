import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  AI,
  ALL_CARDS,
  DEFAULT_CARDS,
  DEFAULT_RULE_OPTIONS,
  GIVEN_CARDS,
  NUMBERS,
  applySecondGuesses,
  cardsOnFor,
  distributionFor,
  drawFirstVotes,
  effectiveRuleset,
  emptyEffects,
  energyOf,
  gameSeedFor,
  legalPlays,
  makeDrawPool,
  makeRng,
  resolveRound,
  rosterFor,
  scoreRound,
  spotProbability,
  winnersOf,
} from './rules.mjs';

test('energy follows decided default 2,3,4,5,5 and caps at 5', () => {
  assert.equal(energyOf(1), 2);
  assert.equal(energyOf(3), 4);
  assert.equal(energyOf(4), 5);
  assert.equal(energyOf(5), 5);
  assert.equal(energyOf(9), 5);
});

test('energy switch: starts at 2 gives 2,3,4,5,5', () => {
  const rules = { energyStart: 2, energyStep: 1, energyMax: 5 };
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((r) => energyOf(r, rules)),
    [2, 3, 4, 5, 5, 5],
  );
});

test('all ruleset: asker and answerers have different pickable counts', () => {
  const n = 4;
  const roster = rosterFor(n);
  const ctx = {
    n,
    roster,
    answerers: [1, 2, 3], // player 0 is the asker
    disguised: new Set(),
    gagged: new Set(),
    peekByVoter: new Map(),
  };
  const askerDist = distributionFor(ctx, 0); // M = 4 (AI + 3 humans)
  const answererDist = distributionFor(ctx, 1); // M = 3 (AI + 2 other humans)
  assert.ok(Math.abs(askerDist.get(AI) - spotProbability(roster[0].g, 4)) < 1e-12);
  assert.ok(
    Math.abs(answererDist.get(AI) - spotProbability(roster[1].g, 3)) < 1e-12,
  );
  assert.equal(answererDist.has(1), false); // own answer excluded
});

test('last-third right guess adds an extra point', () => {
  const n = 3;
  const effects = emptyEffects(n);
  const votes = [AI, 2, -2];
  const res = scoreRound({
    n,
    players: [0, 1, 2],
    votes,
    effects,
    lastThirdVoters: new Set([0]),
  });
  assert.deepEqual(res.points, [2, 0, 1]);
  const res2 = scoreRound({
    n,
    players: [0, 1, 2],
    votes,
    effects,
    lastThirdVoters: new Set([0]),
    lastThirdBonusExtra: 2,
  });
  assert.deepEqual(res2.points, [3, 0, 1]);
});

test('skill ranges: narrow 0.3-0.7 and equal players', () => {
  const narrow = rosterFor(5, { skillMin: 0.3, skillMax: 0.7 });
  for (const p of narrow) {
    assert.ok(p.g >= 0.3 - 1e-12 && p.g <= 0.7 + 1e-12);
    assert.ok(p.w >= 0.3 - 1e-12 && p.w <= 0.7 + 1e-12);
  }
  const equal = rosterFor(5, { equalSkills: true, skillMin: 0.1, skillMax: 0.9 });
  for (const p of equal) {
    assert.equal(p.g, 0.5);
    assert.equal(p.w, 0.5);
  }
});

test('rule switches: passive Shield/Mirror cannot be played; Disguise min players', () => {
  const cards = GIVEN_CARDS;
  const base = {
    n: 3,
    mode: 'auto',
    askerId: null,
    answerers: [0, 1, 2],
    energyLeft: 5,
    playedTargets: new Set(),
    playedSelf: new Set(),
    lastHit: new Set(),
    cards,
    rules: {
      ...DEFAULT_RULE_OPTIONS,
      passiveDefense: true,
      disguiseMinPlayers: 4,
    },
  };
  assert.equal(legalPlays('shield', 1, base).ok, false);
  assert.equal(legalPlays('mirror', 1, base).ok, false);
  assert.equal(legalPlays('disguise', 1, base).ok, false);
  assert.equal(
    legalPlays('disguise', 1, {
      ...base,
      rules: { ...base.rules, disguiseMinPlayers: 3 },
    }).ok,
    true,
  );
  assert.equal(
    legalPlays('shield', 1, {
      ...base,
      rules: { ...base.rules, passiveDefense: false },
    }).ok,
    true,
  );
});

test('passive defense: Mirror before Shield, energy paid then, used up', () => {
  const cards = GIVEN_CARDS; // mirror 3, shield 1
  const hands = [[], ['mirror', 'shield'], []];
  const energy = [2, 3, 2];
  // Target 1 can pay Mirror (3), so it bounces; Shield stays in hand.
  let eff = resolveRound(
    [{ by: 0, card: 'gag', target: 1 }],
    3,
    [0, 1, 2],
    { passiveDefense: true, hands, energyRemaining: energy, cards },
  );
  let gag = eff.plays.find((p) => p.card === 'gag');
  assert.equal(gag.status, 'bounced');
  assert.deepEqual(hands[1], ['shield']);
  assert.equal(energy[1], 0);
  assert.equal(eff.passiveTriggers.length, 1);
  assert.equal(eff.passiveTriggers[0].card, 'mirror');

  // Target has mirror but only 2 energy: Mirror cannot fire, Shield (1) does.
  const hands2 = [[], ['mirror', 'shield'], []];
  const energy2 = [2, 2, 2];
  eff = resolveRound(
    [{ by: 0, card: 'gag', target: 1 }],
    3,
    [0, 1, 2],
    { passiveDefense: true, hands: hands2, energyRemaining: energy2, cards },
  );
  gag = eff.plays.find((p) => p.card === 'gag');
  assert.equal(gag.status, 'stopped');
  assert.deepEqual(hands2[1], ['mirror']);
  assert.equal(energy2[1], 1);

  // Bounced attack can be stopped by attacker's Shield, never bounces again.
  const hands3 = [['shield'], ['mirror'], []];
  const energy3 = [1, 3, 0];
  eff = resolveRound(
    [{ by: 0, card: 'gag', target: 1 }],
    3,
    [0, 1, 2],
    { passiveDefense: true, hands: hands3, energyRemaining: energy3, cards },
  );
  gag = eff.plays.find((p) => p.card === 'gag');
  assert.equal(gag.status, 'bounced-stopped');
  assert.deepEqual(hands3[0], []);
  assert.deepEqual(hands3[1], []);
  assert.equal(energy3[0], 0);
  assert.equal(energy3[1], 0);
});

test('winners follow Scoring::winners (target, shared wins)', () => {
  assert.deepEqual(winnersOf([4, 3, 1], 5), []);
  assert.deepEqual(winnersOf([5, 3, 1], 5), [0]);
  assert.deepEqual(winnersOf([5, 5, 1], 5), [0, 1]);
  assert.deepEqual(winnersOf([6, 6, 7], 5), [2]);
});

test('spot chance starts at luck and reaches 1', () => {
  assert.equal(spotProbability(0, 4), 0.25);
  assert.equal(spotProbability(1, 4), 1);
  assert.ok(spotProbability(0.5, 4) > 0.25);
});

test('base scoring: AI pick to voter, human pick to writer, no self point', () => {
  const n = 3;
  const effects = emptyEffects(n);
  // voters 0,1 vote: 0 -> AI, 1 -> answer of 2, 2 -> AI
  const votes = [AI, 2, AI];
  const res = scoreRound({ n, players: [0, 1, 2], votes, effects });
  assert.deepEqual(res.points, [1, 0, 2]); // 0 and 2 found AI, 2 gets +1 from 1
  assert.equal(res.found, 2);
  // self pick gives nothing
  const res2 = scoreRound({
    n,
    players: [0, 1, 2],
    votes: [1, -2, -2],
    effects,
  });
  assert.deepEqual(res2.points, [0, 1, 0]);
});

test('Double adds +1 on hit, -1 on miss; author still gets the point', () => {
  const n = 3;
  const effects = emptyEffects(n);
  effects.doubles.add(0);
  effects.doubles.add(1);
  const res = scoreRound({
    n,
    players: [0, 1, 2],
    votes: [AI, 2, -2],
    effects,
  });
  // voter 0 right: +2; voter 1 wrong: -1, author 2 gets +1
  assert.deepEqual(res.points, [2, -1, 1]);
  assert.equal(res.moved.double, 0); // +1 extra for 0, -1 for 1
});

test('rule switch: disguised player scores nothing from their own vote', () => {
  const n = 3;
  const effects = emptyEffects(n);
  effects.disguised.add(0);
  const votes = [AI, 0, 0];
  const normal = scoreRound({ n, players: [0, 1, 2], votes, effects });
  const noOwn = scoreRound({
    n,
    players: [0, 1, 2],
    votes,
    effects,
    disguiseNoOwnVotePoint: true,
  });
  // Player 0's own AI pick and both copies picked by 1 and 2.
  assert.deepEqual(normal.points, [3, 0, 0]);
  // Own pick suppressed; the two other picks of the disguised copy still score.
  assert.deepEqual(noOwn.points, [2, 0, 0]);
  assert.equal(noOwn.found, normal.found);
  // Variant f: a disguised player who is last keeps their own-vote point.
  const lastKeeps = scoreRound({
    n,
    players: [0, 1, 2],
    votes,
    effects,
    disguiseNoOwnVotePoint: true,
    disguiseLastKeepsOwnPoint: true,
    lastPlayers: new Set([0]),
  });
  assert.deepEqual(lastKeeps.points, [3, 0, 0]);
  const notLast = scoreRound({
    n,
    players: [0, 1, 2],
    votes,
    effects,
    disguiseNoOwnVotePoint: true,
    disguiseLastKeepsOwnPoint: true,
    lastPlayers: new Set([1]),
  });
  assert.deepEqual(notLast.points, [2, 0, 0]);
});

test('Swap exchanges names and Frame redirects points', () => {
  const n = 4;
  const effects = emptyEffects(n);
  effects.names[1] = 2;
  effects.names[2] = 1;
  effects.framedBy[1] = 3; // votes on whoever is named 1 go to 3
  const votes = [-2, 1, -2, -2]; // voter 1 picks answer authored by 1 (named 2)
  const res = scoreRound({ n, players: [0, 1, 2, 3], votes, effects });
  // answer authored by 1 -> named 2 -> not framed -> 2 gets point
  assert.deepEqual(res.points, [0, 0, 1, 0]);
  assert.equal(res.moved.swap, 1);

  // now voter 0 picks answer authored by 2 -> named 1 -> framed to 3
  const votes2 = [2, -2, -2, -2];
  const res2 = scoreRound({ n, players: [0, 1, 2, 3], votes: votes2, effects });
  assert.deepEqual(res2.points, [0, 0, 0, 1]);
  assert.equal(res2.moved.frame, 1);
  assert.equal(res2.moved.swap, 1);
});

test('resolve: shield stops, mirror bounces, mirror+shield stops bounced', () => {
  const cards = DEFAULT_CARDS;
  // player 0 gags 1, 1 shields
  let eff = resolveRound(
    [
      { by: 0, card: 'gag', target: 1 },
      { by: 1, card: 'shield' },
    ],
    3,
    [0, 1, 2],
  );
  let gag = eff.plays.find((p) => p.card === 'gag');
  assert.equal(gag.status, 'stopped');
  assert.equal(eff.gagged.size, 0);

  // player 0 gags 1, 1 mirrors -> gag hits 0
  eff = resolveRound(
    [
      { by: 0, card: 'gag', target: 1 },
      { by: 1, card: 'mirror' },
    ],
    3,
    [0, 1, 2],
  );
  gag = eff.plays.find((p) => p.card === 'gag');
  assert.equal(gag.status, 'bounced');
  assert.equal(eff.gagged.has(0), true);
  assert.equal(eff.gagged.has(1), false);

  // mirror bounces back and attacker's shield stops it
  eff = resolveRound(
    [
      { by: 0, card: 'gag', target: 1 },
      { by: 1, card: 'mirror' },
      { by: 0, card: 'shield' },
    ],
    3,
    [0, 1, 2],
  );
  gag = eff.plays.find((p) => p.card === 'gag');
  assert.equal(gag.status, 'bounced-stopped');
  assert.equal(eff.gagged.size, 0);
});

test('resolve: one swap per player, later fizzles; frame first counts', () => {
  // swap 0<->1 and 1<->2: second fizzles
  let eff = resolveRound(
    [
      { by: 0, card: 'swap', target: 1 },
      { by: 1, card: 'swap', target: 2 },
    ],
    3,
    [0, 1, 2],
  );
  assert.equal(eff.plays.find((p) => p.by === 0).status, 'ok');
  assert.equal(eff.plays.find((p) => p.by === 1).status, 'fizzled');
  assert.equal(eff.names[0], 1);
  assert.equal(eff.names[1], 0);
  assert.equal(eff.names[2], 2);

  eff = resolveRound(
    [
      { by: 0, card: 'frame', target: 2 },
      { by: 1, card: 'frame', target: 2 },
    ],
    3,
    [0, 1, 2],
  );
  assert.equal(eff.framedBy[2], 0);
  assert.equal(eff.plays.find((p) => p.by === 1).status, 'fizzled');
});

test('resolve: disguise adds copies; gag on disguised is overridden in vote model', () => {
  const eff = resolveRound(
    [
      { by: 1, card: 'gag', target: 2 },
      { by: 2, card: 'disguise' },
    ],
    4,
    [0, 1, 2, 3],
  );
  assert.equal(eff.disguised.has(2), true);
  assert.equal(eff.gagged.has(2), true);
  const roster = rosterFor(4);
  const ctx = {
    n: 4,
    roster,
    answerers: [1, 2, 3],
    disguised: eff.disguised,
    gagged: eff.gagged,
    peekByVoter: new Map(),
  };
  // voter 0 (no disguise): AI is among AI + disguised 2 -> two copies
  const d0 = distributionFor(ctx, 0);
  const g0 = roster[0].g;
  assert.ok(Math.abs(d0.get(AI) - (0.5 + 0.5 * g0)) < 1e-12);
  assert.ok(Math.abs(d0.get(2) - (1 - (0.5 + 0.5 * g0))) < 1e-12);
  assert.equal(d0.has(1), false);
  assert.equal(d0.has(3), false);
  // disguised voter 2 knows own is AI's copy: only AI remains -> certain
  const d2 = distributionFor(ctx, 2);
  assert.equal(d2.get(AI), 1);
});

test('voting model: Peek removes a human answer; Gag makes answer look human', () => {
  const roster = rosterFor(4);
  const baseCtx = {
    n: 4,
    roster,
    answerers: [1, 2, 3],
    disguised: new Set(),
    gagged: new Set(),
    peekByVoter: new Map(),
  };
  const voter = 0;
  const M = 4; // AI + 3 humans
  const g = roster[voter].g;
  const base = distributionFor(baseCtx, voter);
  assert.ok(Math.abs(base.get(AI) - spotProbability(g, M)) < 1e-12);

  const peekCtx = { ...baseCtx, peekByVoter: new Map([[voter, 2]]) };
  const peeked = distributionFor(peekCtx, voter);
  assert.equal(peeked.has(2), false);
  assert.ok(Math.abs(peeked.get(AI) - spotProbability(g, M - 1)) < 1e-12);

  const gagCtx = { ...baseCtx, gagged: new Set([2]) };
  const gagged = distributionFor(gagCtx, voter);
  assert.ok(gagged.get(2) < base.get(2));
  assert.ok(gagged.get(AI) > base.get(AI));
  assert.ok(gagged.get(1) > base.get(1));
});

test('Second guess switches to the most-voted answer among others', () => {
  const n = 3;
  const slots = [AI, 0, 1, 2];
  const first = [-2, 2, 2]; // voters 1 and 2 both picked 2's answer; voter 0 picks AI
  // voter 0 plays second guess and sees 1,2 voted answer 2
  const second = applySecondGuesses(first, new Set([0]), [0, 1, 2], slots, n);
  assert.equal(second[0], 2);
  // voter 1's own answer is 1; others 0->AI,2->2, tie? choose slot order: AI first
  const first2 = [AI, 1, 2];
  const second2 = applySecondGuesses(first2, new Set([1]), [0, 1, 2], slots, n);
  assert.equal(second2[1], AI); // counts: AI=1, 2=1 -> slot order AI first
});

test('legalPlays respects asker restrictions, lastHit and one-per-target', () => {
  const cards = DEFAULT_CARDS;
  const base = {
    n: 4,
    mode: 'one',
    askerId: 0,
    answerers: [1, 2, 3],
    energyLeft: 5,
    playedTargets: new Set(),
    playedSelf: new Set(),
    lastHit: new Set(),
    cards,
  };
  // asker cannot play disguise / peek / swap
  assert.equal(legalPlays('disguise', 0, base).ok, false);
  assert.equal(legalPlays('peek', 0, base).ok, false);
  assert.equal(legalPlays('swap', 0, base).ok, false);
  // asker can play gag / frame on answerers, pickpocket anyone else
  assert.equal(legalPlays('gag', 0, base).ok, true);
  assert.deepEqual(legalPlays('gag', 0, base).targets, [1, 2, 3]);
  assert.equal(legalPlays('frame', 0, base).ok, true);
  assert.equal(legalPlays('pickpocket', 0, base).ok, true);
  // non-asker cannot target asker with gag/swap/frame but may pickpocket asker
  assert.deepEqual(legalPlays('gag', 1, base).targets, [2, 3]);
  assert.deepEqual(legalPlays('swap', 1, base).targets, [2, 3]);
  assert.deepEqual(legalPlays('pickpocket', 1, base).targets, [0, 2, 3]);
  // lastHit blocks a target, playedTargets blocks one per round
  const s2 = {
    ...base,
    lastHit: new Set([2]),
    playedTargets: new Set([3]),
  };
  assert.deepEqual(legalPlays('gag', 1, s2).targets, []);
  assert.deepEqual(legalPlays('pickpocket', 1, s2).targets, [0]);
  // energy check
  assert.equal(
    legalPlays('disguise', 1, {
      ...base,
      energyLeft: DEFAULT_CARDS.disguise.cost - 1,
    }).ok,
    false,
  );
});

test('draw pool honours common 3 : rare 1 weights', () => {
  const pool = makeDrawPool(GIVEN_CARDS);
  const counts = {};
  for (const c of pool) counts[c] = (counts[c] || 0) + 1;
  for (const c of ALL_CARDS) {
    assert.equal(
      counts[c],
      GIVEN_CARDS[c].rare ? NUMBERS.RARE_WEIGHT : NUMBERS.COMMON_WEIGHT,
    );
  }
  assert.equal(counts.peek, 3); // peek is common in the given set
  assert.equal(counts.gag, 1); // gag is rare
  assert.equal(counts.disguise, 3); // disguise is common in the given set
  const decPool = makeDrawPool(DEFAULT_CARDS);
  const decCounts = {};
  for (const c of decPool) decCounts[c] = (decCounts[c] || 0) + 1;
  for (const c of ALL_CARDS) {
    assert.equal(
      decCounts[c],
      DEFAULT_CARDS[c].rare ? NUMBERS.RARE_WEIGHT : NUMBERS.COMMON_WEIGHT,
    );
  }
});

test('drawFirstVotes keeps votes out of own answer and records u', () => {
  const n = 3;
  const roster = rosterFor(n);
  const ctx = {
    n,
    roster,
    answerers: [0, 1, 2],
    disguised: new Set(),
    gagged: new Set(),
    peekByVoter: new Map(),
  };
  const rng = makeRng(123);
  const { votes, uByVoter } = drawFirstVotes(ctx, [0, 1, 2], [AI, 0, 1, 2], rng);
  for (let v = 0; v < n; v++) {
    assert.notEqual(votes[v], v);
    assert.ok(votes[v] === AI || (votes[v] >= 0 && votes[v] < n));
    assert.ok(uByVoter[v] >= 0 && uByVoter[v] < 1);
  }
});

test('rule switch: excluded cards are not drawn and cannot be played', () => {
  const rules = { ...DEFAULT_RULE_OPTIONS, excludeCards: ['disguise'] };
  const pool = makeDrawPool(GIVEN_CARDS, rules.excludeCards);
  assert.equal(pool.includes('disguise'), false);
  assert.equal(pool.includes('double'), true);
  assert.equal(
    makeDrawPool(GIVEN_CARDS, new Set(['disguise'])).includes('disguise'),
    false,
  );
  const base = {
    n: 4,
    mode: 'auto',
    askerId: null,
    answerers: [0, 1, 2, 3],
    energyLeft: 5,
    playedTargets: new Set(),
    playedSelf: new Set(),
    lastHit: new Set(),
    cards: GIVEN_CARDS,
    rules,
  };
  assert.equal(legalPlays('disguise', 1, base).ok, false);
  assert.equal(legalPlays('double', 1, base).ok, true);
  assert.equal(
    legalPlays('disguise', 1, {
      ...base,
      rules: { ...rules, excludeCards: new Set(['disguise']) },
    }).ok,
    false,
  );
});

test('all ten cards present in defaults and numbers block', () => {
  assert.equal(ALL_CARDS.length, 10);
  for (const c of ALL_CARDS) assert.ok(DEFAULT_CARDS[c]);
  assert.equal(NUMBERS.TARGET, 5);
  assert.equal(NUMBERS.MAX_ENERGY, 5);
  assert.equal(NUMBERS.HAND_LIMIT, 4);
});

test('Peek on a disguised player keeps two anonymous copies (not certainty)', () => {
  const n = 4;
  const roster = rosterFor(n);
  const voter = 0;
  const baseCtx = {
    n,
    roster,
    answerers: [0, 1, 2, 3],
    disguised: new Set([2]),
    gagged: new Set(),
    peekByVoter: new Map(),
  };
  const expected = spotProbability(roster[voter].g, 2);
  const withPeek = distributionFor(
    { ...baseCtx, peekByVoter: new Map([[voter, 2]]) },
    voter,
  );
  assert.ok(Math.abs(withPeek.get(AI) - expected) < 1e-12);
  assert.ok(Math.abs(withPeek.get(2) - (1 - expected)) < 1e-12);
  assert.ok(withPeek.get(AI) < 1);
});

test('auto and all use different per-game seeds', () => {
  assert.notEqual(
    gameSeedFor(12345, 4, 'auto', 1, 0),
    gameSeedFor(12345, 4, 'all', 1, 0),
  );
  assert.notEqual(
    gameSeedFor(12345, 4, 'one', 1, 0),
    gameSeedFor(12345, 4, 'auto', 1, 0),
  );
  assert.notEqual(
    gameSeedFor(12345, 4, 'one', 1, 0),
    gameSeedFor(12345, 4, 'all', 1, 0),
  );
});

test('all with 2 players falls back to one without cards', () => {
  assert.equal(effectiveRuleset('all', 2), 'one');
  assert.equal(effectiveRuleset('all', 3), 'all');
  assert.equal(effectiveRuleset('auto', 2), 'auto');
  assert.equal(effectiveRuleset('one', 5), 'one');
  assert.equal(cardsOnFor('all', 2, 'sensible', DEFAULT_RULE_OPTIONS), false);
  assert.equal(cardsOnFor('all', 3, 'sensible', DEFAULT_RULE_OPTIONS), true);
  assert.equal(cardsOnFor('one', 5, 'sensible', DEFAULT_RULE_OPTIONS), false);
  assert.equal(
    cardsOnFor('one', 5, 'sensible', {
      ...DEFAULT_RULE_OPTIONS,
      cardsInOne: true,
    }),
    true,
  );
  assert.equal(cardsOnFor('auto', 2, 'none', DEFAULT_RULE_OPTIONS), false);

  const sim = fileURLToPath(new URL('./cards-sim.mjs', import.meta.url));
  const report = JSON.parse(
    execFileSync(
      process.execPath,
      [
        sim,
        '--games=12',
        '--players=2',
        '--modes=one,all',
        '--conditions=sensible',
        '--workers=1',
      ],
      { encoding: 'utf8' },
    ),
  );
  assert.equal(report.cards['all|sensible'].avgPlaysPerCardPerGame, 0);
  assert.equal(report.cards['one|sensible'].avgPlaysPerCardPerGame, 0);
});

test('per-card winDelta compares cards-on play with cards-off at the same target', () => {
  const sim = fileURLToPath(new URL('./cards-sim.mjs', import.meta.url));
  const args = [
    sim,
    '--games=30',
    '--players=3,4',
    '--modes=auto,all',
    '--conditions=none,sensible',
    '--workers=1',
  ];
  const def = JSON.parse(
    execFileSync(process.execPath, args, { encoding: 'utf8' }),
  );
  const sameTarget = JSON.parse(
    execFileSync(process.execPath, [...args, '--target-no-cards=10'], {
      encoding: 'utf8',
    }),
  );
  for (const mode of ['auto', 'all']) {
    const a = def.cards[`${mode}|sensible`].cards;
    const b = sameTarget.cards[`${mode}|sensible`].cards;
    for (let i = 0; i < a.length; i++) {
      assert.ok(
        Math.abs(a[i].winDelta - b[i].winDelta) < 1e-12,
        `${mode} ${a[i].card} winDelta`,
      );
    }
  }
  const defNone = def.combos.find((c) => c.key === 'auto|4|none');
  const sameNone = sameTarget.combos.find((c) => c.key === 'auto|4|none');
  assert.notEqual(defNone.roundsMean, sameNone.roundsMean);
});
