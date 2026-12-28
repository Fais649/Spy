#!/usr/bin/env node
// Spy cards balance simulation — runner, strategies, stats, workers.
//
// EXACT FORMULAS (numbers live in one block: NUMBERS in rules.mjs; card costs/rarities in DEFAULT_CARDS)
// -------------------------------------------------------------------------------------------------------
// Skills: fixed roster per n, guessing g and writing-like-AI w both in [SKILL_MIN, SKILL_MAX]
//   (g_i evenly spaced; w_i a fixed permutation, independent of run seed).
// Pickable answers M = N in both modes:
//   'one'  (real Scoring ruleset one): asker asks, N-1 players answer + AI; only asker votes -> N options.
//   'auto' (real Scoring ruleset auto): no asker, N players answer + AI; every player votes minus own -> N options.
// Base chance to spot the AI:        P_AI(g, M) = 1/M + g * (1 - 1/M)
// Human answer weight:               weight(i) = 1 + WRITE_WEIGHT_K * w_i
// Human pick when not spotting AI:   P(i) = (1 - P_AI) * weight(i) / sum(weight)
// Peek:                              remove peeked human answer from voter's candidate set -> M (or K) - 1.
// Disguise:                          C = 1 + #disguised identical AI-text copies; voter restricts to the K
//                                    pickable copies and uses P_AI(g, K); other copies split (1 - P_AI) equally.
//                                    A disguised voter's own copy is excluded (they know it is AI's; K = C-1).
// Gag:                               gagged human weight *= GAG_WEIGHT_MULT, then renormalise AI/human
//                                    pseudo-probabilities (AI weight P_AI, human weight (1-P_AI)*share scaled).
//                                    Disguise overrides Gag.
// Second guess:                      after first votes, switch to the most-voted answer among OTHER voters'
//                                    first votes (excluding own answer; ties by shuffled slot order; count > 0).
// Double:                            right (AI) +1 extra; wrong (human) -1 to voter, author still +1.
// Swap / Frame:                      exchange writer names / redirect target's votes to framer; no point if
//                                    final scorer is the voter (mockup + real self rule). Totals clamp >= 0.
// End:                               max total >= TARGET (5); all tied at best win (Scoring::winners).
// Energy:                            min(round, 5), refilled; hand limit 4; start with START_HAND cards;
//                                    each round draw 1, lowest total (not all level, round>=2) draws 2 keep 1;
//                                    draw weights common 3 : rare 1.
// Sensible strategy:                 greedy by estimated value per energy (values described in functions below);
//                                    random strategy: uniformly random legal play-and-target while energy fits.

import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import {
  AI,
  ALL_CARDS,
  ATTACKS,
  DEFAULT_CARDS,
  NUMBERS,
  answerWeight,
  applySecondGuesses,
  bestGuesserOf,
  drawCard,
  drawFirstVotes,
  emptyEffects,
  energyOf,
  hashSeed,
  legalPlays,
  makeDrawPool,
  makeRng,
  resolveRound,
  rosterFor,
  sampleFromDist,
  scoreRound,
  shuffle,
  spotProbability,
  winnersOf,
  distributionFor,
} from './rules.mjs';

const CARD_INDEX = Object.fromEntries(ALL_CARDS.map((c, i) => [c, i]));
const CONDITION_ORDER = { none: 0, sensible: 1, random: 2 };
const NCARDS = ALL_CARDS.length;

// ---------- strategy helpers ----------
function expectedIncomingTable(roundCtx) {
  const { n, mode, askerId, answerers, roster, weights, spots } = roundCtx;
  const E = new Array(n).fill(0);
  if (mode === 'one') {
    let sumW = 0;
    for (const a of answerers) sumW += weights[a];
    const pAsk = spots[askerId];
    for (const a of answerers) {
      E[a] = ((1 - pAsk) * weights[a]) / sumW;
    }
    return E;
  }
  let sumAll = 0;
  for (let i = 0; i < n; i++) sumAll += weights[i];
  for (let a = 0; a < n; a++) {
    let e = 0;
    for (let u = 0; u < n; u++) {
      if (u === a) continue;
      const denom = sumAll - weights[u];
      e += ((1 - spots[u]) * weights[a]) / denom;
    }
    E[a] = e;
  }
  return E;
}

