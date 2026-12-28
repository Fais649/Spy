// Spy cards balance simulation — pure rules, scoring, voting model, and all tunable numbers.
//
// FORMULAS (all in one place; numbers in NUMBERS below)
// ----------------------------------------------------------------------------
// Skills: every roster has two skills per player in [SKILL_MIN, SKILL_MAX]:
//   g = guessing skill (spotting the AI), w = writing-like-AI skill.
//   The same roster (fixed by n, independent of run seed) is used for every game so
//   "same skill without it" comparisons are exact.
//
// Weight of a human answer i in a voter's fallback:
//   weight(i) = 1 + WRITE_WEIGHT_K * w_i
//
// Pickable answers for a voter v: every answer except v's own human answer.
//   In mode 'one' (real Scoring ruleset 'one'): answers = N-1 humans + AI = N;
//     only the asker votes, so N pickable answers.
//   In mode 'auto' (real Scoring ruleset 'auto'): answers = N humans + AI = N+1;
//     every player votes, excluding own answer, so N pickable answers.
//   Let M = number of pickable answers (after Peek removes a known-human answer).
//
// Base chance to spot the AI (g in [0,1], chance level 1/M):
//   P_AI(g, M) = 1/M + g * (1 - 1/M)
//   P(human i) = (1 - P_AI) * weight(i) / sum(weight)          (no cards)
//
// Peek: voter removes the peeked player's human answer from their candidate set
//   (they know it is human), reducing M by 1. Peeking a disguised player reveals
//   no human answer and no slot/author, so the identical AI-text copies stay as
//   they are (no removal from the group).
//
// Disguise: a disguised player's answer is the AI's text word for word. Let
//   C = 1 + number of disguised players be the identical AI-text copies. A voter
//   knows the AI is one of the pickable copies in that group:
//   K = pickable AI-text copies (excludes voter's own answer);
//   P_AI(g, K) = 1/K + g * (1 - 1/K); every other copy in K gets the rest equally.
//   A disguised voter therefore knows their own text is the AI's and only has
//   the other copies in the group to consider (K = C - 1; with one disguise K=1).
//
// Gag: a gagged answer looks human. Its human weight is multiplied by
//   GAG_WEIGHT_MULT; pseudo-probabilities AI = P_AI, human_i = (1-P_AI)*share_i
//   are renormalised after the scaling, so a Gag lowers the chance that voters
//   take that answer for the AI and raises the AI/other-human share.
//   Disguise overrides Gag (the answer stays the AI's text), as in the mockup.
//
// Second guess: after first votes, each voter who played it looks at the tally
//   of every OTHER voter's first vote (own answer ignored), takes the most-voted
//   answer (ties by shuffled slot order), and switches if it differs and had >0 votes.
//
// Scoring (real app/Game/Scoring.php base, plus mockup card rules):
//   - voter picks AI: +1 to voter (Double: +2 total = +1 extra)
//   - voter picks human answer: +1 to that answer's writer; Swap exchanges
//     writers' names before Frame; Frame redirects votes on the target's answer
//     to the framer; if the final scorer is the voter, no point is given (mockup
//     + real self-vote rule). Double wrong: voter -1 (author still +1).
//   - totals are clamped to >= 0 after the round (mockup rule for Double loss).
//   - game ends when max total >= target; all players tied at highest win (Scoring::winners).
//     Default target 10 with cards on, 5 with cards off (Scoring::DEFAULT_TARGET = 5).
//
// Energy: round r gives min(energyStart + (r-1)*energyStep, energyMax), refilled each
// round; default 2,3,4,5,5 (option energyStart=1 gives 1,2,3,4,5). Hand limit
// HAND_LIMIT = 4. One card drawn per round; from round 2, players at the lowest total
// (and not when everyone is level) draw 2 candidates and keep 1.
// Rule switches: see DEFAULT_RULE_OPTIONS (energy, targets, max cost, passive
// Shield/Mirror, Disguise min players/once per table, cards in 'one').
// Draw weights: common = COMMON_WEIGHT, rare = RARE_WEIGHT (mockup: 3 vs 1).
// Start with START_HAND random cards (mockup bots start with two).

