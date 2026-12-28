import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ALL_CARDS } from './rules.mjs';

const SIM = fileURLToPath(new URL('./cards-sim.mjs', import.meta.url));

test('CLI flags combine with --override-file, exclude cards, and record games', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cards-sim-'));
  try {
    const overrideFile = path.join(dir, 'override.json');
    fs.writeFileSync(
      overrideFile,
      JSON.stringify({ cards: { disguise: { cost: 5 } } }),
    );
    const res = spawnSync(
      process.execPath,
      [
        SIM,
        '--games=5',
        '--players=4',
        '--modes=auto',
        '--conditions=sensible',
        '--workers=1',
        '--setup=given',
        '--energy-start=2',
        '--target-cards=10',
        '--passive-defense=true',
        '--disguise-min=4',
        '--disguise-once=true',
        '--cards-in-one=false',
        '--last-third-bonus=true',
        '--disguise-no-own-point=true',
        '--disguise-last-keeps-point=true',
        `--override-file=${overrideFile}`,
        '--exclude-cards=disguise',
        '--record-games=true',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(res.status, 0, res.stderr);
    const report = JSON.parse(res.stdout);
    assert.equal(report.meta.cards.disguise.cost, 5);
    assert.equal(report.meta.cards.double.cost, 2);
    assert.equal(report.meta.rules.energyStart, 2);
    assert.equal(report.meta.rules.targetCards, 10);
    assert.equal(report.meta.rules.passiveDefense, true);
    assert.equal(report.meta.rules.disguiseMinPlayers, 4);
    assert.equal(report.meta.rules.disguiseOncePerRound, true);
    assert.equal(report.meta.rules.cardsInOne, false);
    assert.equal(report.meta.rules.lastThirdBonus, true);
    assert.equal(report.meta.rules.disguiseNoOwnVotePoint, true);
    assert.equal(report.meta.rules.disguiseLastKeepsOwnPoint, true);
    assert.deepEqual(report.meta.rules.excludeCards, ['disguise']);
    const combo = report.combos.find((c) => c.condition === 'sensible');
    assert.ok(combo);
    assert.equal(combo.gameRecords.length, 5);
    const disguiseBit = 1 << ALL_CARDS.indexOf('disguise');
    for (const rec of combo.gameRecords) {
      assert.equal(rec.used.length, 4);
      for (const mask of rec.used) assert.equal(mask & disguiseBit, 0);
    }
    const disguiseRow = report.cards['auto|sensible'].cards.find(
      (c) => c.card === 'disguise',
    );
    assert.equal(disguiseRow.heldRate, 0);
    assert.equal(disguiseRow.playsPerGame, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