function roundCtxFor(n, mode, askerId, answerers, roster, totals, cards, round, weights, spots) {
  const ctx = {
    n,
    mode,
    askerId,
    answerers,
    roster,
    totals,
    cards,
    round,
    weights,
    spots,
    E: null,
  };
  ctx.E = expectedIncomingTable(ctx);
  return ctx;
}

function discardCard(hand, strategy, cards, rng) {
  if (strategy === 'random') {
    const i = Math.floor(rng() * hand.length);
    hand.splice(i, 1);
    return;
  }
  let minCost = Infinity;
  for (const c of hand) {
    const cost = cards[c].cost;
    if (cost < minCost) minCost = cost;
  }
  const idxs = [];
  for (let i = 0; i < hand.length; i++) {
    if (cards[hand[i]].cost === minCost) idxs.push(i);
  }
  const idx = idxs.length === 1 ? idxs[0] : idxs[Math.floor(rng() * idxs.length)];
  hand.splice(idx, 1);
}

function chooseCardForLast(hand, c1, c2, strategy, cards, rng) {
  if (strategy === 'random') return rng() < 0.5 ? c1 : c2;
  const cost1 = cards[c1].cost;
  const cost2 = cards[c2].cost;
  if (cost2 > cost1) return c2;
  if (cost1 > cost2) return c1;
  return rng() < 0.5 ? c1 : c2;
}

function chooseRandomPlays(playerId, hand, energy, ctx, lastHit) {
  const plays = [];
  let energyLeft = energy;
  const playedTargets = new Set();
  const playedSelf = new Set();
  const state = {
    n: ctx.n,
    mode: ctx.mode,
    askerId: ctx.askerId,
    answerers: ctx.answerers,
    energyLeft,
    playedTargets,
    playedSelf,
    lastHit,
    cards: ctx.cards,
  };
  for (;;) {
    const options = [];
    for (let hi = 0; hi < hand.length; hi++) {
      const card = hand[hi];
      const legal = legalPlays(card, playerId, state);
      if (!legal.ok) continue;
      if (ATTACKS.has(card) || card === 'peek') {
        if (legal.targets.length > 0) {
          options.push({ hi, card, targets: legal.targets });
        }
      } else {
        options.push({ hi, card, targets: [null] });
      }
    }
    if (options.length === 0) break;
    // Pick a legal card copy uniformly, then a uniform legal target.
    const pick = options[Math.floor(ctx.rng() * options.length)];
    const target =
      pick.targets.length === 1
        ? pick.targets[0]
        : pick.targets[Math.floor(ctx.rng() * pick.targets.length)];
    hand.splice(pick.hi, 1);
    energyLeft -= ctx.cards[pick.card].cost;
    state.energyLeft = energyLeft;
    if (pick.card === 'disguise' || pick.card === 'peek') {
      playedSelf.add(pick.card);
    }
    if (ATTACKS.has(pick.card)) playedTargets.add(target);
    plays.push({
      by: playerId,
      card: pick.card,
      target: ATTACKS.has(pick.card) ? target : null,
      peekOf: pick.card === 'peek' ? target : null,
    });
  }
  return plays;
}

