#!/usr/bin/env node
// Paired card-removal comparison for the costs study.
//
// Reads outputs of cards-sim.mjs run with --record-games=true and
// --conditions=none,sensible, for the same seeds:
//   <dir>/full-<seed>.json                 (all cards)
//   <dir>/excl-<card>-<seed>.json          (same flags plus --exclude-cards=<card>)
// For each player-game where the player used <card> in the full run, compares
// that player's win in the full run with their win in the same seeded game
// index when the card is removed from the deck. Reports per mode.
//
// Usage:
//   node tools/cards-sim/fair-compare.mjs --dir=/tmp/costs-fair --card=disguise --seeds=12345,23456,34567

import fs from 'node:fs';
import path from 'node:path';
import { ALL_CARDS } from './rules.mjs';

const args = {};
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--')) {
    const i = a.indexOf('=');
    if (i === -1) args[a.slice(2)] = 'true';
    else args[a.slice(2, i)] = a.slice(i + 1);
  }
}
if (!args.dir) {
  console.error(
    'need --dir=<directory> [--card=disguise] [--seeds=12345,23456,34567] [--modes=auto,all]',
  );
  process.exit(1);
}
const card = args.card || 'disguise';
const ci = ALL_CARDS.indexOf(card);
if (ci < 0) throw new Error(`unknown card ${card}`);
const seeds = (args.seeds || '12345,23456,34567').split(',').map(Number);
const modes = (args.modes || 'auto,all').split(',').filter(Boolean);
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const f = (x, d = 4) => (x === null || x === undefined ? '—' : Number(x).toFixed(d));
const pct = (x, d = 1) => (x === null || x === undefined ? '—' : (100 * x).toFixed(d) + '%');
const rng = (xs, d = 4) => `${Math.min(...xs).toFixed(d)}–${Math.max(...xs).toFixed(d)}`;
const mr = (xs, d = 4) => `${f(avg(xs), d)} (${rng(xs, d)})`;
const load = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const fulls = seeds.map((seed) => load(path.join(args.dir, `full-${seed}.json`)));
const excls = seeds.map((seed) =>
  load(path.join(args.dir, `excl-${card}-${seed}.json`)),
);

