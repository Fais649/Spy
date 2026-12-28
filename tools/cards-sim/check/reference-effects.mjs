#!/usr/bin/env node
// Independent check of tools/cards-sim/rules.mjs resolveRound() against the mockup
// engine resolve() in ~/work/spy-cards-ref/mockup.html (lines 283-292 ORDER/ATTACKS,
// lines 463-504 resolve). Also exercises the card-order rules from HANDOVER.md/cards.md.
// Exits 0 when every check agrees, 1 on the first disagreement.

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const simDir = path.resolve(process.argv[2] || path.join(here, '..'));
const { AI, ATTACKS, makeRng, resolveRound } = await import(
  pathToFileURL(path.join(simDir, 'rules.mjs'))
);

// ---- independent transcription of mockup.html resolve() ----
const ORDER = ['mirror', 'shield', 'peek', 'gag', 'disguise', 'swap', 'frame', 'second', 'double', 'pickpocket'];
const MOCKUP_ATTACKS = ['gag', 'pickpocket', 'swap', 'frame'];
assert.deepEqual([...ATTACKS].sort(), [...MOCKUP_ATTACKS].sort());

function mockupResolve(plays, n, seatOrder) {
  const seatIndex = [];
  seatOrder.forEach((id, i) => {
    seatIndex[id] = i;
  });
  const sorted = plays
    .map((p, i) => ({ ...p, i, status: 'ok', final: p.target, bouncer: null }))
    .sort(
      (a, b) =>
        ORDER.indexOf(a.card) - ORDER.indexOf(b.card) ||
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
  };
  const mirrors = new Array(n).fill(0);
  const shields = new Array(n).fill(0);
  for (const p of sorted) {
    if (p.card === 'mirror') mirrors[p.by]++;
    if (p.card === 'shield') shields[p.by]++;
  }
  for (const p of sorted) {
    if (!MOCKUP_ATTACKS.includes(p.card)) continue;
    const t = p.target;
    if (mirrors[t] > 0) {
      mirrors[t]--;
      p.status = 'bounced';
      p.final = p.by;
      p.bouncer = t;
      if (shields[p.by] > 0) {
        shields[p.by]--;
        p.status = 'bounced-stopped';
      }
    } else if (shields[t] > 0) {
      shields[t]--;
      p.status = 'stopped';
    } else {
      p.final = t;
    }
  }
  for (const p of sorted) {
    if (p.card === 'disguise') out.disguised.add(p.by);
    if (p.card === 'gag' && p.status !== 'stopped' && p.status !== 'bounced-stopped') {
      out.gagged.add(p.final);
    }
    if (p.card === 'double') out.doubles.add(p.by);
    if (p.card === 'second') out.seconds.add(p.by);
  }
  const inSwap = new Set();
  for (const p of sorted.filter((x) => x.card === 'swap')) {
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
  for (const p of sorted.filter((x) => x.card === 'frame')) {
    if (p.status === 'stopped' || p.status === 'bounced-stopped') continue;
    const framer = p.status === 'bounced' ? p.bouncer : p.by;
    const victim = p.status === 'bounced' ? p.by : p.target;
    if (out.framedBy[victim] !== AI) {
      p.status = 'fizzled';
      continue;
    }
    out.framedBy[victim] = framer;
  }
  return out;
}

function signature(eff) {
  return JSON.stringify({
    gag: [...eff.gagged].sort((a, b) => a - b),
    dis: [...eff.disguised].sort((a, b) => a - b),
    dou: [...eff.doubles].sort((a, b) => a - b),
    sec: [...eff.seconds].sort((a, b) => a - b),
    names: eff.names,
    framed: eff.framedBy,
    plays: eff.plays.map((p) => [p.by, p.card, p.target, p.status, p.final, p.bouncer]),
  });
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

check('order/limits from mockup: shield stops, mirror bounces, bounced shield stops, never bounces twice', () => {
  let eff = resolveRound(
    [
      { by: 0, card: 'gag', target: 1 },
      { by: 1, card: 'shield' },
    ],
    3,
    [0, 1, 2],
  );
  assert.equal(eff.plays.find((p) => p.card === 'gag').status, 'stopped');
  assert.equal(eff.gagged.size, 0);

  eff = resolveRound(
    [
      { by: 0, card: 'gag', target: 1 },
      { by: 1, card: 'mirror' },
    ],
    3,
    [0, 1, 2],
  );
  assert.equal(eff.plays.find((p) => p.card === 'gag').status, 'bounced');
  assert.deepEqual([...eff.gagged], [0]);

  // target has both Mirror and Shield: Mirror acts first and is consumed; the target's
  // Shield stays for the next attack on it.
  eff = resolveRound(
    [
      { by: 0, card: 'gag', target: 1 },
      { by: 1, card: 'mirror' },
      { by: 1, card: 'shield' },
      { by: 2, card: 'pickpocket', target: 1 },
    ],
    3,
    [0, 1, 2],
  );
  assert.equal(eff.plays.find((p) => p.card === 'gag').status, 'bounced');
  assert.equal(eff.plays.find((p) => p.card === 'pickpocket').status, 'stopped');
  assert.deepEqual([...eff.gagged], [0]);

  // bounced attack, attacker has Shield: stopped, no bounce again
  eff = resolveRound(
    [
      { by: 0, card: 'frame', target: 1 },
      { by: 1, card: 'mirror' },
      { by: 0, card: 'shield' },
    ],
    3,
    [0, 1, 2],
  );
  const fr = eff.plays.find((p) => p.card === 'frame');
  assert.equal(fr.status, 'bounced-stopped');
  assert.equal(eff.framedBy[1], AI);
});

check('swap: one per player, later one fizzles; frame after swap names; first frame per target', () => {
  // 0 swaps with 1, 1 swaps with 2: second involves 1 -> fizzles
  const eff = resolveRound(
    [
      { by: 0, card: 'swap', target: 1 },
      { by: 1, card: 'swap', target: 2 },
    ],
    3,
    [0, 1, 2],
  );
  assert.equal(eff.plays.find((p) => p.by === 0).status, 'ok');
  assert.equal(eff.plays.find((p) => p.by === 1).status, 'fizzled');
  assert.deepEqual(eff.names, [1, 0, 2]);

  // after swap 0<->1, Frame on 1 keys names[1]=0: votes on the answer now named 1
  // are redirected. A second frame on the same name fizzles.
  const eff2 = resolveRound(
    [
      { by: 0, card: 'swap', target: 1 },
      { by: 2, card: 'frame', target: 1 },
      { by: 0, card: 'frame', target: 1 },
    ],
    3,
    [2, 0, 1], // seat order puts player 2 first, so 2's frame is the first one
  );
  assert.equal(eff2.framedBy[1], 2);
  const frames = eff2.plays.filter((p) => p.card === 'frame');
  assert.equal(frames.filter((p) => p.status === 'fizzled').length, 1);
});

check('disguise/gag/swap is not a valid-vote target: disguise beats gag in effects sets', () => {
  const eff = resolveRound(
    [
      { by: 1, card: 'gag', target: 2 },
      { by: 2, card: 'disguise' },
    ],
    4,
    [0, 1, 2, 3],
  );
  assert.deepEqual([...eff.disguised], [2]);
  assert.deepEqual([...eff.gagged], [2]);
});

check('randomised comparison: resolveRound vs independent mockup resolve()', () => {
  const rng = makeRng(987654);
  const ri = (m) => Math.floor(rng() * m);
  const cards = ['gag', 'pickpocket', 'swap', 'frame', 'mirror', 'shield', 'gag', 'disguise', 'double', 'second', 'peek'];
  for (let t = 0; t < 4000; t++) {
    const n = 3 + ri(4);
    const seatOrder = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) {
      const j = ri(i + 1);
      [seatOrder[i], seatOrder[j]] = [seatOrder[j], seatOrder[i]];
    }
    const plays = [];
    const count = ri(2 * n + 1);
    for (let k = 0; k < count; k++) {
      const by = ri(n);
      const card = cards[ri(cards.length)];
      let target = null;
      if (MOCKUP_ATTACKS.includes(card) || card === 'peek') {
        const targets = [];
        for (let p = 0; p < n; p++) if (p !== by) targets.push(p);
        if (targets.length === 0) continue;
        target = targets[ri(targets.length)];
      }
      plays.push({
        by,
        card,
        target,
        peekOf: card === 'peek' ? target : null,
      });
    }
    const sim = resolveRound(plays, n, seatOrder);
    const ref = mockupResolve(plays, n, seatOrder);
    assert.equal(signature(sim), signature(ref));
  }
});

console.log(`PASS effects: ${checks} checks agree with mockup.html resolve() and card order rules`);