function chooseSensiblePlays(playerId, hand, energy, ctx, lastHit) {
  const { n, mode, askerId, roster, round, E, weights, cards, rng } = ctx;
  const isVoter = mode === 'auto' || playerId === askerId;
  const isAsker = mode === 'one' && playerId === askerId;
  const g = roster[playerId].g;
  const playedTargets = new Set();
  const playedSelf = new Set();
  const plays = [];
  let energyLeft = energy;

  const state = {
    n,
    mode,
    askerId,
    answerers: ctx.answerers,
    energyLeft,
    playedTargets,
    playedSelf,
    lastHit,
    cards,
  };

  const projectedOwnSpot = () => {
    if (!isVoter) return null;
    if (mode === 'auto' && playedSelf.has('disguise')) return 1;
    let M = n;
    if (mode === 'auto' && playedSelf.has('peek')) M = Math.max(1, n - 1);
    return spotProbability(g, M);
  };

  const disguiseGain = () => {
    // own vote certainty gain + extra picks of the AI-text copy by other voters
    let ownGain = 0;
    if (mode === 'auto') ownGain = 1 - projectedOwnSpot();
    let afterCopyPicks = 0;
    if (mode === 'one') {
      afterCopyPicks = 0.5 * (1 - roster[askerId].g);
    } else {
      for (let u = 0; u < n; u++) {
        if (u === playerId) continue;
        afterCopyPicks += 0.5 * (1 - roster[u].g);
      }
    }
    return ownGain + afterCopyPicks - E[playerId];
  };

  const peekGain = () => {
    if (!isVoter || mode !== 'auto') return 0;
    if (playedSelf.has('disguise')) return 0;
    return spotProbability(g, Math.max(1, n - 1)) - spotProbability(g, n);
  };

  const secondGain = () => {
    if (!isVoter || mode !== 'auto' || n < 3) return 0;
    if (playedSelf.has('disguise')) return 0;
    const pOwn = projectedOwnSpot();
    let sum = 0;
    let cnt = 0;
    for (let u = 0; u < n; u++) {
      if (u === playerId) continue;
      sum += ctx.spots[u];
      cnt++;
    }
    const avg = sum / cnt;
    return Math.max(0, avg - pOwn);
  };

  const doubleGain = () => {
    if (!isVoter) return 0;
    const p = projectedOwnSpot();
    return 2 * p - 1;
  };

  const shieldValue = () => {
    if (round < 2 || n < 3) return 0;
    const factor = isAsker ? NUMBERS.ASKER_THREAT_FACTOR : 1;
    return NUMBERS.SHIELD_VALUE * factor;
  };
  const mirrorValue = () => {
    if (round < 2 || n < 3) return 0;
    const factor = isAsker ? NUMBERS.ASKER_THREAT_FACTOR : 1;
    return NUMBERS.MIRROR_VALUE * factor;
  };

  const bestTargetByIncoming = (targets) => {
    let best = null;
    let bestE = -Infinity;
    for (const t of targets) {
      const e = E[t];
      if (e > bestE) {
        bestE = e;
        best = t;
      }
    }
    return { target: best, value: bestE };
  };

  for (;;) {
    state.energyLeft = energyLeft;
    const cands = [];
    for (let hi = 0; hi < hand.length; hi++) {
      const card = hand[hi];
      if (
        playedSelf.has(card) &&
        (card === 'double' ||
          card === 'second' ||
          card === 'disguise' ||
          card === 'peek')
      ) {
        continue;
      }
      const legal = legalPlays(card, playerId, state);
      if (!legal.ok) continue;
      const cost = cards[card].cost;
      let target = null;
      let value = 0;
      if (card === 'peek') {
        value = peekGain();
        if (value <= 0) continue;
        const pick = bestTargetByIncoming(legal.targets);
        target = pick.target;
      } else if (ATTACKS.has(card)) {
        if (card === 'gag') {
          const pick = bestTargetByIncoming(legal.targets);
          target = pick.target;
          value = pick.value * (1 - NUMBERS.GAG_WEIGHT_MULT);
        } else if (card === 'swap') {
          if (isAsker) continue;
          const ownE = E[playerId];
          let bestVal = -Infinity;
          for (const t of legal.targets) {
            const v = E[t] - ownE;
            if (v > bestVal) {
              bestVal = v;
              target = t;
            }
          }
          value = bestVal;
        } else if (card === 'frame') {
          const pick = bestTargetByIncoming(legal.targets);
          target = pick.target;
          value = pick.value;
        } else if (card === 'pickpocket') {
          value = NUMBERS.PICKPOCKET_VALUE;
          let bestScore = -Infinity;
          for (const t of legal.targets) {
            const s = ctx.totals[t];
            if (s > bestScore) {
              bestScore = s;
              target = t;
            }
          }
        }
        if (target === null || value <= 0) continue;
      } else if (card === 'disguise') {
        value = disguiseGain();
      } else if (card === 'double') {
        value = doubleGain();
      } else if (card === 'second') {
        value = secondGain();
      } else if (card === 'shield') {
        value = shieldValue();
      } else if (card === 'mirror') {
        value = mirrorValue();
      }
      if (value > 0 && cost <= energyLeft) {
        cands.push({ hi, card, target, value, cost });
      }
    }
    if (cands.length === 0) break;
    cands.sort((a, b) => {
      const ra = a.value / a.cost;
      const rb = b.value / b.cost;
      if (Math.abs(ra - rb) > NUMBERS.TIE_EPS) return rb - ra;
      if (Math.abs(a.value - b.value) > NUMBERS.TIE_EPS)
        return b.value - a.value;
      if (a.cost !== b.cost) return a.cost - b.cost;
      return a.hi - b.hi;
    });
    const pick = cands[0];
    if (pick.cost > energyLeft) break;
    hand.splice(pick.hi, 1);
    energyLeft -= pick.cost;
    if (
      pick.card === 'disguise' ||
      pick.card === 'peek' ||
      pick.card === 'double' ||
      pick.card === 'second'
    ) {
      playedSelf.add(pick.card);
    }
    if (ATTACKS.has(pick.card)) playedTargets.add(pick.target);
    plays.push({
      by: playerId,
      card: pick.card,
      target: ATTACKS.has(pick.card) ? pick.target : null,
      peekOf: pick.card === 'peek' ? pick.target : null,
    });
  }
  return plays;
}