for (const mode of modes) {
  const perSeed = [];
  for (let si = 0; si < seeds.length; si++) {
    const full = fulls[si];
    const excl = excls[si];
    const key = (c) => `${c.mode}|${c.n}|${c.condition}`;
    const fC = new Map(full.combos.map((c) => [key(c), c]));
    const eC = new Map(excl.combos.map((c) => [key(c), c]));
    if (!fC.has(`${mode}|3|sensible`)) continue;
    const perN = {};
    const outcome = {};
    let used = 0, wf = 0, we = 0, wb = 0;
    let non = 0, wfn = 0, wen = 0;
    let all = 0, af = 0, ae = 0;
    for (const n of [3, 4, 5, 6, 7, 8]) {
      const fc = fC.get(`${mode}|${n}|sensible`);
      const ec = eC.get(`${mode}|${n}|sensible`);
      const nc = fC.get(`${mode}|${n}|none`);
      if (!fc || !ec || !fc.gameRecords || !ec.gameRecords || !nc) {
        throw new Error(`missing combos/records for mode=${mode} N=${n} seed=${seeds[si]}`);
      }
      const bWin = nc.playerWinRates;
      let u = 0, xf = 0, xe = 0, xb = 0;
      let un = 0, xfn = 0, xen = 0;
      let aa = 0, yaf = 0, yae = 0;
      for (let g = 0; g < fc.gameRecords.length; g++) {
        const fw = fc.gameRecords[g].win;
        const ew = ec.gameRecords[g].win;
        for (let p = 0; p < n; p++) {
          const vf = (fw >> p) & 1;
          const ve = (ew >> p) & 1;
          aa++; yaf += vf; yae += ve;
          if (fc.gameRecords[g].used[p] & (1 << ci)) {
            u++; xf += vf; xe += ve; xb += bWin[p];
          } else {
            un++; xfn += vf; xen += ve;
          }
        }
      }
      perN[n] = {
        used: u,
        wUsedFull: u ? xf / u : null,
        wUsedExcl: u ? xe / u : null,
        wUsedCardsOff: u ? xb / u : null,
        fairDelta: u ? xf / u - xe / u : null,
        originalDelta: u ? xf / u - xb / u : null,
        nonUsedDelta: un ? xfn / un - xen / un : null,
        overallDelta: aa ? yaf / aa - yae / aa : null,
      };
      used += u; wf += xf; we += xe; wb += xb;
      non += un; wfn += xfn; wen += xen;
      all += aa; af += yaf; ae += yae;
      outcome[n] = {
        roundsFull: fc.roundsMean, roundsExcl: ec.roundsMean,
        bgFull: fc.bestGuesserWinRate, bgExcl: ec.bestGuesserWinRate,
        lhFull: fc.lastHalfWinRate, lhExcl: ec.lastHalfWinRate,
        decidedFull: fc.decidedLastCardRate, decidedExcl: ec.decidedLastCardRate,
        tieFull: fc.tieRate, tieExcl: ec.tieRate,
      };
    }
    perSeed.push({
      seed: seeds[si],
      pool: {
        used,
        wUsedFull: used ? wf / used : null,
        wUsedExcl: used ? we / used : null,
        wUsedCardsOff: used ? wb / used : null,
        fairDelta: used ? wf / used - we / used : null,
        originalDelta: used ? wf / used - wb / used : null,
        nonUsedDelta: non ? wfn / non - wen / non : null,
        overallDelta: all ? af / all - ae / all : null,
        allFull: all ? af / all : null,
        allExcl: all ? ae / all : null,
      },
      perN,
      outcome,
    });
  }
  if (!perSeed.length) continue;

  console.log('='.repeat(90));
  console.log(`MODE ${mode} — CARD ${card}: same games with and without this one card (removed from deck)`);
  console.log('seed | used | wUsed full | wUsed removed | cards-off | old delta | fair delta | non-user delta | overall delta');
  for (const r of perSeed) {
    const p = r.pool;
    console.log([
      r.seed, p.used, f(p.wUsedFull), f(p.wUsedExcl), f(p.wUsedCardsOff),
      f(p.originalDelta), f(p.fairDelta), f(p.nonUsedDelta), f(p.overallDelta),
    ].join(' | '));
  }
  console.log('\nPooled mean over seeds (seed range):');
  for (const key of [
    'wUsedFull', 'wUsedExcl', 'wUsedCardsOff', 'originalDelta',
    'fairDelta', 'nonUsedDelta', 'overallDelta', 'allFull', 'allExcl',
  ]) {
    console.log(`${key}: ${mr(perSeed.map((r) => r.pool[key]))}`);
  }
  console.log('\nPer N mean over seeds (seed range):');
  console.log('N | used | wUsedFull | wUsedRemoved | wUsedCardsOff | fairDelta | originalDelta | nonUsedDelta | overallDelta');
  for (const n of [3, 4, 5, 6, 7, 8]) {
    const rows = perSeed.map((r) => r.perN[n]);
    const cell = (k, d = 4) => {
      const xs = rows.map((r) => r[k]);
      if (xs.some((x) => x === null)) return '—';
      return mr(xs, d);
    };
    console.log([
      n, Math.round(avg(rows.map((r) => r.used))),
      cell('wUsedFull'), cell('wUsedExcl'), cell('wUsedCardsOff'),
      cell('fairDelta'), cell('originalDelta'), cell('nonUsedDelta'), cell('overallDelta'),
    ].join(' | '));
  }
  console.log('\nOutcome full / removed (mean over seeds):');
  console.log('N | rounds | BG | LH | decided | tie');
  for (const n of [3, 4, 5, 6, 7, 8]) {
    const rows = perSeed.map((r) => r.outcome[n]);
    const a = (k) => avg(rows.map((r) => r[k]));
    console.log([
      n,
      `${f(a('roundsFull'), 2)} / ${f(a('roundsExcl'), 2)}`,
      `${f(a('bgFull'))} / ${f(a('bgExcl'))}`,
      `${f(a('lhFull'))} / ${f(a('lhExcl'))}`,
      `${pct(a('decidedFull'))} / ${pct(a('decidedExcl'))}`,
      `${pct(a('tieFull'))} / ${pct(a('tieExcl'))}`,
    ].join(' | '));
  }
}
