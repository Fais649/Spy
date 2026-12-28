# Spy cards — balance simulation results

## Corrections from independent check (`CHECK.md`)

The independent check (`origin/feat/cards-sim-check`, `tools/cards-sim/CHECK.md`) found four model mistakes at `2393ca1`; all four are fixed here, each with a test (`node --test tools/cards-sim/`, **25 tests**):

1. **Peek on a disguised target (finding 4).** Peek shows human answers only and no author/slot; peeking a disguised player reveals no human answer, so the two identical AI-text copies remain two anonymous copies and `P_AI` stays `P_AI(g,2)` instead of becoming 1.
2. **Per-card win-rate gain (finding 2).** `winDelta` now compares the player's cards-on win rate (target 10) with cards-off games at the same target (10), not the target-5 cards-off baseline.
3. **Auto/all random seeds (finding 6).** `auto` and `all` now use distinct per-game seeds (`one=0, auto=1, all=2`); before, both used index 1.
4. **2-player `all` (finding 5).** `all` with 2 players now falls back to `one` and plays without cards (target 5), matching `Scoring::effectiveRuleset`.

**Not modelled (no model requested):**
- **Gag word counts (finding 1):** 5 words with the word limit on / at most 3 when off; metadata only, the voter model uses `GAG_WEIGHT_MULT` for any Gag.
- **Swap preview (finding 3):** `swapPreview` is metadata only; no "answer already there" timing gate and voters see no names.

**Which earlier numbers are replaced:**
- Every per-card `winDelta` in earlier sections used the target-5 cards-off baseline. On the default final-cost run (seed 12345, 2000 games) the corrected values replace them, e.g. auto Second −0.016→+0.026, Swap +0.004→+0.030, Frame −0.015→+0.002, Pickpocket −0.020→−0.004, Peek −0.028→−0.013, Disguise +0.042→+0.061, Gag −0.030→−0.014; all Second −0.028→+0.019, Swap 0.000→+0.029, Frame −0.011→+0.007, Disguise +0.037→+0.053. Default sensible averages for seed 12345: auto 6.38 rounds, BG 0.550, LH 0.047 (unchanged to shown digits); all 6.39 rounds, BG 0.537 (was 0.530), LH 0.057 (was 0.056).
- Every `all`-mode number in earlier tables came from the colliding seed and is superseded (small sampling shifts, as the all BG/LH example above). The Peek+Disguise fix also slightly changes defaults in both modes.
- The single-seed D1E0T0/D1E0T1 rows in "Skill range, stronger T, and capped E" are pre-fix; the 3-seed table below replaces them for the stated skill ranges (0.1–0.9, 0.3–0.7, equal) under **starting costs + Peek 2 rare**. The mid 0.4–0.6 range, the final-cost rows and the other comeback grids were not rerun after the fixes; treat those earlier numbers as pre-correction.
- No earlier table used N=2, so the 2-player `all` fallback changes no reported number there.

### 3-seed rerun: last player (starting costs + Peek 2 rare)