// ---------- one game ----------
function simulateGame(acc, opts, resolved, roster, bestGuestId, pool, rng) {
  const { n, mode, condition } = acc;
  const cardsOn = condition !== 'none';
  const strategy = condition === 'random' ? 'random' : 'sensible';
  const cards = resolved.cards;
  const players = Array.from({ length: n }, (_, i) => i);
  const seatOrder = shuffle([...Array(n).keys()], rng);
  const askerOffset = mode === 'one' ? Math.floor(rng() * n) : 0;

  let hands = Array.from({ length: n }, () => []);
  if (cardsOn) {
    for (let p = 0; p < n; p++) {
      hands[p].push(drawCard(rng, pool));
      hands[p].push(drawCard(rng, pool));
    }
  }
  const totals = new Array(n).fill(0);
  const lastHit = Array.from({ length: n }, () => new Set());
  const usedMatrix = cardsOn
    ? Array.from({ length: n }, () => new Array(NCARDS).fill(false))
    : null;
  const totalsHistory = [];
  let rounds = 0;
  let winners = [];
  let finalTrace = null;

  const weights = roster.map((r) => answerWeight(r.w));
  const spots = roster.map((r) => spotProbability(r.g, n));

  for (let r = 1; r <= NUMBERS.MAX_ROUNDS; r++) {
    rounds = r;
    const energy = energyOf(r);
    const askerId = mode === 'one' ? (r - 1 + askerOffset) % n : null;
    const answerers =
      mode === 'auto' ? players.slice() : players.filter((p) => p !== askerId);
    const voters = mode === 'one' ? [askerId] : players.slice();
    const roundCtx = roundCtxFor(
      n,
      mode,
      askerId,
      answerers,
      roster,
      totals,
      cards,
      r,
      weights,
      spots,
    );
    roundCtx.rng = rng;

    if (cardsOn) {
      let minTotal = Infinity;
      for (let p = 0; p < n; p++) minTotal = Math.min(minTotal, totals[p]);
      let allLevel = true;
      for (let p = 0; p < n; p++) {
        if (totals[p] !== minTotal) {
          allLevel = false;
          break;
        }
      }
      for (let p = 0; p < n; p++) {
        const c1 = drawCard(rng, pool);
        let keep = c1;
        if (r > 1 && !allLevel && totals[p] === minTotal) {
          const c2 = drawCard(rng, pool);
          keep = chooseCardForLast(hands[p], c1, c2, strategy, cards, rng);
        }
        hands[p].push(keep);
        if (hands[p].length > NUMBERS.HAND_LIMIT) {
          discardCard(hands[p], strategy, cards, rng);
        }
      }
      // Held / playable observations at round start after draw
      for (let p = 0; p < n; p++) {
        const seen = new Set(hands[p]);
        const state = {
          n,
          mode,
          askerId,
          answerers,
          energyLeft: energy,
          playedTargets: new Set(),
          playedSelf: new Set(),
          lastHit: lastHit[p],
          cards,
        };
        for (const card of seen) {
          const idx = CARD_INDEX[card];
          acc.cardHeldObs[idx]++;
          if (legalPlays(card, p, state).ok) acc.cardPlayableObs[idx]++;
        }
      }
    }

    let plays = [];
    if (cardsOn) {
      for (let p = 0; p < n; p++) {
        const chosen =
          strategy === 'random'
            ? chooseRandomPlays(p, hands[p], energy, roundCtx, lastHit[p])
            : chooseSensiblePlays(p, hands[p], energy, roundCtx, lastHit[p]);
        for (const pl of chosen) {
          plays.push(pl);
          acc.cardPlays[CARD_INDEX[pl.card]]++;
          usedMatrix[p][CARD_INDEX[pl.card]] = true;
        }
        const playedCards = new Set(chosen.map((pl) => pl.card));
        for (const card of playedCards) {
          acc.cardPlayedObs[CARD_INDEX[card]]++;
        }
      }
    }

    const effects = cardsOn
      ? resolveRound(plays, n, seatOrder)
      : emptyEffects(n);

    const slots = shuffle([AI, ...answerers], rng);

    const peekByVoter = new Map();
    if (cardsOn) {
      for (const p of effects.plays) {
        if (p.card === 'peek' && p.peekOf !== null && p.peekOf !== undefined) {
          peekByVoter.set(p.by, p.peekOf);
        }
      }
    }

    const voteCtx = {
      n,
      roster,
      answerers,
      disguised: effects.disguised,
      gagged: effects.gagged,
      peekByVoter,
    };
    const { votes: firstVotes, uByVoter } = drawFirstVotes(
      voteCtx,
      voters,
      slots,
      rng,
    );
    const finalVotes = applySecondGuesses(
      firstVotes,
      effects.seconds,
      voters,
      slots,
      n,
    );

    const preTotals = totals.slice();
    const score = scoreRound({
      n,
      players,
      votes: finalVotes,
      effects,
    });
    if (cardsOn) {
      for (const key of ['double', 'frame', 'swap', 'disguise']) {
        if (score.moved[key]) {
          acc.cardMovedSum[CARD_INDEX[key]] += score.moved[key];
        }
      }
    }
    for (let p = 0; p < n; p++) {
      totals[p] = Math.max(0, totals[p] + score.points[p]);
    }

    // Pickpocket resolves after points.
    if (cardsOn) {
      for (const p of effects.plays) {
        if (p.card !== 'pickpocket') continue;
        if (p.status === 'stopped' || p.status === 'bounced-stopped') continue;
        const thief = p.status === 'bounced' ? p.bouncer : p.by;
        const victim = p.status === 'bounced' ? p.by : p.target;
        const vh = hands[victim];
        if (!vh.length) continue;
        const idx = Math.floor(rng() * vh.length);
        const stolen = vh.splice(idx, 1)[0];
        hands[thief].push(stolen);
        if (hands[thief].length > NUMBERS.HAND_LIMIT) {
          discardCard(hands[thief], strategy, cards, rng);
        }
      }
      for (let p = 0; p < n; p++) lastHit[p] = new Set();
      for (const pl of plays) {
        if (ATTACKS.has(pl.card) && pl.target !== null && pl.target !== undefined) {
          lastHit[pl.by].add(pl.target);
        }
      }
    }

    totalsHistory.push(totals.slice());
    winners = winnersOf(totals, NUMBERS.TARGET);
    finalTrace = {
      preTotals,
      answerers,
      slots,
      voters,
      uByVoter,
      actualWinners: winners.slice(),
      n,
      mode,
      answerersList: answerers,
    };
    if (winners.length > 0) break;
  }

  // ---------- game-level stats ----------
  acc.games++;
  acc.roundsSum += rounds;
  if (rounds >= 4) acc.energy4++;
  if (rounds >= 5) acc.energy5++;
  if (winners.length > 1) acc.tieGames++;
  if (winners.includes(bestGuestId)) acc.bestGuestWins++;
  for (let p = 0; p < n; p++) {
    if (winners.includes(p)) acc.playerWins[p]++;
  }

  const half = Math.floor(rounds / 2);
  if (half >= 1) {
    const snap = totalsHistory[half - 1];
    let min = Infinity;
    for (let p = 0; p < n; p++) min = Math.min(min, snap[p]);
    let allLevel = true;
    for (let p = 0; p < n; p++) {
      if (snap[p] !== min) {
        allLevel = false;
        break;
      }
    }
    if (allLevel) {
      acc.lastHalfAllLevel++;
    } else {
      const lastPlayers = [];
      for (let p = 0; p < n; p++) {
        if (snap[p] === min) lastPlayers.push(p);
      }
      acc.lastHalfGames++;
      acc.lastHalfObs += lastPlayers.length;
      for (const p of lastPlayers) {
        if (winners.includes(p)) acc.lastHalfWinSum++;
      }
    }
  }

  if (cardsOn && finalTrace) {
    const cfCtx = {
      n,
      roster,
      answerers: finalTrace.answerers,
      disguised: new Set(),
      gagged: new Set(),
      peekByVoter: null,
    };
    const cfVotes = new Array(n).fill(-2);
    for (const v of finalTrace.voters) {
      const dist = distributionFor(cfCtx, v);
      cfVotes[v] = sampleFromDist(dist, finalTrace.slots, finalTrace.uByVoter[v]);
    }
    const cfScore = scoreRound({
      n,
      players,
      votes: cfVotes,
      effects: emptyEffects(n),
    });
    const cfTotals = finalTrace.preTotals.slice();
    for (let p = 0; p < n; p++) cfTotals[p] += cfScore.points[p];
    const cfWinners = winnersOf(cfTotals, NUMBERS.TARGET);
    const same =
      cfWinners.length === finalTrace.actualWinners.length &&
      cfWinners.every((w, i) => w === finalTrace.actualWinners[i]);
    if (!same) acc.decidedLastCard++;
  }

  if (cardsOn) {
    for (let p = 0; p < n; p++) {
      for (let ci = 0; ci < NCARDS; ci++) {
        if (!usedMatrix[p][ci]) continue;
        acc.cardUsedGames[ci][p]++;
        if (winners.includes(p)) acc.cardUsedWins[ci][p]++;
      }
    }
  }
}

