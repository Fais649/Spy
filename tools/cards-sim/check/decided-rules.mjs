#!/usr/bin/env node
// Check a cards-sim directory against DECIDED.md, the real scoring (Scoring.php
// effectiveRuleset / rulesets), and the previously found Peek+Disguise bug.
//
// Usage: node tools/cards-sim/check/decided-rules.mjs [path-to-tools/cards-sim]
// Default path: the directory next to this check/ folder.
// Exits 0 when every check passes, 1 if any check fails (prints each result).

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const simDir = path.resolve(process.argv[2] || path.join(here, '..'));
const simPath = path.join(simDir, 'cards-sim.mjs');
const rulesSource = readFileSync(path.join(simDir, 'rules.mjs'), 'utf8');
const simSource = readFileSync(simPath, 'utf8');
const rules = await import(pathToFileURL(path.join(simDir, 'rules.mjs')));
const { AI, DEFAULT_CARDS, DEFAULT_RULE_OPTIONS, legalPlays, resolveRound, rosterFor, distributionFor, spotProbability } = rules;

if (!DEFAULT_RULE_OPTIONS) {
  console.error('No DEFAULT_RULE_OPTIONS in ' + simDir + ' (pre-DECIDED simulator?)');
  process.exit(2);
}

const failures = [];
function record(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures.push(label);
}