export const AI = -1;

export const NUMBERS = {
  TARGET: 5, // Scoring::DEFAULT_TARGET
  ENERGY_START: 1,
  ENERGY_STEP: 1,
  MAX_ENERGY: 5,
  HAND_LIMIT: 4,
  START_HAND: 2, // assumption from mockup bot starting hands
  COMMON_WEIGHT: 3,
  RARE_WEIGHT: 1,
  WRITE_WEIGHT_K: 2, // human weight = 1 + K * writeSkill
  GAG_WEIGHT_MULT: 0.2, // gagged answer perceived AI-likeness weight factor
  SKILL_MIN: 0.1,
  SKILL_MAX: 0.9,
  // Sensible-strategy estimates (points-equivalent value of a play)
  SHIELD_VALUE: 0.2,
  MIRROR_VALUE: 0.45,
  PICKPOCKET_VALUE: 0.3,
  ASKER_THREAT_FACTOR: 0.25, // asker in 'one' can only be pickpocketed
  TIE_EPS: 1e-12,
  MAX_ROUNDS: 500,
};

// The original given costs/rarities (HANDOVER / mockup), used as the baseline
// for the rule-option comparison. DEFAULT_CARDS below is the balanced set.
export const GIVEN_CARDS = {
  peek: { cost: 1, rare: false },
  second: { cost: 1, rare: false },
  shield: { cost: 1, rare: false },
  double: { cost: 2, rare: false },
  gag: { cost: 2, rare: true },
  pickpocket: { cost: 2, rare: true },
  swap: { cost: 3, rare: true },
  mirror: { cost: 3, rare: true },
  disguise: { cost: 4, rare: false },
  frame: { cost: 4, rare: true },
};

// Starting costs with Peek changed to cost 2 rare (the one change made by the
// decided-rules pass; Double and Disguise remain at starting values).
export const GIVEN_PEEK_RARE_CARDS = {
  ...GIVEN_CARDS,
  peek: { cost: 2, rare: true },
};

// Rule switches (all values overridable from JSON/CLI). Defaults = DECIDED.md.
export const DEFAULT_RULE_OPTIONS = {
  energyStart: 2,
  energyStep: 1,
  energyMax: NUMBERS.MAX_ENERGY,
  targetCards: 10, // points to win with cards on
  targetNoCards: 5, // points to win with cards off
  maxCardCost: null, // e.g. 3 for "no card costs more than 3"
  passiveDefense: true, // Shield/Mirror stay in hand and trigger automatically
  disguiseMinPlayers: 4, // Disguise allowed from this table size
  disguiseOncePerRound: true, // only first Disguise in seat order acts per round
  disguiseNoOwnVotePoint: false, // a disguised player scores nothing from their own vote
  disguiseLastKeepsOwnPoint: false, // ...unless that disguised player is last at round start
  cardsInOne: false, // cards are off in ruleset 'one'
  excludeCards: [],
  gagWordsLimitOn: 5, // Gag words with word limit on (metadata; looks-human model fixed)
  gagWordsLimitOff: 3, // Gag words with word limit off
  swapPreview: true, // Swap preview yes/no (metadata; votes see no names in this model)
  // Comeback switches (part A; default off except the planned last-place draw):
  lastPlaceDraw2: true, // last place (alone/shared, not all level) draws 2 keeps 1
  lastEnergyBonus: false, // last place gets +1 energy each round
  lastEnergyBonusCap: true, // +1 energy stops at energyMax ("at most 5")
  lastThirdBonus: false, // last place right guess counts extra once leader threshold reached
  lastThirdThresholdNum: 2, // active when leader * den >= target * num
  lastThirdThresholdDen: 3,
  lastThirdBonusExtra: 1, // extra points for a last-place right guess (0=1pt, 1=2pts, 2=3pts)
  skillMin: NUMBERS.SKILL_MIN,
  skillMax: NUMBERS.SKILL_MAX,
  equalSkills: false, // all players set to the midpoint of skillMin/skillMax
};