function runCombo(combo, games, seed, resolved, rosterCache) {
  const { n, mode, condition } = combo;
  const roster = rosterCache.get(n) || rosterFor(n);
  rosterCache.set(n, roster);
  const bestGuestId = bestGuesserOf(roster);
  const cardsOn = condition !== 'none';
  const pool = cardsOn ? makeDrawPool(resolved.cards) : null;
  const acc = {
    key: combo.key,
    n,
    mode,
    condition,
    games: 0,
    roundsSum: 0,
    energy4: 0,
    energy5: 0,
    decidedLastCard: 0,
    tieGames: 0,
    bestGuestWins: 0,
    playerWins: new Array(n).fill(0),
    lastHalfWinSum: 0,
    lastHalfObs: 0,
    lastHalfGames: 0,
    lastHalfAllLevel: 0,
    cardPlays: new Array(NCARDS).fill(0),
    cardHeldObs: new Array(NCARDS).fill(0),
    cardPlayableObs: new Array(NCARDS).fill(0),
    cardPlayedObs: new Array(NCARDS).fill(0),
    cardMovedSum: new Array(NCARDS).fill(0),
    cardUsedGames: cardsOn
      ? Array.from({ length: NCARDS }, () => new Array(n).fill(0))
      : null,
    cardUsedWins: cardsOn
      ? Array.from({ length: NCARDS }, () => new Array(n).fill(0))
      : null,
  };
  const modeIdx = mode === 'one' ? 0 : 1;
  const condIdx = CONDITION_ORDER[condition];
  for (let g = 0; g < games; g++) {
    const gameSeed = hashSeed(seed, n, modeIdx, condIdx, g);
    const rng = makeRng(gameSeed);
    simulateGame(acc, { games }, resolved, roster, bestGuestId, pool, rng);
  }
  return acc;
}