Setup: decided rules, prices `--setup=given-peek-rare` (the original starting costs with only Peek changed to cost 2 rare), sensible cards-on, modes `auto`/`all`, N=3..8, 2000 games/combo, seeds 12345, 23456, 34567, 3 workers. Scenarios as in the follow-up: `D1E0T0` = planned last-place draw 2 keep 1, no extra energy, no last-third bonus; `D1E0T1` = same with the last-third double (`T1`: last player's right guess counts 2 once the leader has 7 of 10). `LH/luck` = mean last-at-half win rate over N=3..8 divided by mean luck 0.203 from the same N; per-N = each N's last-at-half win rate divided by 1/N, min–max across N and the 3 seeds. BG = best guesser average win rate (n/a for equal skills).

| Skills | Scenario | Mode | LH/luck mean (3-seed range) | per-N LH/luck (3-seed range) | BG mean (3-seed range) |
|---|---|---|---:|---:|---:|
| 0.1–0.9 (full) | D1E0T0 | auto | 0.231 (0.225–0.238) | 0.152–0.317 | 0.497 (0.494–0.500) |
| 0.1–0.9 (full) | D1E0T0 | all | 0.233 (0.226–0.244) | 0.173–0.298 | 0.489 (0.486–0.492) |
| 0.1–0.9 (full) | D1E0T1 | auto | 0.359 (0.351–0.366) | 0.230–0.501 | 0.488 (0.486–0.489) |
| 0.1–0.9 (full) | D1E0T1 | all | 0.383 (0.367–0.394) | 0.289–0.454 | 0.477 (0.474–0.479) |
| 0.3–0.7 (narrow) | D1E0T0 | auto | 0.364 (0.356–0.372) | 0.308–0.444 | 0.339 (0.336–0.344) |
| 0.3–0.7 (narrow) | D1E0T0 | all | 0.349 (0.343–0.360) | 0.271–0.434 | 0.336 (0.335–0.338) |
| 0.3–0.7 (narrow) | D1E0T1 | auto | 0.547 (0.530–0.561) | 0.470–0.622 | 0.337 (0.332–0.343) |
| 0.3–0.7 (narrow) | D1E0T1 | all | 0.555 (0.538–0.565) | 0.467–0.679 | 0.334 (0.333–0.335) |
| equal (0.5) | D1E0T0 | auto | 0.387 (0.378–0.394) | 0.336–0.459 | n/a |
| equal (0.5) | D1E0T0 | all | 0.356 (0.347–0.369) | 0.314–0.404 | n/a |
| equal (0.5) | D1E0T1 | auto | 0.572 (0.565–0.576) | 0.433–0.664 | n/a |
| equal (0.5) | D1E0T1 | all | 0.574 (0.564–0.580) | 0.441–0.670 | n/a |

Reading:
- Base D1E0T0: full 0.231 auto / 0.233 all; narrow 0.364 / 0.349; equal 0.387 / 0.356. All well below half of luck.
- **T1 (D1E0T1) still reaches half to two thirds of luck on average at narrow and equal skills**, for every one of the three seeds: narrow 0.547 auto (0.530–0.561) / 0.555 all (0.538–0.565); equal 0.572 auto (0.565–0.576) / 0.574 all (0.564–0.580). At full range 0.1–0.9 it does not: 0.359 auto (0.351–0.366) / 0.383 all (0.367–0.394).
- Individual N still fall outside the band: narrow T1 per-N range 0.470–0.622 auto and 0.467–0.679 all; equal T1 0.433–0.664 auto / 0.441–0.670 all. Some table sizes stay below half of luck and some reach above 2/3.
- Best guesser stays well above average luck 0.203 at full range (T1 0.488 auto / 0.477 all) and narrow (0.337 / 0.334); no BG for equal skills.
- Compared with the pre-fix single-seed starting-cost numbers, the corrected means are lower for T1 at narrow (was 0.568 / 0.569), equal (was 0.595 / 0.597) and full (was 0.400 / 0.425); part of the difference is Peek changing from cost 1 common to cost 2 rare and part is the seed/Peek+Disguise fixes.

### 3-seed rerun: win rate gain per card (starting costs + Peek 2 rare)

Same setup (D1E0T0 full skills 0.1–0.9, sensible, N=3..8, 2000 games/combo, seeds 12345/23456/34567). `winDelta` = win rate of player-games where the player used the card (cards on, target 10) minus the same player's win rate in cards-off games at target 10. Uses include active plays and passive Shield/Mirror triggers; ratio = uses per game divided by average uses across the 10 cards.

| Card | auto uses/g | auto uses ratio | auto winDelta mean (3-seed range) | all uses/g | all uses ratio | all winDelta mean (3-seed range) |
|---|---:|---:|---:|---:|---:|---:|
| peek | 1.93 | 0.88 | -0.009 (-0.012–-0.006) | 1.81 | 0.78 | -0.007 (-0.009–-0.005) |
| second | 2.47 | 1.13 | 0.057 (0.055–0.059) | 2.80 | 1.22 | 0.047 (0.046–0.049) |
| shield | 2.22 | 1.02 | 0.002 (0.002–0.003) | 2.38 | 1.03 | 0.003 (0.002–0.005) |
| double | 4.25 | 1.94 | 0.016 (0.014–0.018) | 4.60 | 2.00 | 0.021 (0.021–0.023) |
| gag | 2.11 | 0.96 | -0.009 (-0.010–-0.008) | 2.23 | 0.97 | -0.011 (-0.013–-0.008) |
| pickpocket | 2.07 | 0.95 | -0.005 (-0.006–-0.003) | 2.15 | 0.93 | -0.004 (-0.004–-0.004) |
| swap | 1.28 | 0.59 | 0.042 (0.038–0.047) | 1.11 | 0.48 | 0.050 (0.047–0.053) |
| mirror | 0.86 | 0.39 | -0.042 (-0.046–-0.038) | 0.93 | 0.41 | -0.036 (-0.040–-0.028) |
| disguise | 3.34 | 1.53 | 0.130 (0.128–0.133) | 3.23 | 1.40 | 0.113 (0.113–0.114) |
| frame | 1.35 | 0.62 | 0.009 (0.005–0.015) | 1.78 | 0.77 | -0.002 (-0.004–0.000) |

Reading:
- With the corrected same-target baseline, **Disguise** has the largest gain at starting costs + Peek 2 rare: +0.130 auto / +0.113 all (above +0.08), then **Second guess** +0.057 / +0.047 and **Swap** +0.042 / +0.050; Frame is +0.009 / −0.002 and Pickpocket −0.005 / −0.004 near zero. Peek −0.009 / −0.007, Gag −0.009 / −0.011, Mirror −0.042 / −0.036.
- Usage: Double is near twice average uses (ratio 1.94 / 2.00); Disguise 1.53 / 1.40, Second 1.13 / 1.22, Shield 1.02 / 1.03 (all passive triggers), Pickpocket 0.95 / 0.93, Gag 0.96 / 0.97, Peek 0.88 / 0.78, Frame 0.62 / 0.77, Swap 0.59 / 0.48, Mirror 0.39 / 0.41.
- Win-delta seed ranges are narrow (at most 0.012 for any card; most 0.001–0.006), so the ordering/sign conclusions are stable across the three seeds.

## Decided rules

Follow-up run after `DECIDED.md` (simulator commit `f326666`, then Peek rarity retuned below). Default run is now **decided rules + final costs**, 2000 games per combination, N=3..8, modes `auto` and `all`, conditions `none`/`sensible`/`random`, seed 12345, 3 worker threads, ~9 s. `node --test tools/cards-sim/` (25 tests) passes. Older sections further down were run before DECIDED.md; they use `--preset=legacy --setup=predecided` (see §7). Numbers from the pre-correction simulator and the replacement 3-seed reruns are listed at the top under "Corrections from independent check".

Rules now modelled by default:
- Cards on: target **10**; cards off: target 5. Energy starts at **2** (2,3,4,5,5), refilled each round.
- Cards are off in `one`; the two card modes are:
  - `auto` (Nobody asks): N players answer plus AI, everyone votes, own answer excluded (N pickable options).
  - `all` (normal asker, everyone guesses): asker asks, N-1 players answer plus AI (N answers), **everyone votes** including the asker; asker has N pickable answers, every other voter has N-1 (own answer excluded). Scoring is the same as `Scoring::score()`; `all` needs 3+ players (`Scoring::effectiveRuleset`). Asker rotates round-robin.
- Disguise: only from **4 players**, at most **one per round for the whole table** (first in seat order acts; later ones return to hand, no energy charged in this model). Disguise beats Gag. Peek on a disguised player shows no human answer/slot and leaves the two identical copies as two anonymous copies.
- **Not modelled — Gag word counts (finding 1):** 5 words with the word limit on, at most 3 when off, are metadata only; the abstract voter model still applies the same human-looking weight `GAG_WEIGHT_MULT` for any Gag.
- **Not modelled — Swap preview (finding 3):** `swapPreview` is metadata only; there is no "answer already there" timing gate, voters see no names in this model, and Swap target choice uses expected incoming writer weight. No model for these two findings was requested now.
- Shield and Mirror stay in hand and trigger automatically when an attack lands: Mirror before Shield, cost paid then from remaining energy, used up when it works; bounced attacks can be stopped by the attacker's Shield and never bounce again. Sensible bots reserve the cheapest held defensive card's cost; random bots do not reserve. Passive triggers count as card uses in the `ratioUses` column and in the win-delta used-game check.
- Last-place draw 2 keep 1 is on by default; the three comeback additions in Part A below are off by default.

### Rounds per game and energy 4/5 (sensible cards on)

Final costs vs starting costs. Energy 4 and energy 5 are reached in **100 %** of games in both modes with both starting and final costs (N=7,8: energy 5 in 99 %), because target 10 with energy starting at 2 hits 4 in round 3 and 5 in round 4.

| Mode | N | rounds final mean/median | energy≥4 | energy≥5 | rounds starting mean/median | BG final | luck | LH final | half luck | LH/luck |
|---|---:|---|---:|---:|---|---:|---:|---:|---:|---:|
| auto | 3 | 6.56/7.00 | 100% | 100% | 6.82/7.00 | 0.771 | 0.333 | 0.075 | 0.167 | 0.225 |
| auto | 4 | 6.76/7.00 | 100% | 100% | 7.00/7.00 | 0.616 | 0.250 | 0.069 | 0.125 | 0.276 |
| auto | 5 | 6.45/6.00 | 100% | 100% | 6.67/7.00 | 0.587 | 0.200 | 0.050 | 0.100 | 0.252 |
| auto | 6 | 6.38/6.00 | 100% | 100% | 6.38/6.00 | 0.485 | 0.167 | 0.040 | 0.083 | 0.243 |
| auto | 7 | 6.13/6.00 | 100% | 99% | 6.13/6.00 | 0.428 | 0.143 | 0.025 | 0.071 | 0.177 |
| auto | 8 | 6.03/6.00 | 100% | 99% | 5.95/6.00 | 0.411 | 0.125 | 0.027 | 0.063 | 0.213 |
| all | 3 | 6.70/7.00 | 100% | 100% | 7.02/7.00 | 0.760 | 0.333 | 0.105 | 0.167 | 0.315 |
| all | 4 | 6.71/7.00 | 100% | 100% | 6.99/7.00 | 0.575 | 0.250 | 0.086 | 0.125 | 0.346 |
| all | 5 | 6.42/6.00 | 100% | 100% | 6.61/7.00 | 0.571 | 0.200 | 0.045 | 0.100 | 0.223 |
| all | 6 | 6.38/6.00 | 100% | 100% | 6.45/6.00 | 0.462 | 0.167 | 0.043 | 0.083 | 0.255 |
| all | 7 | 6.13/6.00 | 100% | 100% | 6.17/6.00 | 0.402 | 0.143 | 0.030 | 0.071 | 0.211 |
| all | 8 | 6.07/6.00 | 100% | 100% | 5.98/6.00 | 0.409 | 0.125 | 0.026 | 0.063 | 0.207 |

Averages over N=3..8: `auto` final rounds 6.39/6.33, BG 0.550, last-half 0.048, decided last card 44 %; `all` final rounds 6.40/6.33, BG 0.530, last-half 0.056, decided 45 %. Random strategy: `auto` 6.27/6.33, BG 0.473, LH 0.048; `all` 6.31/6.33, BG 0.471, LH 0.049. Cards-off (target 5): `auto` rounds 3.18/3.17, BG 0.499, LH 0.028; `all` 3.22/3.17, BG 0.485, LH 0.030.

### Final costs vs starting costs under decided rules

Starting costs are the original table; the final set changes **8 of the 10 cards** against starting (cost/rarity changed for Peek, Second guess, Shield, Double, Swap, Mirror, Disguise and Frame; only Gag and Pickpocket stay at 2/rare). The one change made during this decided-rules pass was **Peek common → rare**, the only card over the 2× use threshold on both modes (starting vs final was checked for every card below). **Double or Nothing and Disguise costs/rarities are left to the other worker** as instructed; the simulation used cost 3/common and cost 3/rare for them and reports their numbers below.

| Card | starting cost/rare | final cost/rare | auto start ratio / uses / delta | auto final ratio / uses / delta | all start ratio / uses / delta | all final ratio / uses / delta | final plays/g + trig/g (auto / all) |
|---|---|---:|---:|---:|---:|---:|---|
| peek | 1/C | 2/R | 2.37 / 2.09 / −0.015 | 1.02 / 0.94 / −0.028 | 2.16 / 1.90 / −0.013 | 0.94 / 0.86 / −0.030 | 2.79+0 / 2.61+0 |
| second | 1/C | 2/C | 1.11 / 0.98 / 0.017 | 1.47 / 1.35 / −0.016 | 1.21 / 1.06 / 0.002 | 1.58 / 1.44 / −0.028 | 4.02+0 / 4.36+0 |
| shield | 1/C | 1/R | 0.00 / 0.86 / −0.008 | 0.00 / 0.41 / −0.013 | 0.00 / 0.89 / −0.006 | 0.00 / 0.42 / −0.019 | 0+1.24 / 0+1.29 |
| double | 2/C | 3/C (other worker) | 1.86 / 1.64 / 0.015 | 2.27 / 2.07 / 0.013 | 1.98 / 1.74 / 0.022 | 2.37 / 2.16 / 0.014 | 6.18+0 / 6.57+0 |
| gag | 2/R | 2/R | 0.94 / 0.82 / −0.027 | 1.11 / 1.02 / −0.030 | 0.96 / 0.84 / −0.028 | 1.10 / 1.00 / −0.029 | 3.04+0 / 3.04+0 |
| pickpocket | 2/R | 2/R | 0.93 / 0.82 / −0.020 | 1.09 / 1.00 / −0.020 | 0.93 / 0.82 / −0.024 | 1.09 / 0.99 / −0.015 | 2.98+0 / 3.00+0 |
| swap | 3/R | 2/R | 0.60 / 0.53 / 0.016 | 0.86 / 0.79 / 0.004 | 0.51 / 0.45 / 0.019 | 0.81 / 0.74 / 0.000 | 2.36+0 / 2.24+0 |
| mirror | 3/R | 2/R | 0.00 / 0.32 / −0.038 | 0.00 / 0.45 / −0.012 | 0.00 / 0.34 / −0.038 | 0.00 / 0.47 / −0.015 | 0+1.29 / 0+1.43 |
| disguise | 4/C | 3/R (other worker) | 1.55 / 1.37 / 0.104 | 1.06 / 0.96 / 0.042 | 1.45 / 1.27 / 0.093 | 1.00 / 0.91 / 0.037 | 2.88+0 / 2.77+0 |
| frame | 4/R | 2/R | 0.65 / 0.57 / −0.013 | 1.11 / 1.02 / −0.015 | 0.79 / 0.69 / −0.019 | 1.11 / 1.01 / −0.011 | 3.03+0 / 3.08+0 |

Threshold check (using the instruction: above 2× average use, or above +0.08 win rate):
- **Starting costs failed two thresholds**: Peek use 2.37× auto / 2.16× all (trigger-incl 2.09 / 1.90), and Disguise win delta +0.104 auto / +0.093 all (> +0.08).
- **Final costs**: Peek is fixed (1.02×/0.94× active; 0.94/0.86 uses). No card adds above +0.08 win rate (highest is Disguise +0.042 auto / +0.037 all). **Double or Nothing is the only card above 2× average use** (2.27×/2.37× active; 2.07×/2.16× including passive triggers; delta only +0.013/+0.014) — its cost is left to the other worker; raising it from 3 (e.g. to 4/common or rare) is the expected fix and it will drop below 2×. Every other card is ≤1.58× (active) / ≤1.44× (uses). Shield and Mirror have 0 active plays but 1.24–1.29 auto / 1.29–1.43 all triggers per game (use ratios 0.41–0.47).

Final costs/rarities used in tables (recommendation list in Part A/C): Peek 2 rare; Second guess 2 common; Shield 1 rare; Gag 2 rare; Pickpocket 2 rare; Swap 2 rare; Mirror 2 rare; Frame 2 rare; **Double or Nothing and Disguise excluded from this recommendation (other worker; simulated as 3/common and 3/rare)**.

### A. Ways to come back from last place (decided rules, final costs)

Definitions used:
- "Last" = all players tied at the lowest total at the start of a round, when not everyone is level. If several are tied for last, **all of them** get the benefit (same as the planned draw-2 rule); when everyone is level (including round 1) nobody is last and nobody gets it.
- E: last player gets **+1 energy** each round, added after the normal ramp/cap (so a last player can reach 6 energy on rounds when normal energy is 5). Sensible bots still reserve defense costs etc.
- T: last-third double. Active for a round when the leader's total at round start is at least two thirds of the target; target 10 → `leader * 3 >= 20`, i.e. leader has **7 or more points** before the round. In those rounds, a last-place player's right guess (picking the AI answer) gives **2 points** instead of 1 (extra +1; if they also played Double, the extras stack to 3).
- D: last player draws 2 cards and keeps 1 (planned baseline D=1); also run without it (D=0). Yes/no in table below.

Grid: all 8 combinations of D/E/T, auto and all, sensible cards-on, 2000 games/combo; averages over N=3..8. All 16 runs had energy≥4 and ≥5 in 100% of games and rounds ~6.33–6.41, so rounds/energy do not move.

| D | E | T | Mode | rounds | BG | LH | avg luck | LH / luck | per-N LH/luck range |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| 0 | 0 | 0 | auto | 6.39 | 0.560 | 0.040 | 0.203 | 0.199 | 0.144..0.287 |
| 0 | 0 | 0 | all | 6.41 | 0.540 | 0.048 | 0.203 | 0.234 | 0.169..0.286 |
| 0 | 0 | 1 | auto | 6.36 | 0.551 | 0.061 | 0.203 | 0.302 | 0.221..0.431 |
| 0 | 0 | 1 | all | 6.38 | 0.530 | 0.076 | 0.203 | 0.375 | 0.226..0.498 |
| 0 | 1 | 0 | auto | 6.39 | 0.553 | 0.042 | 0.203 | 0.206 | 0.166..0.288 |
| 0 | 1 | 0 | all | 6.41 | 0.533 | 0.050 | 0.203 | 0.246 | 0.190..0.320 |
| 0 | 1 | 1 | auto | 6.37 | 0.544 | 0.064 | 0.203 | 0.317 | 0.253..0.448 |
| 0 | 1 | 1 | all | 6.37 | 0.523 | 0.079 | 0.203 | 0.388 | 0.262..0.503 |
| 1 | 0 | 0 | auto | 6.39 | 0.550 | 0.048 | 0.203 | 0.236 | 0.177..0.276 |
| 1 | 0 | 0 | all | 6.40 | 0.530 | 0.056 | 0.203 | 0.275 | 0.207..0.346 |
| 1 | 0 | 1 | auto | 6.35 | 0.536 | 0.070 | 0.203 | 0.345 | 0.276..0.441 |
| 1 | 0 | 1 | all | 6.37 | 0.519 | 0.080 | 0.203 | 0.395 | 0.277..0.497 |
| 1 | 1 | 0 | auto | 6.37 | 0.543 | 0.051 | 0.203 | 0.253 | 0.208..0.311 |
| 1 | 1 | 0 | all | 6.39 | 0.526 | 0.060 | 0.203 | 0.296 | 0.233..0.338 |
| 1 | 1 | 1 | auto | 6.33 | 0.533 | 0.076 | 0.203 | 0.372 | 0.309..0.506 |
| 1 | 1 | 1 | all | 6.35 | 0.513 | 0.088 | 0.203 | 0.434 | 0.350..0.516 |

All three together (D1E1T1) per N:

| Mode | N | LH | luck | LH/luck | BG |
|---|---:|---:|---:|---:|---:|
| auto | 3 | 0.103 | 0.333 | 0.309 | 0.757 |
| auto | 4 | 0.126 | 0.250 | 0.506 | 0.582 |
| auto | 5 | 0.073 | 0.200 | 0.367 | 0.561 |
| auto | 6 | 0.059 | 0.167 | 0.356 | 0.482 |
| auto | 7 | 0.048 | 0.143 | 0.338 | 0.410 |
| auto | 8 | 0.043 | 0.125 | 0.340 | 0.405 |
| all | 3 | 0.162 | 0.333 | 0.487 | 0.738 |
| all | 4 | 0.129 | 0.250 | 0.516 | 0.566 |
| all | 5 | 0.070 | 0.200 | 0.350 | 0.549 |
| all | 6 | 0.066 | 0.167 | 0.398 | 0.454 |
| all | 7 | 0.050 | 0.143 | 0.353 | 0.379 |
| all | 8 | 0.050 | 0.125 | 0.400 | 0.396 |

Reading Part A:
- Planned baseline D1E0T0: LH/luck 0.236 auto / 0.275 all. Removing planned draw2 (D0E0T0) drops to 0.199 / 0.234, so draw2 adds ~0.04 of luck ratio.
- E alone (D1E1T0): 0.253 / 0.296 (+0.017 / +0.021 over baseline) — extra energy is very weak.
- T alone (D1E0T1): 0.345 / 0.395 (+0.109 / +0.120) — by far the strongest single addition.
- All three D1E1T1: 0.372 / 0.434; per-N ranges 0.309–0.506 auto and 0.350–0.516 all. That is still **below the goal of about 0.5–0.667 of luck on average** in both modes; only all-mode N=3/4 (0.487/0.516) and auto N=4 (0.506) reach about half of luck. Larger tables stay around 0.31–0.40 of luck.
- Best guesser still wins clearly most often in every combination: BG 0.513–0.533 with all three together (vs average luck 0.203) and above luck at every N (see per-N: e.g. auto N=8 BG 0.405 vs luck 0.125; all N=8 0.396 vs 0.125).
- **Recommendation: none of the three makes last-at-half reach about half to two thirds of luck.** The strongest single change is T (last-third double) alone (0.345/0.395), and the best overall is all three together (0.372/0.434), still short; so there is no smallest change that reaches the goal. If a smaller rule footprint is preferred despite missing the goal, T alone is the best single; if adopting all three, the target is still not met, especially for 5–8 players. (Adding stronger/larger comeback help would need a new rule not in this list.)

### C. Values recommended for config/cards.php (name and number)

Decided rules:
- `energy.start = 2`, `energy.step = 1`, `energy.max = 5`
- `default_target = 10` (cards on); cards-off target 5
- `disguise_once_per_round = true` (first in seat order; others return to hand)
- `disguise.min_players = 4`
- `gag_words_limit_on = 5`, `gag_words_limit_off = 3`
- `shield_mirror.automatic = true` (from hand; Mirror before Shield; energy paid then; used up)
- `swap.preview = true`
- cards rulesets: `all` and `auto` only (`one` off)
- `last_place.draw = 2`, `last_place.keep = 1`
- comeback additions: `last_energy_bonus = false`, `last_third_bonus = false` (none reaches the last-half goal as shown above; keep only planned draw2)

Final card costs / weights (common weight 3, rare weight 1; from the threshold check above):
- `peek`: cost 2, weight 1
- `second`: cost 2, weight 3
- `shield`: cost 1, weight 1
- `gag`: cost 2, weight 1
- `pickpocket`: cost 2, weight 1
- `swap`: cost 2, weight 1
- `mirror`: cost 2, weight 1
- `frame`: cost 2, weight 1
- Double or Nothing and Disguise: left out of this recommendation (other worker). For reference, this simulation used `double` cost 3 weight 3 and `disguise` cost 3 weight 1; Double is the only remaining card over 2× average use (2.1× with triggers), so the other worker's cost change should land on that.

### Skill range, stronger T, and capped E (decided rules follow-up)

All runs here use decided rules, sensible cards-on, modes `auto`/`all`, N=3..8, 2000 games/combo, 3 workers, both **final costs** (`F`) and **starting costs** (`S`). Skill sets: `full` = 0.1..0.9 (as before), `narrow` = 0.3..0.7, `mid` = 0.4..0.6, `equal` = all players at 0.5 for both skills (best guesser not applicable there). `D` = planned last-place draw 2 keep 1 (on below except ET1 includes E; all runs here have D=1). `E` = last player +1 energy each round, now **capped at 5** as the rule says (the earlier grid had let E reach 6). `T1` = original T: last player right guess counts 2 (+1 extra) once leader has two thirds of target (7 of 10). `T_half1` = T active once leader has half target (5 of 10), +1 extra. `T_half2` = T from half target onward, +2 extra (right guess counts 3).

| Cost | Skills | Scenario | auto LH/luck (per-N) | all LH/luck (per-N) | auto BG | all BG |
|---|---|---|---:|---:|---:|---:|
| F | narrow | D1E0T0 (base) | 0.409 (0.291..0.467) | 0.411 (0.307..0.491) | 0.368 | 0.366 |
| F | narrow | D1E0T1 (T1) | **0.555 (0.377..0.643)** | **0.609 (0.413..0.754)** | 0.369 | 0.365 |
| F | narrow | D1E1T1 (E capped5 + T1) | 0.547 (0.370..0.636) | 0.619 (0.416..0.756) | 0.365 | 0.363 |
| S | narrow | D1E0T0 (base) | 0.356 (0.336..0.391) | 0.363 (0.331..0.398) | 0.331 | 0.339 |
| S | narrow | D1E0T1 (T1) | **0.568 (0.489..0.677)** | **0.569 (0.479..0.640)** | 0.335 | 0.338 |
| S | narrow | D1E1T1 (E capped5 + T1) | 0.556 (0.441..0.662) | 0.594 (0.494..0.677) | 0.329 | 0.327 |
| F | mid | D1E0T0 (base) | 0.439 (0.301..0.515) | 0.427 (0.345..0.526) | 0.294 | 0.283 |
| F | mid | D1E0T1 (T1) | **0.603 (0.399..0.728)** | **0.654 (0.441..0.861)** | 0.297 | 0.287 |
| F | mid | D1E1T1 (E capped5 + T1) | 0.602 (0.436..0.694) | 0.657 (0.489..0.832) | 0.297 | 0.286 |
| S | mid | D1E0T0 (base) | 0.383 (0.318..0.453) | 0.369 (0.335..0.417) | 0.265 | 0.274 |
| S | mid | D1E0T1 (T1) | **0.611 (0.490..0.735)** | **0.598 (0.487..0.705)** | 0.276 | 0.281 |
| S | mid | D1E1T1 (E capped5 + T1) | 0.617 (0.520..0.706) | 0.635 (0.516..0.712) | 0.269 | 0.280 |
| F | equal | D1E0T0 (base) | 0.453 (0.361..0.526) | 0.439 (0.333..0.491) | n/a | n/a |
| F | equal | D1E0T1 (T1) | 0.592 (0.453..0.686) | 0.601 (0.436..0.710) | n/a | n/a |
| F | equal | D1E1T1 (E capped5 + T1) | 0.586 (0.441..0.679) | 0.607 (0.417..0.711) | n/a | n/a |
| S | equal | D1E0T0 (base) | 0.384 (0.356..0.402) | 0.360 (0.290..0.421) | n/a | n/a |
| S | equal | D1E0T1 (T1) | 0.595 (0.477..0.701) | 0.597 (0.488..0.709) | n/a | n/a |
| S | equal | D1E1T1 (E capped5 + T1) | 0.602 (0.497..0.710) | 0.580 (0.431..0.700) | n/a | n/a |

Full-range reference (same runs): base F 0.236 auto / 0.275 all, S 0.251 / 0.255; T1 F 0.345 / 0.395, S 0.400 / 0.425; ET1 (E capped 5) F 0.335 / 0.391, S 0.401 / 0.440. (Earlier Part A grid with E able to reach 6 had F ET1 0.372 / 0.434; capped E is lower and, if anything, slightly lowers the result, so the earlier “none reaches the goal” conclusion is unchanged.)

**Stronger T versions** (D=1, E=0):

| Cost | Skills | Scenario | Mode | LH/luck (per-N) | BG |
|---|---|---|---:|---:|---:|
| F | full | T_half1 (half target, +1) | auto | 0.499 (0.371..0.697) | 0.527 |
| F | full | T_half1 | all | 0.554 (0.426..0.633) | 0.508 |
| F | full | T_half2 (half target, +2) | auto | 0.756 (0.612..0.946) | 0.485 |
| F | full | T_half2 | all | 0.814 (0.627..0.951) | 0.462 |
| S | full | T_half1 | auto | 0.587 (0.424..0.811) | 0.465 |
| S | full | T_half1 | all | 0.624 (0.526..0.722) | 0.444 |
| S | full | T_half2 | auto | 0.813 (0.624..1.075) | 0.426 |
| S | full | T_half2 | all | 0.886 (0.728..1.030) | 0.412 |
| F | narrow | T_half1 (half target, +1) | auto | 0.734 (0.663..0.796) | 0.366 |
| F | narrow | T_half1 | all | 0.792 (0.621..0.921) | 0.359 |
| F | narrow | T_half2 (half target, +2) | auto | 0.997 (0.921..1.035) | 0.350 |
| F | narrow | T_half2 | all | 1.021 (0.825..1.138) | 0.341 |
| S | narrow | T_half1 | auto | 0.769 (0.672..0.953) | 0.322 |
| S | narrow | T_half1 | all | 0.767 (0.632..0.856) | 0.329 |
| S | narrow | T_half2 | auto | 1.001 (0.844..1.174) | 0.315 |
| S | narrow | T_half2 | all | 1.038 (0.874..1.204) | 0.320 |

**E alone with energy capped at 5** (D=1, no T): full range F 0.226 auto / 0.271 all (BG 0.543/0.531), S 0.254 / 0.275 (BG 0.482/0.472); narrow range F 0.403 / 0.413 (BG 0.365/0.367), S 0.348 / 0.381 (BG 0.329/0.327). E alone adds essentially nothing (and ET1 adds nothing over T1); every E run here is capped at 5.

**Answer — smallest change reaching half to two thirds of luck at the 0.3–0.7 range:** **T1 alone with the planned draw2 (D1E0T1)**, i.e. keep the original last-third double (right guess counts 2 once the leader has two thirds of the target, 7 of 10), with **no extra last-place energy**. At narrow range it lands in the band for **both cost sets and both modes**: final 0.555 auto / 0.609 all, starting 0.568 auto / 0.569 all; the added `mid` 0.4–0.6 range gives the same answer (final 0.603 / 0.654, starting 0.611 / 0.598; base is only 0.439 / 0.427 final and 0.383 / 0.369 starting, ET1 0.602 / 0.657 final and 0.617 / 0.635 starting), with the all-mode final 0.654 close to the 2/3 upper edge. Both stronger T versions overshoot at 0.3–0.7 (T_half1 0.734–0.792 final / 0.767–0.769 starting; T_half2 ~1.0× luck), so they are too much. The skill range is clearly part of the earlier failure: at equal skills even the base is 0.44–0.45 final (0.36–0.38 starting) and T1 reaches 0.59–0.60; at 0.3–0.7 base is 0.41 final / 0.36 starting and T1 reaches the band; at 0.4–0.6 base is 0.43–0.44 final / 0.37–0.38 starting and T1 reaches the band; at full 0.1–0.9 T1 still only reaches 0.35–0.40 final (0.40–0.43 starting). Best guesser with narrow T1 stays above luck in every N (auto/all avg 0.369/0.365 final vs luck 0.203; 0.335/0.338 starting vs 0.203; per-N all above 1/N), and at mid T1 it is 0.297/0.287 final and 0.276/0.281 starting vs 0.203. Caveat: per-N spread at narrow T1 is still wide (auto 0.377–0.643 final, all 0.413–0.754 final), and mid T1 ranges 0.399–0.728 auto / 0.441–0.861 all final, so individual table sizes can sit just outside the band even when the average is inside; no best-guesser number exists for equal players. **Correction:** these single-seed pre-fix numbers are superseded for the last-player table and per-card gains by the 3-seed starting-costs + Peek 2 rare rerun under "Corrections from independent check" at the top of this file.

---

Older pre-DECIDED report follows (see §7 for its legacy flags):

Pre-DECIDED run settings: modes `one` and `auto`, 2000 games per combination, 3–8 players, conditions `none` (cards off), `sensible` (cards on, sensible strategy), `random` (cards on, random strategy), seed 12345, worker threads (old run used 4). `node --test tools/cards-sim/` runs the pure-rule tests. Two consecutive default runs produce byte-identical output.

All tables below are from the **balanced (final) costs/rarities** unless labelled "before". Only numbers shown in the tables are claimed.

## What was modelled

### Real game rules used (app/Game/Scoring.php, app/Models/Round.php)

- Points: each voter who picks the AI's answer gets 1 point; each voter who picks a human answer gives 1 point to that answer's writer. No guess / self guess, no point.
- Modes simulated:
  - `one` (Scoring ruleset `one`): one asker asks, the other N−1 players answer plus the AI, and **only the asker votes** (N answers pickable). Points per round = 1 (plus card effects).
  - `auto` (Scoring ruleset `auto`): no asker, everyone answers plus the AI, and everyone votes (N+1 answers, each voter excludes own answer → N pickable). Points per round = N (plus card effects).
- Game end: first round after which `max(total) >= 5` (`Scoring::DEFAULT_TARGET`); every player tied at the highest total wins (shared win; `Scoring::winners`). Totals are clamped at 0 after a round (mockup Double-loss rule).
- Askers in `one` rotate round-robin (equal share per player). The real spec selects lowest score; the mockup uses a fixed order. Round-robin was used for symmetry; this is an assumption.

### Mockup vs real scoring — differences written down

1. **Mode set**: the mockup has no "only the asker guesses" mode; its "asker" screen lets everyone vote (close to Scoring ruleset `all`). This simulation implements the real `one` and `auto` rulesets. Consequence: in `one`, **Peek and Second guess have no effect** (the asker cannot play them; non-askers do not vote; Second guess has no other voters' votes to see). They are never played by the sensible strategy; random plays them only because they are legal. This is a rule-level issue, not a cost issue.
2. **Vote model**: mockup `botVotes()` uses `r() < skill` to pick the AI regardless of option count, and only 85 % of the time restricts to duplicate answers. Here skills are normalized against chance level (`P_AI = 1/M + g(1 − 1/M)`), and Disguise always restricts every voter to the identical AI-text copies (task: "everybody knows the AI is one of the two"). A disguised voter also knows their own copy is the AI's text, so with one Disguise the remaining AI copy is certain.
3. **Mockup card rules kept**: Shield/Mirror first; then Peek, Gag, Disguise, Swap, Frame, Second guess, Double, Pickpocket; Mirror bounces one attack per Mirror; Shield stops one attack (including a bounced attack on its owner); Swap swaps writers' names and fizzles if either player already swapped; Frame redirects votes on the target's answer to the framer, first frame per victim counts; Pickpocket steals a random card after points; asker cannot play Disguise/Peek/Swap; Gag/Swap/Frame cannot target the asker, Pickpocket can; one attack per target per round and no same target two rounds in a row; one Swap per player per round; Double right = 2 pts, wrong = −1 (writer still gets +1); Disguise overrides Gag.
4. **Points moved** in mockup (Block/Frames aside) agrees with Scoring: user picked AI → voter point; picked human → writer point; self-scorer skipped. Scoring.php has no negative points; the −1 Double loss and clamp at 0 come from the mockup card rule and were kept.
5. **Draws/hands**: mockup bots start with 2 cards, humans with 3; here every player starts with 2 (`START_HAND`). Task's "last place draws 2 and keeps 1" is implemented directly (mockup bot code added both and trimmed); sensible keeps the higher-cost card, random picks one at random. Hand overflow uniformly discards the lowest-cost card (sensible) or a random card (random); mockup draw drops cheapest and pickpocket drops oldest. Word limit switch (off by default in the repo) is not modelled; Gag is modelled as "short answer looks human".
6. **Skills** (fixed roster per N, same for all seeds and conditions):
   - `g_i = 0.1 + 0.8·i/(N−1)` for player i=0..N−1; `w_i` is a fixed deterministic permutation of the same 0.1..0.9 grid (independent of `g`), so "same skill without it" is exact per player.
   - Base chance to spot AI for M pickable answers: `P_AI(g,M) = 1/M + g·(1 − 1/M)`.
   - Human weight: `weight(i) = 1 + 2·w_i`; on a miss, `P(human i) = (1 − P_AI)·weight(i) / Σweight`.
   - **Peek**: removes the peeked human answer from the voter's pickable set (known human) → M (or K) − 1.
   - **Disguise**: C = 1 + #disguised identical AI-text copies; voter restricts to the K pickable copies, uses `P_AI(g,K) = 1/K + g(1 − 1/K)`, other copies split the rest equally. A disguised voter excludes own copy (K = C−1; K=1 with one disguise → certain AI).
   - **Gag**: gagged human weight multiplied by `GAG_WEIGHT_MULT = 0.2`, then AI/human pseudo-probabilities renormalised (so Gag lowers that answer's chance of being taken for the AI and raises AI/other humans). Disguise overrides Gag.
   - **Second guess**: after first votes, a second-guesser switches to the most-voted answer among OTHER voters' first votes (excluding own answer; ties by shuffled slot order; only if count > 0).
   - **Double**: right (AI) +2 total; wrong (human) voter −1, writer still +1; raw effect attributed.
   - Card draw weights: common 3, rare 1 (mockup: rare drawn about a third as often).
   - `NUMBERS` in `rules.mjs` is the single numbers block (energy max 5, hand 4, start hand 2, target 5, skill range 0.1–0.9, `WRITE_WEIGHT_K=2`, `GAG_WEIGHT_MULT=0.2`, strategy estimates, caps). Card costs/rarities are in `DEFAULT_CARDS`.

### Metric definitions

- **Best guesser**: player with max `g` in the roster. Win = in `Scoring::winners` (shared wins count for every tied winner). Because auto mode has 14–26 % shared-win games, symmetric luck slightly exceeds 1/N; the literal `1/N` baseline from the task is shown and the tie rate is shown in Table 3.
- **Last at half**: after `floor(rounds/2)` completed rounds (with the game's final round count), players at the minimum total when not everyone is level; win rate is over player-games (ties for last each count). Games all-level at half are excluded.
- **Per-card "held %"**: share of all player-rounds where the card is in the player's hand after the round draw.
- **"playable/held"**: share of held player-rounds where the card is rules-playable at round start (enough energy, legal target, asker/duplicate/lastHit restrictions).
- **"played/playable"**: share of playable player-rounds where at least one copy was played.
- **"ratio"**: card plays per game divided by the average plays per game across the 10 cards (sensible/random cards-on, summed over N=3..8).
- **Win-rate delta**: win rate of player-games where that player used the card at least once (cards on) minus the same player's win rate in cards-off games (same mode, same N, fixed same skills). "wUsed"/"wBase" show both parts.
- **Points moved/play**: direct scored points attributed per card play: Double = raw net change to voter (+1 extra right / −1 wrong, before 0 clamp); Frame = points redirected to framer; Swap = awarded points whose recipient changed because of names (counted once per changed step); Disguise = awarded points scored on a disguised AI-text copy. Other cards have 0 direct scoring change; their effect is in the voting probability / card theft and appears in win delta.
- **Decided by a card in the last round**: final round re-scored with all cards removed using the same voter uniform draws and display slots; share of games where the winner set differs from the actual winner set.

---

## Table 1 — Best guesser and last at half

Seed 12345, 2000 games per combination. `BG` = best guesser win rate; `LH` = last-at-half win rate; `half luck` = 1/(2N).

### Mode `one` (only asker votes)

| N | luck | half luck | BG cards off | BG cards sensible | BG cards random | LH cards off | LH cards sensible | LH cards random |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 0.333 | 0.167 | 0.660 | 0.690 | 0.653 | 0.064 | 0.148 | 0.116 |
| 4 | 0.250 | 0.125 | 0.549 | 0.534 | 0.519 | 0.064 | 0.095 | 0.076 |
| 5 | 0.200 | 0.100 | 0.295 | 0.421 | 0.351 | 0.050 | 0.055 | 0.049 |
| 6 | 0.167 | 0.083 | 0.420 | 0.400 | 0.355 | 0.031 | 0.028 | 0.029 |
| 7 | 0.143 | 0.071 | 0.352 | 0.369 | 0.321 | 0.020 | 0.015 | 0.017 |
| 8 | 0.125 | 0.063 | 0.209 | 0.277 | 0.241 | 0.015 | 0.010 | 0.015 |

### Mode `auto` (nobody asks, everyone answers and guesses)

| N | luck | half luck | BG cards off | BG cards sensible | BG cards random | LH cards off | LH cards sensible | LH cards random |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 0.333 | 0.167 | 0.743 | 0.738 | 0.654 | 0.036 | 0.057 | 0.065 |
| 4 | 0.250 | 0.125 | 0.635 | 0.602 | 0.549 | 0.037 | 0.048 | 0.054 |
| 5 | 0.200 | 0.100 | 0.370 | 0.505 | 0.349 | 0.035 | 0.046 | 0.052 |
| 6 | 0.167 | 0.083 | 0.504 | 0.527 | 0.444 | 0.021 | 0.032 | 0.033 |
| 7 | 0.143 | 0.071 | 0.457 | 0.443 | 0.403 | 0.022 | 0.026 | 0.027 |
| 8 | 0.125 | 0.063 | 0.287 | 0.403 | 0.269 | 0.014 | 0.022 | 0.024 |

The best guesser wins clearly more often than luck in every combination, with or without cards. The last player at half is below half of luck everywhere in both modes (closest: `one` N=3 sensible 0.148 vs half-luck 0.167; `auto` stays much lower). See §4 for why and what was tried.

---

## Table 2 — Per-card numbers (sensible strategy, cards on)

### Mode `one`

| Card | held % | playable / held | played / playable | plays/game | ratio to avg | used player-games | wUsed | wBase same skill | win delta | moved/play |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| peek | 54.1% | 77% | 0% | 0.00 | 0.00 | 0 | — | — | — | — |
| second | 54.1% | 93% | 0% | 0.00 | 0.00 | 0 | — | — | — | — |
| shield | 5.3% | 100% | 64% | 2.24 | 0.74 | 21,555 | 0.214 | 0.195 | 0.019 | 0.00 |
| double | 77.6% | 88% | 11% | 4.81 | 1.60 | 38,820 | 0.294 | 0.252 | 0.043 | 0.56 |
| gag | 9.1% | 83% | 75% | 3.62 | 1.20 | 31,485 | 0.182 | 0.182 | −0.000 | 0.00 |
| pickpocket | 7.9% | 81% | 90% | 3.66 | 1.22 | 32,428 | 0.183 | 0.182 | 0.001 | 0.00 |
| swap | 12.7% | 73% | 46% | 2.79 | 0.93 | 24,629 | 0.191 | 0.174 | 0.017 | 0.12 |
| mirror | 7.5% | 80% | 97% | 3.71 | 1.23 | 32,162 | 0.186 | 0.182 | 0.004 | 0.00 |
| disguise | 15.3% | 63% | 92% | 5.63 | 1.87 | 42,386 | 0.173 | 0.172 | 0.001 | 0.20 |
| frame | 8.5% | 82% | 81% | 3.63 | 1.21 | 31,629 | 0.192 | 0.182 | 0.010 | 0.06 |

Peek and Second guess are structurally dead in `one` (held a lot, playable, 0 % played by sensible, no win delta possible); see §4.

### Mode `auto`

| Card | held % | playable / held | played / playable | plays/game | ratio to avg | used player-games | wUsed | wBase same skill | win delta | moved/play |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| peek | 53.9% | 73% | 19% | 1.26 | 1.01 | 13,652 | 0.237 | 0.256 | −0.018 | 0.00 |
| second | 53.3% | 72% | 20% | 1.29 | 1.03 | 12,535 | 0.114 | 0.079 | 0.035 | 0.00 |
| shield | 17.0% | 100% | 40% | 1.27 | 1.01 | 13,562 | 0.224 | 0.231 | −0.007 | 0.00 |
| double | 57.5% | 42% | 32% | 1.30 | 1.03 | 14,321 | 0.472 | 0.383 | 0.090 | 0.67 |
| gag | 17.9% | 68% | 66% | 1.39 | 1.10 | 15,399 | 0.189 | 0.218 | −0.029 | 0.00 |
| pickpocket | 20.0% | 72% | 40% | 1.00 | 0.80 | 11,260 | 0.204 | 0.229 | −0.025 | 0.00 |
| swap | 21.2% | 73% | 20% | 0.54 | 0.43 | 6,114 | 0.169 | 0.159 | 0.011 | 0.32 |
| mirror | 16.8% | 67% | 75% | 1.44 | 1.14 | 15,809 | 0.210 | 0.227 | −0.017 | 0.00 |
| disguise | 22.7% | 41% | 93% | 1.50 | 1.19 | 17,098 | 0.271 | 0.200 | 0.071 | 0.68 |
| frame | 16.2% | 65% | 88% | 1.58 | 1.26 | 17,275 | 0.228 | 0.219 | 0.009 | 0.16 |

### Random strategy comparison (cards on)

Play frequencies under random are driven by draw weights (common ~1.87× avg, rare ~0.62× in `one`; in `auto` second is 2.03× avg because cost 2 fits almost any turn, peek 1.97×, commons ~1.1–1.2×). Win deltas are flat in both modes except Double (+0.099 auto) and Disguise (+0.152 auto).

| Card | `one` plays/game | `one` ratio | `one` delta | `one` moved/play | `auto` plays/game | `auto` ratio | `auto` delta | `auto` moved/play |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| peek | 16.08 | 1.86 | −0.002 | 0.00 | 2.75 | 1.97 | −0.014 | 0.00 |
| second | 16.27 | 1.88 | −0.002 | 0.00 | 2.83 | 2.03 | 0.004 | 0.00 |
| shield | 5.46 | 0.63 | −0.003 | 0.00 | 1.61 | 1.16 | −0.003 | 0.00 |
| double | 16.22 | 1.87 | 0.004 | 0.06 | 1.53 | 1.10 | 0.099 | 0.30 |
| gag | 5.45 | 0.63 | −0.004 | 0.00 | 0.96 | 0.69 | −0.010 | 0.00 |
| pickpocket | 5.46 | 0.63 | −0.001 | 0.00 | 0.94 | 0.67 | −0.018 | 0.00 |
| swap | 5.35 | 0.62 | −0.005 | 0.11 | 0.94 | 0.68 | −0.020 | 0.38 |
| mirror | 5.48 | 0.63 | −0.004 | 0.00 | 0.94 | 0.68 | −0.005 | 0.00 |
| disguise | 5.35 | 0.62 | 0.011 | 0.21 | 0.50 | 0.36 | 0.152 | 0.82 |
| frame | 5.44 | 0.63 | 0.001 | 0.06 | 0.94 | 0.67 | 0.019 | 0.21 |

### Energy reached 4 and 5 (cards on, sensible)

Energy in round r is `min(r, 5)`, so reaching energy 4/5 = game lasted ≥4/5 rounds.

| N | `one` energy 4 | `one` energy 5 | `auto` energy 4 | `auto` energy 5 |
|---:|---:|---:|---:|---:|
| 3 | 100% | 99% | 48% | 4% |
| 4 | 100% | 100% | 43% | 1% |
| 5 | 100% | 100% | 32% | 0% |
| 6 | 100% | 100% | 23% | 0% |
| 7 | 100% | 100% | 14% | 0% |
| 8 | 100% | 100% | 11% | 0% |

In `auto`, 2–4 rounds is normal, so energy 4/5 is rare (cost-4 cards are nearly unplayable there before tuning); in `one`, energy 5 is reached in essentially every game.

---

## Table 3 — Rounds, last-round card decisions, ties

| Mode | N | rounds cards off | rounds sensible | rounds random | decided last card sensible | decided last card random | shared wins sensible |
|---|---:|---:|---:|---:|---:|---:|---:|
| one | 3 | 9.39 | 7.37 | 8.27 | 44% | 31% | 0% |
| one | 4 | 12.12 | 8.81 | 10.48 | 53% | 31% | 0% |
| one | 5 | 14.41 | 10.48 | 12.35 | 54% | 35% | 0% |
| one | 6 | 15.76 | 11.46 | 14.13 | 58% | 33% | 0% |
| one | 7 | 17.61 | 12.96 | 15.70 | 60% | 36% | 0% |
| one | 8 | 19.00 | 14.01 | 17.23 | 63% | 36% | 0% |
| auto | 3 | 3.48 | 3.48 | 3.51 | 44% | 40% | 14% |
| auto | 4 | 3.41 | 3.40 | 3.41 | 54% | 51% | 20% |
| auto | 5 | 3.29 | 3.26 | 3.24 | 60% | 56% | 21% |
| auto | 6 | 3.10 | 3.12 | 3.10 | 58% | 56% | 23% |
| auto | 7 | 2.98 | 2.97 | 3.00 | 60% | 59% | 22% |
| auto | 8 | 2.82 | 2.89 | 2.90 | 65% | 61% | 26% |

Ties are 0 % in `one` (only one point per round, no ties at 5 in these runs) and 14–26 % in `auto`; shared wins are counted as a win for every tied winner.

---

## 4. Balance tuning

Starting costs/rarities from the mockup were `peek 1, second 1, shield 1, double 2, gag 2, pickpocket 2, swap 3, mirror 3, disguise 4, frame 4`; rare = `gag, pickpocket, swap, mirror, frame`.

### Before / after — headline numbers (sensible, cards on)

| Mode | N | BG cards off | BG before | BG after | luck | LH cards off | LH before | LH after | half luck |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| one | 3 | 0.660 | 0.698 | 0.690 | 0.333 | 0.064 | 0.100 | 0.148 | 0.167 |
| one | 4 | 0.549 | 0.528 | 0.534 | 0.250 | 0.064 | 0.076 | 0.095 | 0.125 |
| one | 5 | 0.295 | 0.446 | 0.421 | 0.200 | 0.050 | 0.049 | 0.055 | 0.100 |
| one | 6 | 0.420 | 0.392 | 0.400 | 0.167 | 0.031 | 0.027 | 0.028 | 0.083 |
| one | 7 | 0.352 | 0.350 | 0.369 | 0.143 | 0.020 | 0.017 | 0.015 | 0.071 |
| one | 8 | 0.209 | 0.336 | 0.277 | 0.125 | 0.015 | 0.011 | 0.010 | 0.063 |
| auto | 3 | 0.743 | 0.657 | 0.738 | 0.333 | 0.036 | 0.127 | 0.057 | 0.167 |
| auto | 4 | 0.635 | 0.522 | 0.602 | 0.250 | 0.037 | 0.097 | 0.048 | 0.125 |
| auto | 5 | 0.370 | 0.478 | 0.505 | 0.200 | 0.035 | 0.047 | 0.046 | 0.100 |
| auto | 6 | 0.504 | 0.496 | 0.527 | 0.167 | 0.021 | 0.039 | 0.032 | 0.083 |
| auto | 7 | 0.457 | 0.491 | 0.443 | 0.143 | 0.022 | 0.036 | 0.026 | 0.071 |
| auto | 8 | 0.287 | 0.391 | 0.403 | 0.125 | 0.014 | 0.031 | 0.022 | 0.063 |

### Before / after — per card, sensible (mode `one`)

| Card | before cost/rare | after cost/rare | before ratio | after ratio | before delta | after delta |
|---|---:|---:|---:|---:|---:|---:|
| peek | 1 / C | 2 / C | 0.00 | 0.00 | — | — |
| second | 1 / C | 2 / C | 0.00 | 0.00 | — | — |
| shield | 1 / C | 1 / R | 1.86 | 0.74 | 0.004 | 0.019 |
| double | 2 / C | 3 / C | 0.91 | 1.60 | 0.065 | 0.043 |
| gag | 2 / R | 2 / R | 0.84 | 1.20 | −0.007 | −0.000 |
| pickpocket | 2 / R | 2 / R | 0.85 | 1.22 | −0.003 | 0.001 |
| swap | 3 / R | 2 / R | 0.69 | 0.93 | 0.009 | 0.017 |
| mirror | 3 / R | 2 / R | 0.94 | 1.23 | −0.013 | 0.004 |
| disguise | 4 / C | 3 / R | 2.93 | 1.87 | −0.002 | 0.001 |
| frame | 4 / R | 2 / R | 0.99 | 1.21 | −0.016 | 0.010 |

### Before / after — per card, sensible (mode `auto`)

| Card | before cost/rare | after cost/rare | before ratio | after ratio | before delta | after delta |
|---|---:|---:|---:|---:|---:|---:|
| peek | 1 / C | 2 / C | 2.32 | 1.01 | −0.000 | −0.018 |
| second | 1 / C | 2 / C | 1.17 | 1.03 | 0.051 | 0.035 |
| shield | 1 / C | 1 / R | 2.47 | 1.01 | −0.003 | −0.007 |
| double | 2 / C | 3 / C | 1.45 | 1.03 | 0.094 | 0.090 |
| gag | 2 / R | 2 / R | 0.85 | 1.10 | −0.025 | −0.029 |
| pickpocket | 2 / R | 2 / R | 0.64 | 0.80 | −0.023 | −0.025 |
| swap | 3 / R | 2 / R | 0.23 | 0.43 | −0.004 | 0.011 |
| mirror | 3 / R | 2 / R | 0.51 | 1.14 | −0.041 | −0.017 |
| disguise | 4 / C | 3 / R | 0.32 | 1.19 | 0.086 | 0.071 |
| frame | 4 / R | 2 / R | 0.04 | 1.26 | 0.012 | 0.009 |

Final costs/rarities: **`peek 2 C, second 2 C, shield 1 R, double 3 C, gag 2 R, pickpocket 2 R, swap 2 R, mirror 2 R, disguise 3 R, frame 2 R`** (C = common weight 3, R = rare weight 1).

### Every step tried

All individual trials were run on the initial config; cumulative steps C1–C5/Y1–Y3 are on top of the noted predecessor. Columns show sensible-mode max ratio (card), sensible win-delta range (highest card), and mean last-at-half win rate over N=3..8 (`LHavg`). All runs use 2000 games/combo, seed 12345.

| Trial | Change | `one` sensitive outcome | `auto` sensible outcome | Decision |
|---|---|---|---|---|
| initial | starting costs/rarities | maxRatio disguise 2.93; delta −0.016..0.065 (double); LHavg 0.047 | maxRatio shield 2.47; delta −0.041..0.094 (double); LHavg 0.063 | baseline |
| 1 | shield cost 1→2 | maxRatio disguise 2.76; shield ratio 1.86→2.33; delta −0.018..0.067; LHavg 0.048 | maxRatio peek 2.38; shield ratio 2.47→1.81; delta −0.037..0.092; LHavg 0.062 | rejected (worse in `one`) |
| 2 | peek cost 1→2 | maxRatio disguise 3.05; delta −0.017..0.071; LHavg 0.048 | maxRatio shield 2.77; peek ratio 2.32→1.32; delta −0.036..0.097; LHavg 0.058 | kept |
| 3 | disguise 4/C → 2/R | maxRatio shield 2.26; disguise 2.93→1.06; delta −0.012..0.054; LHavg 0.046 | maxRatio shield 2.40; disguise 0.32→0.91; delta −0.055..0.130 (disguise); LHavg 0.071 | rejected (auto delta too high) |
| 4 | frame 4/R → 2/R | maxRatio disguise 2.97; frame 0.99→0.85; delta −0.013..0.061; LHavg 0.047 | maxRatio shield 2.30; frame 0.04→0.85; delta −0.040..0.099; LHavg 0.062 | kept |
| 5 | double cost 2→3 | maxRatio disguise 3.01; double ratio 0.91; delta −0.015..0.058; LHavg 0.058 | maxRatio shield 2.58; double 1.45→0.98; delta −0.046..0.097; LHavg 0.048 | later kept |
| 6 | double common→rare | maxRatio disguise 3.06; delta −0.012..0.113 (double); LHavg 0.049 | maxRatio shield 2.64; delta −0.019..0.127 (double); LHavg 0.055 | rejected (delta rose) |
| 7 | shield common→rare | maxRatio disguise 3.40; shield 1.86→0.70; delta −0.016..0.064; LHavg 0.048 | maxRatio peek 2.72; shield 2.47→0.98; delta −0.037..0.090; LHavg 0.064 | kept |
| 8 | swap cost 3→2 | maxRatio disguise 2.91; delta −0.015..0.061; LHavg 0.049 | maxRatio shield 2.42; swap 0.23→0.42; delta −0.040..0.093; LHavg 0.063 | kept |
| 9 | disguise 4/C → 3/R | maxRatio shield 2.26; disguise 2.93→1.18; delta −0.013..0.056; LHavg 0.046 | maxRatio shield 2.41; disguise 0.32→0.72; delta −0.063..0.107; LHavg 0.068 | kept (less delta than 2/R) |
| 10 | mirror cost 3→2 (on C1) | maxRatio disguise 1.67; mirror delta −0.008; LHavg 0.047 | maxRatio double 1.65; delta −0.045..0.091; LHavg 0.063 | kept (delta improved) |
| 11 | second cost 1→2 | (on C1) maxRatio mirror 1.74; delta −0.013..0.069; LHavg 0.045 | maxRatio double 1.87; delta −0.073..0.100; LHavg 0.045 | kept |
| 12 | peek rare trial | (C2b) maxRatio mirror 1.59; delta −0.011..0.046; LHavg 0.045 | maxRatio double 1.84; delta −0.074..0.083; LHavg 0.063 | rejected (kept common in final) |
| C1 | peek2, shieldR, frame2R, swap2, disguise3R | maxRatio mirror 1.61; delta −0.013..0.054; LHavg 0.047 | maxRatio double 1.73; delta −0.067..0.086; LHavg 0.062 | accepted base |
| C2a | C1 + second cost 2 | maxRatio mirror 1.74; delta −0.013..0.069; LHavg 0.045 | maxRatio double 1.87; delta −0.073..0.100; LHavg 0.045 | merged |
| C2c | C1 + second2 + peek2R | maxRatio mirror 1.74; delta −0.011..0.056; LHavg 0.044 | maxRatio double 2.01; delta −0.074..0.100; LHavg 0.047 | merged |
| C3 | C2c + mirror cost 2 | maxRatio disguise 1.80; delta −0.006..0.053; LHavg 0.045 | maxRatio double 1.91; delta −0.042..0.103; LHavg 0.047 | merged |
| C4 | C3 + double cost 3 | maxRatio disguise 1.89; delta 0.001..0.038; LHavg 0.057 | maxRatio frame 1.43; delta −0.027..0.098; LHavg 0.036 | merged |
| C5 | C4 + peek common (final) | maxRatio disguise 1.87; delta −0.000..0.043; LHavg 0.058 | maxRatio frame 1.26; delta −0.029..0.090; LHavg 0.039 | **final** |
| Y1 | C5 + second cost 1 | maxRatio disguise 1.73; delta −0.002..0.043; LHavg 0.060 | maxRatio second 1.45; delta −0.026..0.077; LHavg 0.051; random second ratio 2.76 | rejected (random usage >2, deltas worse) |
| Y2 | C5 + double cost 2 | maxRatio disguise 1.82; delta −0.003..0.065; LHavg 0.045 | maxRatio double 1.79; delta −0.045..0.103; LHavg 0.044 | rejected (deltas worse) |
| Y3 | C5 + second 1 + double 2 | maxRatio disguise 1.67; delta −0.008..0.053; LHavg 0.047 | maxRatio double 1.65; delta −0.045..0.091; LHavg 0.063; random second ratio 2.77 | rejected (random usage >2, deltas worse) |
| X | all costs 1, all common (diagnostic) | maxRatio shield 1.39; delta −0.005..0.084; LHavg 0.043 | maxRatio frame 1.19; delta −0.030..0.102; LHavg 0.074 | diagnostic only (last-half still far) |

### What was achieved and what could not be balanced

**Achieved in sensible play**

- Best guesser wins clearly more than luck in every mode/N with and without cards (Table 1).
- Final usage skew under sensible play is within ~2× average: `one` ratios 0.74–1.87 (plus dead Peek/Second = 0), `auto` ratios 0.43–1.26. Random usage is 0.62–1.88× avg in `one`, 0.36–2.03× in `auto` (Second is the 2.03 outlier because its cost 2 fits almost any turn; "about twice").
- One-mode win-rate deltas are nearly flat and non-negative: 0.001–0.043 (highest Double), with Peek/Second undefined (unused). Auto-mode deltas are −0.029..+0.090 (Double highest, then Disguise +0.071; the rest −0.029..+0.035).
- Rounds, last-round decisions, energy reach and tie rates are reported in Table 3. In `one`, cards shorten games from ~9–19 to ~7–14 rounds and change the winner in 44–63 % of final rounds (sensible); in `auto` games stay ~3 rounds and cards decide 44–65 % of final rounds.

**Could not meet — rule/structure issues, not cost/rarity tweaks**

1. **Last place at half never reaches about half of luck** (Table 1 and before/after). Even the extreme all-cost-1/all-common diagnostic (trial X) leaves `one` N=8 last-half at ~0.011 and `auto` N=8 at ~0.039 vs half-luck 0.063. Causes visible in the model: (a) the fixed skill roster spans 0.1–0.9 for both guessing and writing, so the last player at half is usually a low-skill player; (b) the only catch-up rule is drawing 2 and keeping 1 (one extra candidate card); (c) in `one` there is only 1 point per round and `one`-voter mode leaves Peek/Second guess dead; (d) Double or Nothing is only played by players with spot probability > 0.5 (higher-skill players), so it amplifies the leader rather than helping comebacks. Changing costs/rarities moves this only slightly (and sometimes worsens it, e.g. auto N=3 sensible before 0.127 → after 0.057). Fixing it needs a rule/skill-distribution change (e.g. narrower skill range, stronger last-place draw/energy, or a handicap card) rather than more cost tuning.
2. **Peek and Second guess are dead in `one` by rule** (0 % played by sensible, no effect). The asker is the only voter and cannot play Peek/Swap/Disguise, and Second guess has no other voters' votes to learn from. No cost (even 1) changes that; only a rule change (e.g. let answerers vote or give the asker info) would.
3. **Double or Nothing's win-rate lead cannot be removed by cost/rarity.** It stays the highest delta: +0.043 `one`, +0.090 `auto` (next +0.071 Disguise in auto, +0.019 Shield in `one`). Cost 3 keeps the per-use lift (+0.058/+0.097 in trials); making it rare made it worse (+0.113/+0.127) by selecting only strong guessers; cost 4 makes it unplayable in `auto` (games average ~3 rounds, energy 4 reached only 11–48 %, energy 5 ~0 %). This is inherent to the "right 2 / wrong −1 for the guesser" rule.
4. **Auto games are too short for cost-4 cards** (energy 4 in 11–48 % of games, energy 5 in 0–4 %). Starting disguise/frame were effectively never playable (ratio 0.32/0.04); lowering them to cost 2–3 fixed usage, but any card cost 5 would be dead in `auto`. This is an energy-target/round-length rule issue.
5. **Some auto cards still have slightly negative win delta** (Gag −0.029, Pickpocket −0.025, Peek −0.018, Mirror −0.017, Shield −0.007) even though they are used: using energy for a denial/info card helps opponents' relative position more than the user in some spots. Costs/rarities did reduce the worst of these (Mirror −0.041 → −0.017) but could not make every card positive without making them unplayed. Full equality across cards is not reached; Double/Disguise remain ahead in `auto`.

---

## 5. Seed spread (seeds 12345, 23456, 34567; 2000 games/combo each)

Ranges are min–max over the three seeds.

### Best guesser and last at half — sensible / cards off

| Mode | N | BG off range | BG cards sensible range | LH off range | LH cards sensible range |
|---|---:|---|---|---|---|
| one | 3 | 0.641–0.664 | 0.690–0.697 | 0.064–0.072 | 0.148–0.155 |
| one | 4 | 0.542–0.561 | 0.534–0.538 | 0.059–0.064 | 0.084–0.098 |
| one | 5 | 0.275–0.296 | 0.411–0.421 | 0.050–0.050 | 0.053–0.055 |
| one | 6 | 0.406–0.424 | 0.378–0.400 | 0.029–0.031 | 0.023–0.032 |
| one | 7 | 0.352–0.368 | 0.355–0.369 | 0.020–0.024 | 0.013–0.015 |
| one | 8 | 0.209–0.214 | 0.275–0.291 | 0.012–0.015 | 0.008–0.011 |
| auto | 3 | 0.730–0.743 | 0.727–0.738 | 0.034–0.036 | 0.048–0.058 |
| auto | 4 | 0.625–0.635 | 0.595–0.605 | 0.032–0.037 | 0.048–0.050 |
| auto | 5 | 0.331–0.370 | 0.500–0.520 | 0.035–0.037 | 0.037–0.046 |
| auto | 6 | 0.491–0.514 | 0.491–0.527 | 0.017–0.026 | 0.027–0.032 |
| auto | 7 | 0.454–0.467 | 0.435–0.443 | 0.016–0.022 | 0.021–0.026 |
| auto | 8 | 0.263–0.287 | 0.399–0.417 | 0.014–0.014 | 0.017–0.022 |

### Per-card ratio and win delta spread (sensible, cards on)

| Mode | Card | ratio range | win delta range |
|---|---|---:|---:|
| one | peek | 0.00–0.00 | — |
| one | second | 0.00–0.00 | — |
| one | shield | 0.74–0.75 | 0.019–0.020 |
| one | double | 1.60–1.61 | 0.041–0.044 |
| one | gag | 1.20–1.21 | −0.001–0.000 |
| one | pickpocket | 1.22–1.23 | 0.001–0.006 |
| one | swap | 0.92–0.93 | 0.017–0.021 |
| one | mirror | 1.21–1.23 | 0.002–0.004 |
| one | disguise | 1.87–1.88 | 0.001–0.003 |
| one | frame | 1.20–1.21 | 0.008–0.010 |
| auto | peek | 1.01–1.03 | −0.020–−0.016 |
| auto | second | 1.00–1.03 | 0.026–0.035 |
| auto | shield | 1.01–1.03 | −0.007–−0.003 |
| auto | double | 1.02–1.04 | 0.090–0.097 |
| auto | gag | 1.08–1.10 | −0.029–−0.019 |
| auto | pickpocket | 0.80–0.81 | −0.026–−0.022 |
| auto | swap | 0.43–0.44 | 0.011–0.020 |
| auto | mirror | 1.14–1.15 | −0.021–−0.017 |
| auto | disguise | 1.18–1.20 | 0.063–0.071 |
| auto | frame | 1.23–1.26 | 0.004–0.009 |

Seed spread is small (best-guesser ranges ≤0.04 everywhere; largest is `auto` N=5 cards off 0.331–0.370; card ratio ranges ≤0.03; win-delta ranges ≤0.01), so the conclusions are stable across seeds.

## 6. Rule option comparison (follow-up, given costs/rarities)

This section compares the five rule options requested after the balance report, using the **original given costs/rarities** (`--setup=given`: peek 1, second 1, shield 1, double 2, gag 2, pickpocket 2, swap 3, mirror 3, disguise 4, frame 4; rare = gag, pickpocket, swap, mirror, frame) and the pre-DECIDED rules (`--preset=legacy --modes=one,auto`). Same skills, formulas, 2000 games per combination, seed 12345; sensible cards-on unless noted; averages are unweighted over N=3..8. The earlier §1–5 tables remain the pre-DECIDED balanced-costs report and are reproduced by the legacy commands in §7.

Rule-switch model details:
- Option 1 energy: `energyStart=2` gives 2,3,4,5,5.
- Option 2 target: `targetCards=10`; cards-off target stays 5.
- Option 3 max cost: clamp every card cost to 3 (disguise and frame 4→3).
- Option 4 passive Shield/Mirror: both stay in hand and cannot be played actively; when an attack lands, the target's Mirror fires before its Shield if it holds it and has enough unspent energy (Mirror 3, Shield 1), paying then and consuming the card; a bounced attack can be stopped by the attacker's Shield but never bounces again. Sensible bots reserve the cheapest held defensive card's cost instead of spending it; random bots do not reserve. The resolved passive triggers are reported separately (and as trigger-inclusive play ratios).
- Option 5: `disguiseMinPlayers=4`; Disguise is not playable in 3-player games. The decided mix also turns on `disguiseOncePerRound=true` (first by seat order acts, later ones return to hand, no energy charged in this model) and `cardsInOne=false` (cards off in `one`). Gag word counts and Swap preview are build/word-limit details not represented separately here: Gag is already modelled as a short human-looking answer (`GAG_WEIGHT_MULT`), and Swap does not change votes in the vote model (voters see no names; sensible swap target uses the expected incoming writer weight).

### Given rules: game to 5 points and cost-4 cards (baseline, `auto`, sensible)

Median is 3 rounds at every table size; energy 4 is reached in only 6–38 % of games and energy 5 in 0–3 %.

| N | rounds mean | median | energy ≥4 | energy ≥5 | BG | LH | decided |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 | 3.33 | 3.00 | 38% | 3% | 0.657 | 0.127 | 38% |
| 4 | 3.22 | 3.00 | 29% | 1% | 0.522 | 0.097 | 45% |
| 5 | 3.06 | 3.00 | 20% | 0% | 0.478 | 0.047 | 48% |
| 6 | 2.92 | 3.00 | 12% | 0% | 0.496 | 0.039 | 49% |
| 7 | 2.80 | 3.00 | 8% | 0% | 0.491 | 0.036 | 50% |
| 8 | 2.76 | 3.00 | 6% | 0% | 0.391 | 0.031 | 55% |

Cost-4 cards in the same baseline (all N=3..8): **Disguise** held 48.9 %, playable/held 7 %, played/playable 82 %, 0.47 plays/game, ratio 0.32; **Frame** held 19.6 %, playable/held 8 %, played/playable 23 %, 0.06 plays/game, ratio 0.04. That is the "about 3 rounds, cost-4 cards never playable" number: in `auto`/`all` they are essentially dead. (In `one` mode given rules cards-on games last 7.7–15 rounds because only 1 point/round; the 3-round problem is `auto`/`all`, consistent with cards off in `one`.)

### Options each alone, all five together, and the decided mix (`auto`, sensible, means over N=3..8)

| Variant | rounds mean/median | energy ≥4 / ≥5 | BG (avg luck 0.203) | LH (half luck 0.101) | decided last card | delta range (highest card) | max ratio active (trigger-inclusive) |
|---|---:|---:|---:|---:|---:|---|---|
| given rules (baseline) | 3.02 / 3.00 | 19% / 1% | 0.506 | 0.063 | 48% | −0.041..0.094 (double) | shield 2.47 (shield 2.47) |
| 1 energy start 2 | 2.95 / 3.00 | 75% / 20% | 0.482 | 0.068 | 52% | −0.042..0.087 (double) | shield 2.06 (shield 2.06) |
| 2 target 10 with cards | 6.53 / 6.50 | 100% / 97% | 0.568 | 0.041 | 42% | −0.041..0.028 (double) | disguise 2.00 (disguise 2.00) |
| 3 max cost 3 | 3.05 / 3.00 | 22% / 1% | 0.510 | 0.063 | 56% | −0.072..0.095 (double) | shield 2.16 (shield 2.16) |
| 4 passive Shield/Mirror | 3.06 / 3.00 | 20% / 1% | 0.498 | 0.059 | 47% | −0.044..0.158 (disguise) | peek 3.56 (peek 3.21) |
| 5 Disguise from 4 players | 3.02 / 3.00 | 19% / 1% | 0.507 | 0.063 | 47% | −0.040..0.095 (double) | shield 2.47 (shield 2.47) |
| all 5 together | 6.44 / 6.50 | 100% / 100% | 0.521 | 0.045 | 42% | −0.032..0.020 (disguise) | disguise 2.21 (disguise 1.97) |
| decided mix | 6.49 / 6.50 | 100% / 100% | 0.499 | 0.051 | 47% | −0.027..0.104 (disguise) | peek 2.37 (peek 2.09) |

### Cost-4 and defense detail (`auto`, sensible, all N)

| Variant | Disguise held% / plHeld / played/playable / plays/g / ratio | Frame held% / plHeld / played/playable / plays/g / ratio | Shield triggers/g | Mirror triggers/g | trigger sum/g |
|---|---|---|---:|---:|---:|
| given rules (baseline) | 48.9% / 7% / 82% / 0.47 / 0.32 | 19.6% / 8% / 23% / 0.06 / 0.04 | 0.00 | 0.00 | 0.00 |
| 1 energy start 2 | 47.8% / 36% / 89% / 2.41 / 1.40 | 19.4% / 39% / 31% / 0.36 / 0.21 | 0.00 | 0.00 | 0.00 |
| 2 target 10 with cards | 45.6% / 50% / 91% / 7.34 / 2.00 | 22.8% / 60% / 38% / 1.84 / 0.50 | 0.00 | 0.00 | 0.00 |
| 3 max cost 3 | 47.2% / 38% / 90% / 2.63 / 1.75 | 19.3% / 41% / 32% / 0.42 / 0.28 | 0.00 | 0.00 | 0.00 |
| 4 passive Shield/Mirror | 49.1% / 7% / 44% / 0.26 / 0.28 | 19.7% / 8% / 13% / 0.04 / 0.04 | 0.82 | 0.22 | 1.05 |
| 5 Disguise from 4 players | 48.9% / 6% / 91% / 0.40 / 0.28 | 19.6% / 8% / 27% / 0.07 / 0.05 | 0.00 | 0.00 | 0.00 |
| all 5 together | 37.8% / 69% / 68% / 6.20 / 2.21 | 15.9% / 86% / 47% / 2.21 / 0.79 | 2.53 | 0.90 | 3.43 |
| decided mix | 54.0% / 65% / 27% / 3.37 / 1.55 | 21.9% / 75% / 24% / 1.41 / 0.65 | 2.12 | 0.80 | 2.92 |

### Option 5 specifically (N=3, auto, sensible): Disguise removed below 4 players

| N=3 | rounds | BG | LH | decided | Disguise held/plHeld/played/plays/g | Disguise delta |
|---|---:|---:|---:|---:|---|---:|
| given rules | 3.33 | 0.657 | 0.127 | 38% | 50.2% / 16% / 52% / 0.408 | 0.116 |
| Disguise min 4 | 3.34 | 0.663 | 0.129 | 34% | 50.3% / 0% / 0% / 0.000 | — |

N≥4 is unchanged (aggregate all-N shift only reflects N=3).

### Per-N outcome for all 5 together and the decided mix (`auto`, sensible)

| N | all5 rounds mean/med | all5 energy4/5 | all5 BG | all5 LH | decided rounds mean/med | decided energy4/5 | decided BG | decided LH | decided decided% |
|---:|---|---:|---:|---:|---|---:|---:|---:|---:|
| 3 | 6.83/7.00 | 100%/100% | 0.754 | 0.067 | 6.82/7.00 | 100%/100% | 0.761 | 0.066 | 17% |
| 4 | 6.94/7.00 | 100%/100% | 0.544 | 0.081 | 7.00/7.00 | 100%/100% | 0.552 | 0.066 | 41% |
| 5 | 6.57/7.00 | 100%/100% | 0.541 | 0.045 | 6.67/7.00 | 100%/100% | 0.512 | 0.050 | 50% |
| 6 | 6.32/6.00 | 100%/100% | 0.464 | 0.032 | 6.38/6.00 | 100%/100% | 0.454 | 0.042 | 54% |
| 7 | 6.05/6.00 | 100%/99% | 0.425 | 0.023 | 6.13/6.00 | 100%/99% | 0.387 | 0.041 | 56% |
| 8 | 5.95/6.00 | 100%/99% | 0.399 | 0.022 | 5.95/6.00 | 100%/99% | 0.329 | 0.040 | 62% |

### `one` mode and random strategy

| Variant | `one` rounds mean/median | `one` BG | `one` LH | `one` decided |
|---|---:|---:|---:|---:|
| given rules | 11.39 / 11.33 | 0.458 | 0.047 | 57% |
| 1 energy start 2 | 11.19 / 11.33 | 0.456 | 0.043 | 56% |
| 2 target 10 with cards | 25.36 / 25.17 | 0.571 | 0.017 | 51% |
| 3 max cost 3 | 11.34 / 11.33 | 0.444 | 0.048 | 57% |
| 4 passive Shield/Mirror | 11.58 / 11.50 | 0.445 | 0.053 | 55% |
| 5 Disguise from 4 players | 11.39 / 11.33 | 0.458 | 0.047 | 55% |
| all 5 together | 25.49 / 25.17 | 0.543 | 0.015 | 45% |
| decided mix (cards off in `one`) | 14.74 / 14.83 | 0.410 | 0.040 | 0% |

`auto`, sensible vs random average over N=3..8 (BG / LH / decided): given rules 0.506 / 0.063 / 48% vs 0.435 / 0.062 / 53%; all5 0.521 / 0.045 / 42% vs 0.487 / 0.045 / 43%; decided 0.499 / 0.051 / 47% vs 0.452 / 0.045 / 47%. Random follows the same ordering as sensible in every variant.

### Reading the option table

- **1 energy start 2 alone**: does not lengthen the game (2.95 mean / 3.00 median rounds) but lifts energy≥4 from 19% to 75% and energy≥5 from 1% to 20%; Disguise playable/held 7%→36% (ratio 0.32→1.40, plays 0.47→2.41/game) and Frame 8%→39% (ratio 0.04→0.21, plays 0.06→0.36/game). Still only ~3 rounds, so cost-4 cards remain mostly late/rare, but they are no longer dead.
- **2 target 10 with cards alone**: makes games ~6.5 rounds (median 6.5 at every N), energy≥4/≥5 100%/97%, Disguise playable/held 50% (ratio 2.00, 7.34 plays/game) and Frame 60% (ratio 0.50, 1.84/game); best guesser rises to 0.568 and the win-delta spread becomes flat (Double drops from +0.094 to +0.028, overall −0.041..+0.028). Last-at-half drops to 0.041. In `one` cards-on target 10 makes games ~25 rounds (only 1 point/round); cards off in `one` avoids that.
- **3 max cost 3 alone**: still ~3 rounds, energy≥4 only 22%; cost-4 cards become cost 3 and are still limited (Disguise playable/held 38%, ratio 1.75; Frame 41%, ratio 0.28). Double remains +0.095. It also leaves Swap at ratio 0.07 and Mirror 0.24 (a cost cap alone does not create room to play them).
- **4 passive Shield/Mirror alone**: without energy/target changes, cost-4 cards stay dead; Shield/Mirror trigger 0.82/0.22 times per game and no longer appear as active plays (so active-play ratios make Peek look 3.56× average; counting triggers as uses gives 3.21). It does not change rounds/energy; it is a natural complement once games are longer.
- **5 Disguise from 4 players alone**: only N=3 changes: Disguise playable/held 16%→0%, plays 0.408→0 per game; win rate/LH/rounds barely move (0.657→0.663 BG, LH 0.127→0.129).
- **All 5 together**: games 6.44/6.50 rounds, energy 100%/100%, cost-4 playable and used (Disguise plHeld 69%, ratio 2.21 active / 1.97 if triggers count; Frame 86%, ratio 0.79; passive Shield/Mirror triggers 2.53/0.90 per game), win deltas compact (−0.032..+0.020), best guesser 0.521 > luck 0.203. It works; max cost 3 is unnecessary once 1+2 are on (energy 2 + target 10 already make cost 4 playable: 36/39% with energy2 alone and 50/60% with target10 alone; all5 mainly lowers costs further and changes card priorities).
- **Decided mix (energy 2, target 10, passive, Disguise min 4 + once per round, cards off in one)**: games 6.49/6.50 rounds, energy 100%/100%, Disguise plHeld 65% / ratio 1.55 active (1.37 trigger-incl, plays 3.37) and Frame 75% / ratio 0.65 (plays 1.41), passive triggers 2.12 Shield + 0.80 Mirror per game, win-delta range −0.027..+0.104 (Disguise still highest; Double falls to +0.015), best guesser 0.499 vs luck 0.203. Usage is balanced at about 2× average only when passive triggers count as uses (Peek 2.37 active / 2.09 trigger-incl); active-play-only ratio would flag Peek only because Shield/Mirror moved out of the denominator. This is the "best together" supported by the table: 1+2+4+5 plus once-per-table and cards off in `one`; option 3 adds complexity but little.
- **Still not fixed by these rule options**: last-at-half remains below half of luck (decided 0.051 vs half-luck 0.101; all5 0.045; target10 alone 0.041), driven by the fixed wide skill roster; Disguise keeps the largest win delta under the decided mix (+0.104, though usage is constrained to 3.37 plays/game by once-per-table); and in `one` mode cards off leaves the dead Peek/Second guess issue untouched (no card balance there). These are the same structural limitations noted in §4.

## 7. Reproduce

```sh
node --test tools/cards-sim/
# Decided rules + final costs (default: modes auto,all; target 10; energy 2; passive; etc.):
node tools/cards-sim/cards-sim.mjs                      # 2000 games/combo, seed 12345, 3 workers
node tools/cards-sim/cards-sim.mjs --seed=23456
node tools/cards-sim/cards-sim.mjs --seed=34567
node tools/cards-sim/cards-sim.mjs --setup=given         # decided rules with starting costs
# CHECK.md correction rerun: starting costs with Peek 2 rare, sensible, 3 seeds
node tools/cards-sim/cards-sim.mjs --games=2000 --setup=given-peek-rare --modes=auto,all --conditions=sensible --seed=12345
node tools/cards-sim/cards-sim.mjs --games=2000 --setup=given-peek-rare --modes=auto,all --conditions=sensible --seed=23456
node tools/cards-sim/cards-sim.mjs --games=2000 --setup=given-peek-rare --modes=auto,all --conditions=sensible --seed=34567
# D1E0T1 (T1) narrow skills; use --equal-skills=true for equal, omit for full 0.1-0.9:
node tools/cards-sim/cards-sim.mjs --games=2000 --setup=given-peek-rare --modes=auto,all --conditions=sensible --seed=12345 --last-third-bonus=true --skill-min=0.3 --skill-max=0.7
# Part A comeback grid (all 8 D/E/T combinations, sensible only):
# e.g. D0 E0 T0:
node tools/cards-sim/cards-sim.mjs --games=2000 --conditions=sensible --modes=auto,all --last-place-draw2=false --last-energy-bonus=false --last-third-bonus=false
# e.g. D1 E1 T1:
node tools/cards-sim/cards-sim.mjs --games=2000 --conditions=sensible --modes=auto,all --last-place-draw2=true --last-energy-bonus=true --last-third-bonus=true

# Pre-DECIDED §1-5 (one + auto, old rules, pre-decided balanced costs):
node tools/cards-sim/cards-sim.mjs --preset=legacy --setup=predecided --modes=one,auto

# Pre-DECIDED §6 rule option comparison (given original costs/rarities):
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given --energy-start=2
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given --target-cards=10
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given --max-card-cost=3
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given --passive-defense=true
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given --disguise-min=4
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given --energy-start=2 --target-cards=10 --max-card-cost=3 --passive-defense=true --disguise-min=4
node tools/cards-sim/cards-sim.mjs --games=2000 --preset=legacy --modes=one,auto --setup=given --energy-start=2 --target-cards=10 --passive-defense=true --disguise-min=4 --disguise-once=true --cards-in-one=false
```

Two consecutive default runs were diffed byte-for-byte identical. `--setup` accepts `given` (starting costs), `given-peek-rare` (starting costs with Peek 2 rare), `balanced` (final decided costs, default), or `predecided` (the §1-5 pre-DECIDED balanced set). `--preset=legacy` restores the pre-DECIDED rules. Optional `--override-file=path` (JSON `{ "cards": { ... }, "rules": { ... } }`) was used for tuning trials; `--games`, `--players`, `--modes`, `--conditions`, `--workers`, and the rule flags above are available (workers are capped at 3). Skill/comeback follow-up flags: `--skill-min=0.3 --skill-max=0.7`, `--equal-skills=true`, `--last-energy-cap=true`, `--last-threshold=half|twothirds`, `--last-third-extra=1|2` (e.g. narrow T1: `--games=2000 --conditions=sensible --modes=auto,all --skill-min=0.3 --skill-max=0.7 --last-third-bonus=true`).