// Pre-DECIDED rules, kept for reproducing the older RESULTS sections.
export const LEGACY_RULE_OPTIONS = {
  ...DEFAULT_RULE_OPTIONS,
  energyStart: 1,
  targetCards: 5,
  targetNoCards: 5,
  passiveDefense: false,
  disguiseMinPlayers: 3,
  disguiseOncePerRound: false,
  cardsInOne: true,
  swapPreview: false,
};

// Scoring::effectiveRuleset: 'all' needs 3+ players; with 2 it falls back to
// 'one' (where cards are off unless cardsInOne is enabled).
export function effectiveRuleset(mode, n) {
  return mode === 'all' && n < 3 ? 'one' : mode;
}

export function cardsOnFor(mode, n, condition, rules = DEFAULT_RULE_OPTIONS) {
  return (
    condition !== 'none' &&
    !(effectiveRuleset(mode, n) === 'one' && !rules.cardsInOne)
  );
}

export const ALL_CARDS = [
  'peek',
  'second',
  'shield',
  'double',
  'gag',
  'pickpocket',
  'swap',
  'mirror',
  'disguise',
  'frame',
];

// Balanced costs and rarities for the decided rules (see RESULTS.md §0 "Decided rules").
// Common draw weight 3, rare 1. Starting values (before tuning) were:
//   peek 1, second 1, shield 1, double 2, gag 2, pickpocket 2, swap 3, mirror 3,
//   disguise 4, frame 4; rare: gag, pickpocket, swap, mirror, frame.
export const DEFAULT_CARDS = {
  peek: { cost: 2, rare: true },
  second: { cost: 2, rare: false },
  shield: { cost: 1, rare: true },
  double: { cost: 3, rare: false },
  gag: { cost: 2, rare: true },
  pickpocket: { cost: 2, rare: true },
  swap: { cost: 2, rare: true },
  mirror: { cost: 2, rare: true },
  disguise: { cost: 3, rare: true },
  frame: { cost: 2, rare: true },
};

// The pre-DECIDED balanced set from the first report (§1-5).
export const PRE_DECIDED_CARDS = {
  ...DEFAULT_CARDS,
  peek: { cost: 2, rare: false },
};

// Fixed order in which cards act (mockup ORDER).
export const CARD_ORDER = [
  'mirror',
  'shield',
  'peek',
  'gag',
  'disguise',
  'swap',
  'frame',
  'second',
  'double',
  'pickpocket',
];

export const ORDER_INDEX = Object.fromEntries(CARD_ORDER.map((c, i) => [c, i]));
export const ATTACKS = new Set(['gag', 'pickpocket', 'swap', 'frame']);