// ---------- argument parsing / config ----------
function parseList(value, fallback) {
  if (!value) return fallback;
  return value.split(',').map((x) => x.trim()).filter(Boolean);
}

function parseArgs(argv) {
  const opts = {
    games: 2000,
    seed: 12345,
    workers: Math.min(4, Math.max(1, os.cpus().length)),
    modes: ['one', 'auto'],
    players: [3, 4, 5, 6, 7, 8],
    conditions: ['none', 'sensible', 'random'],
    overrideFile: null,
  };
  for (const arg of argv) {
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    const key = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    const val = eq === -1 ? 'true' : arg.slice(eq + 1);
    if (key === 'games') opts.games = Math.max(1, parseInt(val, 10));
    else if (key === 'seed') opts.seed = parseInt(val, 10) >>> 0;
    else if (key === 'workers')
      opts.workers = Math.min(4, Math.max(1, parseInt(val, 10)));
    else if (key === 'modes')
      opts.modes = parseList(val, opts.modes);
    else if (key === 'players')
      opts.players = parseList(val, opts.players).map((x) => parseInt(x, 10));
    else if (key === 'conditions')
      opts.conditions = parseList(val, opts.conditions);
    else if (key === 'override-file') opts.overrideFile = val;
  }
  return opts;
}

function resolveConfig(opts) {
  const cards = {};
  for (const c of ALL_CARDS) cards[c] = { ...DEFAULT_CARDS[c] };
  if (opts.overrideFile) {
    const raw = JSON.parse(fs.readFileSync(opts.overrideFile, 'utf8'));
    const cardOverrides = raw.cards || raw;
    for (const c of ALL_CARDS) {
      if (cardOverrides && cardOverrides[c]) {
        cards[c] = { ...cards[c], ...cardOverrides[c] };
      }
    }
  }
  return { cards };
}