function run(args) {
  const out = execFileSync(process.execPath, [simPath, '--workers=1', ...args], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return JSON.parse(out);
}

function withoutMetaRules(rep) {
  return JSON.stringify({ combos: rep.combos, cards: rep.cards });
}

const tmp = mkdtempSync(path.join(tmpdir(), 'cards-decided-check-'));
function overrideFile(name, rulesOverride) {
  const p = path.join(tmp, name);
  writeFileSync(p, JSON.stringify({ rules: rulesOverride }));
  return p;
}

try {
  console.log('Simulator:', simDir);

  // ---- DECIDED #1: cards-on target 10, cards-off target 5, energy 2,3,4,5,5 ----
  record(
    'DECIDED #1 defaults: targetCards=10, targetNoCards=5, energyStart=2',
    DEFAULT_RULE_OPTIONS.targetCards === 10 &&
      DEFAULT_RULE_OPTIONS.targetNoCards === 5 &&
      DEFAULT_RULE_OPTIONS.energyStart === 2 &&
      DEFAULT_RULE_OPTIONS.energyMax === 5,
  );
  const e = [1, 2, 3, 4, 5, 6].map((r) => rules.energyOf(r, DEFAULT_RULE_OPTIONS));
  record('DECIDED #1 energy 2,3,4,5,5', JSON.stringify(e) === JSON.stringify([2, 3, 4, 5, 5, 5]), JSON.stringify(e));

  // ---- DECIDED #2: Disguise min 4 players, once per round table ----
  const st = (n, over = {}) => ({
    n,
    mode: 'auto',
    askerId: null,
    answerers: [...Array(n).keys()],
    energyLeft: 5,
    playedTargets: new Set(),
    playedSelf: new Set(),
    lastHit: new Set(),
    cards: DEFAULT_CARDS,
    rules: DEFAULT_RULE_OPTIONS,
    ...over,
  });
  record(
    'DECIDED #2 Disguise playable only from 4 players',
    legalPlays('disguise', 1, st(3)).ok === false && legalPlays('disguise', 1, st(4)).ok === true,
  );
  record(
    'DECIDED #2 once-per-round switch exists and is used in simulateGame',
    DEFAULT_RULE_OPTIONS.disguiseOncePerRound === true &&
      simSource.includes('rules.disguiseOncePerRound') &&
      simSource.includes('usedDisguise'),
  );

  // ---- DECIDED #3: Gag word-count rule ----
  const countGagUse = (src) => (src.match(/gagWordsLimit(On|Off)/g) || []).length;
  const gagInSim = countGagUse(simSource);
  const gagInRules = countGagUse(rulesSource);
  const baseSmall = run(['--games=120', '--players=3,4', '--modes=auto,all', '--conditions=sensible']);
  const gagOverride = run([
    '--games=120',
    '--players=3,4',
    '--modes=auto,all',
    '--conditions=sensible',
    '--override-file=' + overrideFile('gag.json', { gagWordsLimitOn: 99, gagWordsLimitOff: 99 }),
  ]);
  record(
    'DECIDED #3 Gag 5 words (limit on) / at most 3 (off) affects the model',
    withoutMetaRules(baseSmall) !== withoutMetaRules(gagOverride),
    `gagWordsLimit occurrence in cards-sim=${gagInSim}, rules=${gagInRules}; changing 5/3 to 99/99 leaves all combos+cards identical`,
  );

  // ---- DECIDED #5: Swap preview ----
  const swapInSim = (simSource.match(/swapPreview/g) || []).length;
  const swapOverride = run([
    '--games=120',
    '--players=3,4',
    '--modes=auto,all',
    '--conditions=sensible',
    '--override-file=' + overrideFile('swap.json', { swapPreview: false }),
  ]);
  record(
    'DECIDED #5 Swap preview affects the model (and needs an already-written answer)',
    withoutMetaRules(baseSmall) !== withoutMetaRules(swapOverride),
    `swapPreview occurrence in cards-sim=${swapInSim}; changing true/false leaves all combos+cards identical; no answer-timing gate`,
  );

  // ---- DECIDED #4: passive Shield/Mirror from hand ----
  const passiveLegalBlocked =
    legalPlays('shield', 1, st(4)).ok === false &&
    legalPlays('mirror', 1, st(4)).ok === false &&
    legalPlays('shield', 1, st(4, { rules: { ...DEFAULT_RULE_OPTIONS, passiveDefense: false } })).ok === true;
  record('DECIDED #4 passive switch blocks active Shield/Mirror, false allows them', passiveLegalBlocked);

  // Mirror before Shield, energy paid then, used up, dirty trick after bounce
  let hands = [[], ['mirror', 'shield'], [], []];
  let en = [0, 3, 0, 0];
  let eff = resolveRound(
    [
      { by: 0, card: 'gag', target: 1 },
      { by: 2, card: 'frame', target: 1 },
    ],
    4,
    [0, 1, 2, 3],
    { passiveDefense: true, hands, energyRemaining: en, cards: DEFAULT_CARDS },
  );
  const p4a =
    eff.plays[0].status === 'bounced' &&
    eff.plays[1].status === 'stopped' &&
    eff.passiveTriggers.map((t) => t.card).join(',') === 'mirror,shield' &&
    hands[1].length === 0 &&
    en[1] === 0 &&
    eff.framedBy[1] === AI;
  record('DECIDED #4 Mirror before Shield, costs paid and cards used up', p4a);

  hands = [[], ['mirror'], [], []];
  en = [0, 1, 0, 0];
  eff = resolveRound(
    [{ by: 0, card: 'gag', target: 1 }],
    4,
    [0, 1, 2, 3],
    { passiveDefense: true, hands, energyRemaining: en, cards: DEFAULT_CARDS },
  );
  record(
    'DECIDED #4 not enough energy: Shield/Mirror does not work and stays in hand',
    eff.plays[0].status === 'ok' && hands[1][0] === 'mirror' && en[1] === 1,
  );

  hands = [['shield'], ['mirror'], [], []];
  en = [1, 2, 0, 0];
  eff = resolveRound(
    [{ by: 0, card: 'gag', target: 1 }],
    4,
    [0, 1, 2, 3],
    { passiveDefense: true, hands, energyRemaining: en, cards: DEFAULT_CARDS },
  );
  record(
    'DECIDED #4 bounced attack stopped by attacker Shield, never bounces again',
    eff.plays[0].status === 'bounced-stopped' && hands[0].length === 0 && hands[1].length === 0 && en[0] === 0 && en[1] === 0,
  );

  // Passive triggers are uses of the card (DECIDED #4: they work by themselves, used up).
  // f326666 increments cardPassiveTriggers but does not mark usedMatrix, so the
  // card's usedGames/winDelta stay 0/null while triggers happen.
  const acct = run(['--games=120', '--players=3,4', '--modes=auto,all', '--conditions=none,sensible']);
  for (const mode of ['auto', 'all']) {
    for (const card of ['shield', 'mirror']) {
      const row = acct.cards[`${mode}|sensible`].cards.find((c) => c.card === card);
      record(
        `passive-trigger accounting: ${mode} ${card} triggers count as card uses (usedGames/winDelta)`,
        row.passiveTriggersPerGame > 0 && row.usedGames > 0 && row.winDelta !== null,
        `triggers/game=${row.passiveTriggersPerGame.toFixed(3)}, usedGames=${row.usedGames}, winDelta=${row.winDelta}`,
      );
    }
  }

  // ---- DECIDED #6: cards off in one, and switch works ----
  const oneOff = run(['--games=80', '--players=3,4', '--modes=one', '--conditions=sensible']);
  const oneOn = run(['--games=80', '--players=3,4', '--modes=one', '--conditions=sensible', '--cards-in-one=true']);
  const oneOffPlays = oneOff.cards['one|sensible'].avgPlaysPerCardPerGame;
  const oneOffHeld = oneOff.cards['one|sensible'].cards.reduce((s, c) => s + c.heldRate, 0);
  record(
    'DECIDED #6 cards off in one by default',
    oneOffPlays === 0 && oneOffHeld === 0,
    `plays/card/game=${oneOffPlays}, held sum=${oneOffHeld}`,
  );
  record(
    'DECIDED #6 cards-in-one=false/true switch works',
    oneOn.cards['one|sensible'].avgPlaysPerCardPerGame > 0,
    `plays/card/game off=${oneOffPlays} on=${oneOn.cards['one|sensible'].avgPlaysPerCardPerGame}`,
  );
  const defModes = run(['--games=1', '--players=3', '--conditions=sensible']);
  record('default modes are auto and all (no cards in one)', JSON.stringify(defModes.meta.modes) === JSON.stringify(['auto', 'all']), JSON.stringify(defModes.meta.modes));

  // ---- real scoring: all mode voting counts; all <3 falls back to one ----
  const roster = rosterFor(4, DEFAULT_RULE_OPTIONS);
  const allCtx = { n: 4, roster, answerers: [1, 2, 3], disguised: new Set(), gagged: new Set(), peekByVoter: new Map() };
  const askerDist = distributionFor(allCtx, 0);
  const answererDist = distributionFor(allCtx, 1);
  const allVoteOk =
    Math.abs(askerDist.get(AI) - spotProbability(roster[0].g, 4)) < 1e-12 &&
    Math.abs(answererDist.get(AI) - spotProbability(roster[1].g, 3)) < 1e-12 &&
    answererDist.has(1) === false;
  record('real all: asker picks among N, each answerer among N-1', allVoteOk);

  const autoAll = run(['--games=120', '--players=3,4', '--modes=auto,all', '--conditions=none']);
  const ca = autoAll.combos.find((c) => c.key === 'auto|3|none');
  const cb = autoAll.combos.find((c) => c.key === 'all|3|none');
  record(
    'real all differs from auto with cards off',
    ca.roundsMean !== cb.roundsMean || ca.bestGuesserWinRate !== cb.bestGuesserWinRate,
  );

  const twoPlayer = run(['--games=80', '--players=2', '--modes=one,all', '--conditions=sensible']);
  const all2 = twoPlayer.cards['all|sensible'];
  record(
    'Scoring::effectiveRuleset: all with 2 players falls back to one (cards off per DECIDED #6)',
    all2.avgPlaysPerCardPerGame === 0,
    `all|2|sensible then is ${twoPlayer.combos.find((c) => c.key === 'all|2|sensible').roundsMean.toFixed(2)}-round game with ${all2.avgPlaysPerCardPerGame.toFixed(2)} card plays/card/game`,
  );

  // ---- old finding 3 still present: Peek on disguised target ----
  const ctx = { n: 4, roster, answerers: [0, 1, 2, 3], disguised: new Set([2]), gagged: new Set(), peekByVoter: new Map([[0, 2]]) };
  const d = distributionFor(ctx, 0);
  const expected = spotProbability(roster[0].g, 2);
  record(
    'Peek on a disguised player keeps two anonymous AI-text copies (P_AI(g,2))',
    Math.abs(d.get(AI) - expected) < 1e-12,
    `simulator AI=${d.get(AI).toFixed(4)}, rules P_AI(g,2)=${expected.toFixed(4)}`,
  );

  // ---- minor random-number collision: auto and all get the same game seeds ----
  const modeIdxLine = simSource.split('\n').find((l) => l.includes('modeIdx =')) || '';
  record(
    'mode auto and mode all use distinct per-game seeds',
    !/modeIdx\s*=\s*mode === 'one' \? 0 : 1/.test(modeIdxLine),
    modeIdxLine.trim(),
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\n${failures.length} FAILED check(s):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('\nALL PASS');