// ---------- deterministic RNG ----------
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(...parts) {
  let h = 0x811c9dc5;
  for (const p of parts) {
    let x = (Number.isInteger(p) ? p : hashString(String(p))) >>> 0;
    h ^= x + 0x9e3779b9 + (h << 6) + (h >>> 2);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
  }
  return h >>> 0;
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const MODE_ORDER = { one: 0, auto: 1, all: 2 };

export function gameSeedFor(seed, n, mode, conditionIndex, gameIndex) {
  return hashSeed(seed, n, MODE_ORDER[mode], conditionIndex, gameIndex);
}

export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- fixed skill rosters ----------
export function rosterFor(n, rules = {}) {
  const min = rules.skillMin ?? NUMBERS.SKILL_MIN;
  const max = rules.skillMax ?? NUMBERS.SKILL_MAX;
  const equal = !!rules.equalSkills;
  const mid = (min + max) / 2;
  const gs = [];
  for (let i = 0; i < n; i++) {
    gs.push(equal ? mid : min + ((max - min) * i) / (n - 1));
  }
  const fullRange =
    Math.abs(min - NUMBERS.SKILL_MIN) < 1e-9 &&
    Math.abs(max - NUMBERS.SKILL_MAX) < 1e-9;
  const seed = equal
    ? hashSeed(0x51ee7, n, 1)
    : fullRange
      ? hashSeed(0x51ee7, n)
      : hashSeed(0x51ee7, n, Math.round(min * 1000), Math.round(max * 1000));
  const rng = makeRng(seed);
  const perm = shuffle([...Array(n).keys()], rng);
  const ws = perm.map((idx) =>
    equal ? mid : min + ((max - min) * idx) / (n - 1),
  );
  return gs.map((g, i) => ({ id: i, g, w: ws[i] }));
}

export function bestGuesserOf(roster) {
  let best = 0;
  for (let i = 1; i < roster.length; i++) {
    if (roster[i].g > roster[best].g) best = i;
  }
  return best;
}

export function energyOf(round, rules = DEFAULT_RULE_OPTIONS) {
  const start = rules.energyStart ?? NUMBERS.ENERGY_START;
  const step = rules.energyStep ?? NUMBERS.ENERGY_STEP;
  const max = rules.energyMax ?? NUMBERS.MAX_ENERGY;
  return Math.min(start + (round - 1) * step, max);
}

export function cardDrawWeight(card, cards) {
  return cards[card].rare ? NUMBERS.RARE_WEIGHT : NUMBERS.COMMON_WEIGHT;
}

export function makeDrawPool(cards, excludeCards = []) {
  const excluded =
    excludeCards instanceof Set ? excludeCards : new Set(excludeCards || []);
  const pool = [];
  for (const c of ALL_CARDS) {
    if (excluded.has(c)) continue;
    const w = cardDrawWeight(c, cards);
    for (let i = 0; i < w; i++) pool.push(c);
  }
  return pool;
}

export function drawCard(rng, pool) {
  return pool[Math.floor(rng() * pool.length)];
}

export function answerWeight(w) {
  return 1 + NUMBERS.WRITE_WEIGHT_K * w;
}

// ---------- pure card legality ----------
// state: { n, mode, askerId, answerers, energyLeft, playedTargets:Set,
//          playedSelf:Set, lastHit:Set, cards }
// Returns { ok, targets } where targets is [null] for untargeted cards.
export function legalPlays(card, playerId, state) {
  const rules = state.rules || DEFAULT_RULE_OPTIONS;
  const c = state.cards[card];
  if (!c || c.cost > state.energyLeft) return { ok: false, targets: [] };
  if (rules.excludeCards) {
    const excluded = rules.excludeCards;
    if (excluded instanceof Set ? excluded.has(card) : excluded.includes(card)) {
      return { ok: false, targets: [] };
    }
  }
  if (
    rules.passiveDefense &&
    (card === 'shield' || card === 'mirror')
  ) {
    return { ok: false, targets: [] };
  }
  if (card === 'disguise' && state.n < rules.disguiseMinPlayers) {
    return { ok: false, targets: [] };
  }
  if (
    (card === 'disguise' || card === 'peek' || card === 'swap') &&
    playerId === state.askerId
  ) {
    return { ok: false, targets: [] };
  }
  if (
    (card === 'disguise' || card === 'peek') &&
    state.playedSelf.has(card)
  ) {
    return { ok: false, targets: [] };
  }
  if (card === 'peek') {
    const targets = state.answerers.filter((a) => a !== playerId);
    return { ok: targets.length > 0, targets };
  }
  if (ATTACKS.has(card)) {
    let cands = [];
    for (let p = 0; p < state.n; p++) {
      if (p === playerId) continue;
      if (card !== 'pickpocket' && p === state.askerId) continue;
      if (p === state.askerId && card === 'pickpocket') {
        // asker may be pickpocketed
      }
      cands.push(p);
    }
    cands = cands.filter(
      (t) => !state.lastHit.has(t) && !state.playedTargets.has(t),
    );
    return { ok: cands.length > 0, targets: cands };
  }
  // shield, mirror, double, second
  return { ok: true, targets: [null] };
}

// ---------- card resolution (mockup resolve, pure) ----------
// opts: { passiveDefense, hands, energyRemaining, cards } for Shield/Mirror from hand.
// When passiveDefense is true, Shield/Mirror are consumed from hands and their cost
// is paid from energyRemaining when they trigger; Mirror triggers before Shield.
export function resolveRound(plays, n, seatOrder, opts = {}) {
  const seatIndex = new Array(n);
  seatOrder.forEach((id, i) => {
    seatIndex[id] = i;
  });
  const sorted = plays
    .map((p, i) => ({
      ...p,
      i,
      status: 'ok',
      final: p.target ?? null,
      bouncer: null,
    }))
    .sort(
      (a, b) =>
        ORDER_INDEX[a.card] - ORDER_INDEX[b.card] ||
        seatIndex[a.by] - seatIndex[b.by] ||
        a.i - b.i,
    );

  const out = {
    plays: sorted,
    gagged: new Set(),
    disguised: new Set(),
    doubles: new Set(),
    seconds: new Set(),
    names: Array.from({ length: n }, (_, i) => i),
    framedBy: new Array(n).fill(AI),
    passiveTriggers: [],
  };

  const passive = !!opts.passiveDefense;
  const hands = opts.hands;
  const energyRemaining = opts.energyRemaining;
  const cards = opts.cards;

  const hasCard = (pid, card) =>
    !!hands && Array.isArray(hands[pid]) && hands[pid].includes(card);
  const takeCard = (pid, card) => {
    const h = hands[pid];
    const idx = h.indexOf(card);
    if (idx >= 0) h.splice(idx, 1);
  };
  const canTrigger = (pid, card) =>
    hasCard(pid, card) &&
    energyRemaining &&
    energyRemaining[pid] >= cards[card].cost;

  const mirrors = new Array(n).fill(0);
  const shields = new Array(n).fill(0);
  if (!passive) {
    for (const p of sorted) {
      if (p.card === 'mirror') mirrors[p.by]++;
      else if (p.card === 'shield') shields[p.by]++;
    }
  }

  const usedBy = new Map();
  const trigger = (pid, card, onPlay) => {
    takeCard(pid, card);
    energyRemaining[pid] -= cards[card].cost;
    out.passiveTriggers.push({ by: pid, card, onPlay });
    if (!usedBy.has(pid)) usedBy.set(pid, []);
    usedBy.get(pid).push([card, onPlay]);
  };

  for (const p of sorted) {
    if (!ATTACKS.has(p.card)) continue;
    const t = p.target;
    if (passive) {
      if (canTrigger(t, 'mirror')) {
        trigger(t, 'mirror', p);
        p.status = 'bounced';
        p.final = p.by;
        p.bouncer = t;
        if (p.status === 'bounced' && canTrigger(p.by, 'shield')) {
          trigger(p.by, 'shield', p);
          p.status = 'bounced-stopped';
        }
      } else if (canTrigger(t, 'shield')) {
        trigger(t, 'shield', p);
        p.status = 'stopped';
      } else {
        p.final = t;
      }
      continue;
    }
    if (mirrors[t] > 0) {
      mirrors[t]--;
      p.status = 'bounced';
      p.final = p.by;
      p.bouncer = t;
      if (!usedBy.has(t)) usedBy.set(t, []);
      usedBy.get(t).push(['mirror', p]);
      if (shields[p.by] > 0) {
        shields[p.by]--;
        p.status = 'bounced-stopped';
        if (!usedBy.has(p.by)) usedBy.set(p.by, []);
        usedBy.get(p.by).push(['shield', p]);
      }
    } else if (shields[t] > 0) {
      shields[t]--;
      p.status = 'stopped';
      if (!usedBy.has(t)) usedBy.set(t, []);
      usedBy.get(t).push(['shield', p]);
    } else {
      p.final = t;
    }
  }

  for (const p of sorted) {
    if (p.card === 'disguise') out.disguised.add(p.by);
    if (
      p.card === 'gag' &&
      p.status !== 'stopped' &&
      p.status !== 'bounced-stopped'
    ) {
      out.gagged.add(p.final);
    }
    if (p.card === 'double') out.doubles.add(p.by);
    if (p.card === 'second') out.seconds.add(p.by);
  }

  // Swap: names exchange; one Swap per player per round, later fizzles.
  const inSwap = new Set();
  for (const p of sorted) {
    if (p.card !== 'swap') continue;
    if (p.status === 'stopped' || p.status === 'bounced-stopped') continue;
    const a = p.by;
    const b = p.status === 'bounced' ? p.bouncer : p.target;
    if (inSwap.has(a) || inSwap.has(b)) {
      p.status = 'fizzled';
      continue;
    }
    inSwap.add(a);
    inSwap.add(b);
    out.names[a] = b;
    out.names[b] = a;
  }

  // Frame: one framer per victim (after Swap names are irrelevant here: mockup
  // keys framedBy by the original victim/name; see scoreRound for named lookup).
  for (const p of sorted) {
    if (p.card !== 'frame') continue;
    if (p.status === 'stopped' || p.status === 'bounced-stopped') continue;
    const framer = p.status === 'bounced' ? p.bouncer : p.by;
    const victim = p.status === 'bounced' ? p.by : p.target;
    if (out.framedBy[victim] !== AI) {
      p.status = 'fizzled';
      continue;
    }
    out.framedBy[victim] = framer;
  }

  out.mirrorsLeft = mirrors;
  out.shieldsLeft = shields;
  out.usedBy = usedBy;
  return out;
}

// ---------- voting model ----------
export function spotProbability(g, M) {
  if (M <= 1) return 1;
  return 1 / M + g * (1 - 1 / M);
}

// ctx: { n, roster, answerers, disguised:Set, gagged:Set, peekByVoter:Map|null,
//        voterId }
export function distributionFor(ctx, voterId) {
  const dist = new Map();
  const g = ctx.roster[voterId].g;
  let pickable = [AI, ...ctx.answerers];
  if (ctx.answerers.includes(voterId)) {
    pickable = pickable.filter((a) => a !== voterId);
  }
  const peeked = ctx.peekByVoter ? ctx.peekByVoter.get(voterId) : null;
  if (
    peeked !== null &&
    peeked !== undefined &&
    !ctx.disguised.has(peeked)
  ) {
    pickable = pickable.filter((a) => a !== peeked);
  }

  if (ctx.disguised.size > 0) {
    const group = pickable.filter((a) => a === AI || ctx.disguised.has(a));
    const K = group.length;
    if (K === 0) return dist;
    const pAI = spotProbability(g, K);
    dist.set(AI, pAI);
    if (K > 1) {
      const each = (1 - pAI) / (K - 1);
      for (const a of group) {
        if (a !== AI) dist.set(a, each);
      }
    }
    return dist;
  }

  const M = pickable.length;
  const pAI = spotProbability(g, M);
  const humans = pickable.filter((a) => a !== AI);
  if (humans.length === 0) {
    dist.set(AI, 1);
    return dist;
  }
  let sumRaw = 0;
  const raw = new Map();
  for (const a of humans) {
    const r = answerWeight(ctx.roster[a].w);
    raw.set(a, r);
    sumRaw += r;
  }
  let sumPerceived = 0;
  const perceived = new Map();
  for (const a of humans) {
    const factor = ctx.gagged.has(a) ? NUMBERS.GAG_WEIGHT_MULT : 1;
    const share = (raw.get(a) / sumRaw) * factor;
    perceived.set(a, share);
    sumPerceived += share;
  }
  const total = pAI + (1 - pAI) * sumPerceived;
  dist.set(AI, pAI / total);
  for (const a of humans) {
    dist.set(a, ((1 - pAI) * perceived.get(a)) / total);
  }
  return dist;
}

export function sampleFromDist(dist, slots, u) {
  let acc = 0;
  let last = null;
  for (const a of slots) {
    if (!dist.has(a)) continue;
    last = a;
    acc += dist.get(a);
    if (u < acc) return a;
  }
  return last;
}

// Returns votes array length n (-2 for non-voters) and u values per voter.
export function drawFirstVotes(ctx, voters, slots, rng) {
  const votes = new Array(ctx.n).fill(-2);
  const uByVoter = new Array(ctx.n);
  for (const v of voters) {
    const dist = distributionFor(ctx, v);
    const u = rng();
    uByVoter[v] = u;
    votes[v] = sampleFromDist(dist, slots, u);
  }
  return { votes, uByVoter };
}

// Second guess: each second-guesser sees OTHER voters' first votes, switches to
// the most-voted answer (excluding own answer; ties by slot order; only if count > 0).
export function applySecondGuesses(votes, seconds, voters, slots, n) {
  const first = votes.slice();
  const out = votes.slice();
  if (seconds.size === 0) return out;
  const slotIndex = new Map();
  slots.forEach((a, i) => slotIndex.set(a, i));
  for (const v of voters) {
    if (!seconds.has(v)) continue;
    const counts = new Map();
    for (const a of slots) counts.set(a, 0);
    for (const u of voters) {
      if (u === v) continue;
      const a = first[u];
      if (a !== -2) counts.set(a, (counts.get(a) || 0) + 1);
    }
    // Exclude voter's own answer
    let best = null;
    let bestCount = 0;
    for (const a of slots) {
      if (a === v) continue;
      const cnt = counts.get(a) || 0;
      if (cnt > bestCount) {
        bestCount = cnt;
        best = a;
      }
    }
    if (best !== null && bestCount > 0 && best !== out[v]) out[v] = best;
  }
  return out;
}

// ---------- scoring (real Scoring.php + mockup card rules) ----------
// effects may be the resolveRound output; votes is array length n (-2 = no vote).
export function scoreRound({
  n,
  players,
  votes,
  effects,
  lastThirdVoters = null,
  lastThirdBonusExtra = 1,
  disguiseNoOwnVotePoint = false,
  disguiseLastKeepsOwnPoint = false,
  lastPlayers = null,
}) {
  const points = new Array(n).fill(0);
  const moved = { double: 0, frame: 0, swap: 0, disguise: 0 };
  let found = 0;
  const names = effects ? effects.names : null;
  const framedBy = effects ? effects.framedBy : null;
  const doubles = effects ? effects.doubles : null;
  const disguised = effects ? effects.disguised : null;
  for (const v of players) {
    const ans = votes[v];
    if (ans === -2 || ans === undefined) continue;
    const dbl = doubles ? doubles.has(v) : false;
    if (ans === AI) {
      found++;
      const disguisedNoPoint =
        disguiseNoOwnVotePoint &&
        disguised &&
        disguised.has(v) &&
        !(disguiseLastKeepsOwnPoint && lastPlayers && lastPlayers.has(v));
      if (disguisedNoPoint) {
        continue;
      }
      points[v] += 1;
      if (dbl) {
        points[v] += 1;
        moved.double += 1;
      }
      if (lastThirdVoters && lastThirdVoters.has(v)) {
        points[v] += lastThirdBonusExtra; // last-place right guess bonus (default +1 => 2 pts)
      }
      continue;
    }
    if (dbl) {
      points[v] -= 1;
      moved.double -= 1;
    }
    const named = names ? names[ans] : ans;
    const recipient = framedBy && framedBy[named] !== AI ? framedBy[named] : named;
    if (recipient === v) continue; // no point from own vote (mockup/real self rule)
    points[recipient] += 1;
    if (named !== ans) moved.swap += 1;
    if (recipient !== named) moved.frame += 1;
    if (disguised && disguised.has(ans)) moved.disguise += 1;
  }
  return { points, moved, found };
}

export function emptyEffects(n) {
  return {
    plays: [],
    gagged: new Set(),
    disguised: new Set(),
    doubles: new Set(),
    seconds: new Set(),
    names: Array.from({ length: n }, (_, i) => i),
    framedBy: new Array(n).fill(AI),
  };
}

// Real Scoring::winners
export function winnersOf(totals, target = NUMBERS.TARGET) {
  let best = -Infinity;
  for (let i = 0; i < totals.length; i++) {
    if (totals[i] > best) best = totals[i];
  }
  if (totals.length === 0 || best < target) return [];
  const winners = [];
  for (let i = 0; i < totals.length; i++) {
    if (totals[i] === best) winners.push(i);
  }
  winners.sort((a, b) => a - b);
  return winners;
}