function buildCombos(opts) {
  const combos = [];
  for (const mode of opts.modes) {
    for (const n of opts.players) {
      for (const condition of opts.conditions) {
        if (!['none', 'sensible', 'random'].includes(condition)) continue;
        combos.push({ n, mode, condition, key: `${mode}|${n}|${condition}` });
      }
    }
  }
  combos.sort((a, b) => {
    const mo = (a.mode === 'one' ? 0 : 1) - (b.mode === 'one' ? 0 : 1);
    if (mo) return mo;
    if (a.n !== b.n) return a.n - b.n;
    return CONDITION_ORDER[a.condition] - CONDITION_ORDER[b.condition];
  });
  return combos;
}

// ---------- aggregation ----------
function aggregate(results, opts, resolved) {
  const byKey = new Map(results.map((r) => [r.key, r]));
  const comboSummaries = results.map((r) => ({
    key: r.key,
    n: r.n,
    mode: r.mode,
    condition: r.condition,
    games: r.games,
    roundsMean: r.roundsSum / r.games,
    energy4Rate: r.energy4 / r.games,
    energy5Rate: r.energy5 / r.games,
    decidedLastCardRate: r.decidedLastCard / r.games,
    tieRate: r.tieGames / r.games,
    bestGuesserWinRate: r.bestGuestWins / r.games,
    luck: 1 / r.n,
    lastHalfWinRate:
      r.lastHalfObs > 0 ? r.lastHalfWinSum / r.lastHalfObs : null,
    lastHalfObs: r.lastHalfObs,
    lastHalfGames: r.lastHalfGames,
    lastHalfAllLevel: r.lastHalfAllLevel,
    playerWinRates: r.playerWins.map((w) => w / r.games),
  }));

  const cardReports = {};
  for (const mode of opts.modes) {
    for (const condition of ['sensible', 'random']) {
      const combos = results.filter(
        (r) => r.mode === mode && r.condition === condition,
      );
      if (combos.length === 0) continue;
      let totalPlayerRounds = 0;
      let totalGames = 0;
      const sum = {
        plays: new Array(NCARDS).fill(0),
        held: new Array(NCARDS).fill(0),
        playable: new Array(NCARDS).fill(0),
        played: new Array(NCARDS).fill(0),
        moved: new Array(NCARDS).fill(0),
      };
      for (const r of combos) {
        totalPlayerRounds += r.roundsSum * r.n;
        totalGames += r.games;
        for (let ci = 0; ci < NCARDS; ci++) {
          sum.plays[ci] += r.cardPlays[ci];
          sum.held[ci] += r.cardHeldObs[ci];
          sum.playable[ci] += r.cardPlayableObs[ci];
          sum.played[ci] += r.cardPlayedObs[ci];
          sum.moved[ci] += r.cardMovedSum[ci];
        }
      }
      const avgPlays = sum.plays.reduce((a, b) => a + b, 0) / NCARDS;
      const rows = ALL_CARDS.map((card, ci) => {
        // win rate delta vs same player/skill with cards off
        let usedGames = 0;
        let usedWins = 0;
        let baselineWeighted = 0;
        for (const r of combos) {
          const base = byKey.get(`${r.mode}|${r.n}|none`);
          if (!base) continue;
          for (let p = 0; p < r.n; p++) {
            const g = r.cardUsedGames[ci][p];
            if (!g) continue;
            usedGames += g;
            usedWins += r.cardUsedWins[ci][p];
            baselineWeighted += g * (base.playerWins[p] / base.games);
          }
        }
        const winUsed = usedGames ? usedWins / usedGames : null;
        const winBase = usedGames ? baselineWeighted / usedGames : null;
        return {
          card,
          heldRate: totalPlayerRounds ? sum.held[ci] / totalPlayerRounds : 0,
          playableOfHeld: sum.held[ci] ? sum.playable[ci] / sum.held[ci] : null,
          playedOfPlayable: sum.playable[ci]
            ? sum.played[ci] / sum.playable[ci]
            : null,
          playsPerGame: totalGames ? sum.plays[ci] / totalGames : 0,
          ratioToAvg: avgPlays > 0 ? sum.plays[ci] / avgPlays : 0,
          usedGames,
          winUsed,
          winBaseSameSkill: winBase,
          winDelta: usedGames ? winUsed - winBase : null,
          pointsMovedPerPlay: sum.plays[ci]
            ? sum.moved[ci] / sum.plays[ci]
            : null,
        };
      });
      cardReports[`${mode}|${condition}`] = {
        totalPlayerRounds,
        totalGames,
        avgPlaysPerCardPerGame: avgPlays / totalGames,
        cards: rows,
      };
    }
  }

  return {
    meta: {
      seed: opts.seed,
      gamesPerCombo: opts.games,
      modes: opts.modes,
      players: opts.players,
      conditions: opts.conditions,
      workers: opts.workers,
      numbers: NUMBERS,
      cards: resolved.cards,
    },
    combos: comboSummaries,
    cards: cardReports,
  };
}

// ---------- worker pool ----------
function runPool(combos, opts, resolved) {
  if (combos.length === 0) return Promise.resolve([]);
  const workerCount = Math.min(opts.workers, combos.length);
  return new Promise((resolve, reject) => {
    const results = new Map();
    const workers = [];
    let next = 0;
    let done = 0;
    let finished = false;
    const cleanup = () => {
      for (const w of workers) w.terminate();
    };
    const dispatch = (worker) => {
      if (next >= combos.length) return;
      const combo = combos[next++];
      worker.postMessage({
        type: 'task',
        combo,
        games: opts.games,
        seed: opts.seed,
        cards: resolved,
      });
    };
    for (let i = 0; i < workerCount; i++) {
      const worker = new Worker(new URL(import.meta.url));
      workers.push(worker);
      worker.on('message', (msg) => {
        if (msg.type === 'done') {
          results.set(msg.comboKey, msg.result);
          done++;
          if (done === combos.length) {
            if (!finished) {
              finished = true;
              cleanup();
              resolve(combos.map((c) => results.get(c.key)));
            }
          } else {
            dispatch(worker);
          }
        }
      });
      worker.on('error', (err) => {
        if (!finished) {
          finished = true;
          cleanup();
          reject(err);
        }
      });
      dispatch(worker);
    }
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const resolved = resolveConfig(opts);
  const combos = buildCombos(opts);
  const results = await runPool(combos, opts, resolved);
  results.sort((a, b) => {
    const mo = (a.mode === 'one' ? 0 : 1) - (b.mode === 'one' ? 0 : 1);
    if (mo) return mo;
    if (a.n !== b.n) return a.n - b.n;
    return CONDITION_ORDER[a.condition] - CONDITION_ORDER[b.condition];
  });
  const report = aggregate(results, opts, resolved);
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}

if (!isMainThread) {
  const rosterCache = new Map();
  parentPort.on('message', (msg) => {
    if (msg.type === 'task') {
      try {
        const result = runCombo(
          msg.combo,
          msg.games,
          msg.seed,
          msg.cards,
          rosterCache,
        );
        parentPort.postMessage({
          type: 'done',
          comboKey: msg.combo.key,
          result,
        });
      } catch (err) {
        parentPort.postMessage({ type: 'error', error: String(err && err.stack) });
        throw err;
      }
    }
  });
} else {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
