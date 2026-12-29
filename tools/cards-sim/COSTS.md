# Spy cards costs — corrected-simulator repeat (`auto` and `all`, 3 seeds)

**Corrected simulator commit: `dafc515`** (`origin/feat/cards-sim`, “Fix CHECK.md findings:
peek disguise, win delta target, seeds, 2-player all”), merged into
`feat/cards-sim-costs` at merge commit `216a0d8`. The branch keeps the
`--disguise-no-own-point` switch and adds the variant-f switch
`disguiseLastKeepsOwnPoint` (`--disguise-last-keeps-point`, default off); the pre-fix run's
results were discarded as instructed. `config/cards.php`, `DEFAULT_CARDS`,
`GIVEN_CARDS` and the other worker directories were not changed.

All runs use **2000 games per combination, seeds 12345 / 23456 / 34567, modes `auto` and
`all`, cards on (`--conditions=sensible`), `--workers=3`, starting costs with Peek 2/rare
(`--setup=given-peek-rare`), last-place draw 2 keep 1, and last-player last-third double
guess on (`--last-place-draw2=true --last-third-bonus=true`)**. **Skill range 0.3–0.7**
(`--skill-min=0.3 --skill-max=0.7`) is used for the deciding comparisons and the
last-player goal; full range 0.1–0.9 (no skill flags) is reported for a, e, f (and the
Double-cost checks on e). Every simulation was a single queued call:
`heavy --sim -n "Spy cards simulation" node tools/cards-sim/cards-sim.mjs ...`; exact
configs/commands are in `REPEAT_COMMANDS.md`.

Fair gains are the paired same-seed comparison: full cards-on run vs the same seeded game
index with that one card removed (`--exclude-cards=card`, `--record-games=true`, same
target for both sides). “Highest other card” is the highest corrected `winDelta` among the
other eight cards in the full run's card report (cards-off baseline now at the same target
10). `LH/luck` is the last-at-half win rate divided by `luck = 1/N` averaged over N=3..8;
the goal for skills 0.3–0.7 is 0.50–0.67 of luck. `BG` is the best-guesser win rate; the
`min BG edge` column is the smallest `BG − 1/N` across N and seeds.

## Recommendation and answers

- **Best Disguise setting: variant e — Disguise 4 common + the own-vote-point switch
  (`--disguise-no-own-point=true`) + last-third threshold half (`--last-threshold=half`,
  bonus starts at 5 of 10), with Double 3.** Three seeds, narrow skills:
  Disguise fair `+0.083` auto / `+0.067` all (seed ranges `0.081–0.086` / `0.064–0.072`)
  next to highest other corrected gain `swap +0.063` / `+0.065` and Double fair
  `+0.049` / `+0.036`; full skills Disguise fair `+0.066` / `+0.053` vs `swap +0.058` /
  `+0.059` and Double fair `+0.066` / `+0.050` — in line with the other cards.
  Last player at half: LH `0.119` / `0.122` = **0.587 / 0.603 of luck**
  (`0.570–0.598` / `0.590–0.614`), inside 50–67%. Best guesser `0.386` / `0.382` narrow
  (1.90 / 1.88× luck, min edge `+0.085` / `+0.079`) and `0.566` / `0.547` full
  (2.79 / 2.69× luck, min edge `+0.225` / `+0.232`), clearly above luck. Disguise is
  played `4.30` / `4.07` times per game narrow (`4.09` / `3.89` full), and every card is
  played (lowest active plays/game `1.04`–`1.24`, Shield/Mirror triggers >0).
- **Smallest change that puts Disguise in line:** if only the Disguise fair gain matters
  and last-at-half may fall, **variant b** (4 common + own-vote-point switch only) is the
  smallest: narrow single-seed fair `+0.080` / `+0.065` vs highest other `+0.067` /
  `+0.064`; but its LH is `0.421` / `0.455` of luck (below half of luck). Variant d
  (4 rare + switch) also puts Disguise in line (`+0.036` / `+0.035` vs `+0.043` / `+0.038`)
  but adds a rarity change and also has LH `0.428` / `0.440`. Variant f (switch + disguised
  last player keeps own point) restores LH (`0.651` / `0.667` of luck) but its Disguise
  fair gain `+0.112` / `+0.094` narrow (`+0.095` / `+0.077` full) still stands out above
  the other cards (`+0.066`–`+0.070`). **Variant e is therefore the smallest change that
  meets Disguise-in-line, last player 50–67%, and best-guesser-above-luck together.**
- **Best cost for Double: 3 (common).** With e: narrow Double fair `+0.049` / `+0.036`
  (vs other cards `+0.063` / `+0.065`), full `+0.066` / `+0.050` (vs `+0.058` / `+0.059`);
  `ratioUses 1.73` / `1.90` narrow, `1.63` / `1.75` full (under 2×). Double 2 (e2)
  meets the three explicit goals — Disguise fair `+0.073` / `+0.058` narrow
  (`+0.055` / `+0.045` full), LH/luck `0.545` / `0.578` narrow, BG `0.387` / `0.371` — and
  is the least change, but `ratioUses 2.00` / `2.14` narrow (`1.91` / `1.96` full) is at
  or above the 2× average-use threshold. Double 4 (e4) raises Double fair to `+0.080` /
  `+0.049` narrow and `+0.095` / `+0.063` full (above the other cards; full-auto > +0.08),
  though LH is `0.652` / `0.660` narrow.
- **Is Double hardly played at 4? No.** With e4: narrow `3.30` auto / `4.08` all plays per
  game, held `61.8%` / `59.7%`, `ratioUses 1.42` / `1.68`; full `2.93` / `3.58`, held
  `61.0%` / `59.7%`, `ratioUses 1.33` / `1.54`. It is still clearly played.

## Decision pass (one seed, skills 0.3–0.7)

The coordinator's shortened first pass queued only seed 12345 at skills 0.3–0.7 for a–f
with Double 3. From this pass e and f were confirmed (three seeds and full range), with a
as baseline; b/c/d were not rerun because they either miss last-at-half badly (b, d) or
miss the fair gain (c).

### Phase 1 single seed (12345), narrow skills, Double 3

SUMMARY
| Config | Mode | Disguise fair | Double fair | Highest other card | Disguise plays/g | LH | luck | LH/luck | BG | BG/luck | min BG edge |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| a | auto | 0.175 | 0.046 | second 0.065 | 3.53 | 0.116 | 0.203 | 0.571 | 0.333 | 1.640 | 0.044 |
| a | all | 0.157 | 0.042 | second 0.061 | 3.43 | 0.120 | 0.203 | 0.590 | 0.332 | 1.634 | 0.032 |
| b | auto | 0.080 | 0.053 | swap 0.067 | 4.34 | 0.085 | 0.203 | 0.421 | 0.381 | 1.877 | 0.086 |
| b | all | 0.065 | 0.042 | swap 0.064 | 4.13 | 0.092 | 0.203 | 0.455 | 0.377 | 1.856 | 0.081 |
| c | auto | 0.124 | 0.047 | second 0.049 | 2.30 | 0.103 | 0.203 | 0.508 | 0.371 | 1.827 | 0.046 |
| c | all | 0.120 | 0.033 | second 0.043 | 2.17 | 0.103 | 0.203 | 0.508 | 0.372 | 1.832 | 0.071 |
| d | auto | 0.036 | 0.048 | second 0.043 | 2.52 | 0.087 | 0.203 | 0.428 | 0.389 | 1.918 | 0.064 |
| d | all | 0.035 | 0.034 | second 0.038 | 2.38 | 0.089 | 0.203 | 0.440 | 0.388 | 1.911 | 0.087 |
| e | auto | 0.086 | 0.050 | swap 0.062 | 4.29 | 0.120 | 0.203 | 0.592 | 0.381 | 1.875 | 0.098 |
| e | all | 0.072 | 0.034 | swap 0.063 | 4.08 | 0.125 | 0.203 | 0.614 | 0.374 | 1.841 | 0.090 |
| f | auto | 0.115 | 0.041 | swap 0.068 | 4.18 | 0.132 | 0.203 | 0.651 | 0.363 | 1.790 | 0.070 |
| f | all | 0.098 | 0.037 | swap 0.070 | 4.00 | 0.135 | 0.203 | 0.667 | 0.365 | 1.798 | 0.073 |

DETAIL
| Config | Mode | Disguise fair | Disguise non-user | Disguise overall | Double fair | Double non-user | Double overall |
|---|---|---:|---:|---:|---:|---:|---:|
| a | auto | 0.175 | -0.113 | 0.003 | 0.046 | -0.050 | -0.009 |
| a | all | 0.157 | -0.105 | 0.004 | 0.042 | -0.063 | -0.011 |
| b | auto | 0.080 | -0.054 | 0.006 | 0.053 | -0.082 | -0.022 |
| b | all | 0.065 | -0.043 | 0.006 | 0.042 | -0.091 | -0.022 |
| c | auto | 0.124 | -0.055 | 0.005 | 0.047 | -0.085 | -0.014 |
| c | all | 0.120 | -0.054 | 0.003 | 0.033 | -0.091 | -0.018 |
| d | auto | 0.036 | -0.013 | 0.005 | 0.048 | -0.099 | -0.017 |
| d | all | 0.035 | -0.013 | 0.004 | 0.034 | -0.105 | -0.021 |
| e | auto | 0.086 | -0.051 | 0.010 | 0.050 | -0.097 | -0.032 |
| e | all | 0.072 | -0.045 | 0.008 | 0.034 | -0.102 | -0.033 |
| f | auto | 0.115 | -0.070 | 0.012 | 0.041 | -0.079 | -0.026 |
| f | all | 0.098 | -0.059 | 0.012 | 0.037 | -0.089 | -0.025 |

CARDS
| Config | Mode | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| a | auto | -0.006 | 0.065 | 0.014 | 0.020 | -0.004 | 0.003 | 0.053 | -0.038 | 0.162 | 0.015 |
| a | all | 0.001 | 0.061 | 0.018 | 0.028 | -0.001 | 0.009 | 0.048 | -0.035 | 0.148 | 0.005 |
| b | auto | 0.018 | 0.061 | 0.031 | 0.054 | 0.015 | 0.012 | 0.067 | -0.014 | 0.063 | 0.047 |
| b | all | 0.018 | 0.055 | 0.035 | 0.053 | 0.012 | 0.012 | 0.064 | 0.001 | 0.055 | 0.013 |
| c | auto | -0.012 | 0.049 | 0.012 | 0.019 | -0.012 | -0.005 | 0.026 | -0.014 | 0.106 | -0.003 |
| c | all | -0.011 | 0.043 | 0.012 | 0.023 | -0.008 | -0.002 | 0.026 | -0.012 | 0.103 | -0.004 |
| d | auto | 0.000 | 0.043 | 0.021 | 0.029 | -0.003 | -0.001 | 0.033 | -0.005 | 0.019 | 0.001 |
| d | all | -0.003 | 0.038 | 0.020 | 0.033 | -0.004 | 0.001 | 0.035 | 0.001 | 0.018 | 0.005 |
| e | auto | 0.024 | 0.061 | 0.035 | 0.062 | 0.018 | 0.021 | 0.062 | -0.008 | 0.072 | 0.053 |
| e | all | 0.020 | 0.052 | 0.031 | 0.055 | 0.013 | 0.012 | 0.063 | -0.003 | 0.058 | 0.020 |
| f | auto | 0.014 | 0.068 | 0.027 | 0.047 | 0.014 | 0.015 | 0.068 | -0.018 | 0.099 | 0.048 |
| f | all | 0.021 | 0.065 | 0.030 | 0.050 | 0.017 | 0.019 | 0.070 | -0.010 | 0.088 | 0.024 |

### CONFIRMED NARROW (3 SEEDS)

SUMMARY
| Config | Mode | Disguise fair | Double fair | Highest other card | Disguise plays/g | LH | luck | LH/luck | BG | BG/luck | min BG edge |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| a | auto | 0.173 (0.172–0.175) | 0.050 (0.046–0.053) | second 0.066 (0.062–0.070) | 3.55 (3.53–3.56) | 0.118 (0.116–0.120) | 0.203 | 0.582 (0.571–0.594) | 0.340 (0.333–0.347) | 1.674 (1.640–1.708) | 0.039 |
| a | all | 0.152 (0.148–0.157) | 0.041 (0.037–0.043) | second 0.061 (0.058–0.064) | 3.43 (3.43–3.43) | 0.117 (0.115–0.120) | 0.203 | 0.576 (0.566–0.590) | 0.337 (0.332–0.339) | 1.660 (1.634–1.673) | 0.032 |
| e | auto | 0.083 (0.081–0.086) | 0.049 (0.048–0.051) | swap 0.063 (0.062–0.066) | 4.30 (4.29–4.31) | 0.119 (0.116–0.121) | 0.203 | 0.587 (0.570–0.598) | 0.386 (0.381–0.395) | 1.903 (1.875–1.944) | 0.085 |
| e | all | 0.067 (0.064–0.072) | 0.036 (0.034–0.038) | swap 0.065 (0.063–0.066) | 4.07 (4.07–4.08) | 0.122 (0.120–0.125) | 0.203 | 0.603 (0.590–0.614) | 0.382 (0.374–0.387) | 1.881 (1.841–1.906) | 0.079 |
| f | auto | 0.112 (0.109–0.115) | 0.046 (0.041–0.048) | second 0.069 (0.067–0.073) | 4.20 (4.18–4.21) | 0.133 (0.132–0.135) | 0.203 | 0.657 (0.651–0.667) | 0.368 (0.363–0.376) | 1.813 (1.790–1.853) | 0.068 |
| f | all | 0.094 (0.091–0.098) | 0.037 (0.037–0.037) | swap 0.068 (0.067–0.070) | 4.00 (3.99–4.00) | 0.133 (0.131–0.135) | 0.203 | 0.655 (0.645–0.667) | 0.368 (0.365–0.370) | 1.814 (1.798–1.822) | 0.061 |
| e2 | auto | 0.073 (0.071–0.076) | 0.029 (0.024–0.032) | swap 0.059 (0.056–0.063) | 4.13 (4.13–4.14) | 0.111 (0.109–0.111) | 0.203 | 0.545 (0.539–0.548) | 0.387 (0.382–0.394) | 1.906 (1.881–1.940) | 0.071 |
| e2 | all | 0.058 (0.056–0.059) | 0.021 (0.018–0.023) | swap 0.065 (0.062–0.068) | 3.88 (3.87–3.89) | 0.117 (0.114–0.121) | 0.203 | 0.578 (0.564–0.595) | 0.371 (0.368–0.373) | 1.829 (1.814–1.839) | 0.070 |
| e4 | auto | 0.076 (0.074–0.080) | 0.080 (0.079–0.081) | swap 0.063 (0.059–0.066) | 4.49 (4.49–4.49) | 0.132 (0.130–0.135) | 0.203 | 0.652 (0.642–0.667) | 0.379 (0.377–0.383) | 1.866 (1.855–1.885) | 0.063 |
| e4 | all | 0.058 (0.055–0.061) | 0.049 (0.046–0.052) | swap 0.058 (0.055–0.064) | 4.19 (4.18–4.20) | 0.134 (0.131–0.136) | 0.203 | 0.660 (0.646–0.671) | 0.378 (0.372–0.386) | 1.863 (1.831–1.903) | 0.063 |

DETAIL
| Config | Mode | Disguise fair | Disguise non-user | Disguise overall | Double fair | Double non-user | Double overall |
|---|---|---:|---:|---:|---:|---:|---:|
| a | auto | 0.173 (0.172–0.175) | -0.111 (-0.113–-0.110) | 0.004 (0.003–0.004) | 0.050 (0.046–0.053) | -0.049 (-0.050–-0.048) | -0.007 (-0.009–-0.005) |
| a | all | 0.152 (0.148–0.157) | -0.103 (-0.105–-0.102) | 0.003 (0.002–0.004) | 0.041 (0.037–0.043) | -0.061 (-0.063–-0.059) | -0.011 (-0.014–-0.009) |
| e | auto | 0.083 (0.081–0.086) | -0.047 (-0.051–-0.045) | 0.011 (0.010–0.011) | 0.049 (0.048–0.051) | -0.095 (-0.097–-0.093) | -0.031 (-0.032–-0.029) |
| e | all | 0.067 (0.064–0.072) | -0.042 (-0.045–-0.039) | 0.008 (0.007–0.008) | 0.036 (0.034–0.038) | -0.103 (-0.104–-0.102) | -0.032 (-0.033–-0.031) |
| f | auto | 0.112 (0.109–0.115) | -0.067 (-0.070–-0.065) | 0.013 (0.012–0.014) | 0.046 (0.041–0.048) | -0.077 (-0.079–-0.076) | -0.023 (-0.026–-0.021) |
| f | all | 0.094 (0.091–0.098) | -0.057 (-0.059–-0.056) | 0.011 (0.011–0.012) | 0.037 (0.037–0.037) | -0.090 (-0.093–-0.087) | -0.025 (-0.026–-0.024) |
| e2 | auto | 0.073 (0.071–0.076) | -0.041 (-0.041–-0.040) | 0.009 (0.008–0.010) | 0.029 (0.024–0.032) | -0.100 (-0.102–-0.098) | -0.032 (-0.033–-0.031) |
| e2 | all | 0.058 (0.056–0.059) | -0.034 (-0.037–-0.031) | 0.006 (0.005–0.007) | 0.021 (0.018–0.023) | -0.106 (-0.107–-0.104) | -0.033 (-0.034–-0.031) |
| e4 | auto | 0.076 (0.074–0.080) | -0.049 (-0.051–-0.047) | 0.009 (0.009–0.010) | 0.080 (0.079–0.081) | -0.091 (-0.093–-0.090) | -0.032 (-0.033–-0.032) |
| e4 | all | 0.058 (0.055–0.061) | -0.038 (-0.039–-0.036) | 0.007 (0.007–0.008) | 0.049 (0.046–0.052) | -0.101 (-0.103–-0.098) | -0.032 (-0.033–-0.032) |

### CONFIRMED FULL (3 SEEDS)

SUMMARY
| Config | Mode | Disguise fair | Double fair | Highest other card | Disguise plays/g | LH | luck | LH/luck | BG | BG/luck | min BG edge |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|
| a | auto | 0.164 (0.162–0.166) | 0.076 (0.074–0.077) | second 0.069 (0.067–0.072) | 3.44 (3.43–3.46) | 0.081 (0.081–0.082) | 0.203 | 0.401 (0.399–0.405) | 0.479 (0.473–0.486) | 2.360 (2.330–2.396) | 0.140 |
| a | all | 0.142 (0.139–0.145) | 0.062 (0.058–0.065) | second 0.055 (0.054–0.056) | 3.34 (3.34–3.34) | 0.083 (0.079–0.086) | 0.203 | 0.409 (0.387–0.422) | 0.471 (0.467–0.476) | 2.322 (2.299–2.348) | 0.159 |
| e | auto | 0.066 (0.064–0.069) | 0.066 (0.063–0.069) | swap 0.058 (0.058–0.059) | 4.09 (4.08–4.10) | 0.069 (0.068–0.070) | 0.203 | 0.340 (0.335–0.344) | 0.566 (0.560–0.570) | 2.789 (2.758–2.807) | 0.225 |
| e | all | 0.053 (0.052–0.053) | 0.050 (0.045–0.054) | swap 0.059 (0.056–0.062) | 3.89 (3.89–3.89) | 0.077 (0.076–0.079) | 0.203 | 0.378 (0.373–0.387) | 0.547 (0.539–0.551) | 2.694 (2.658–2.717) | 0.232 |
| f | auto | 0.095 (0.093–0.098) | 0.069 (0.069–0.070) | swap 0.066 (0.063–0.070) | 4.03 (4.02–4.04) | 0.087 (0.083–0.089) | 0.203 | 0.427 (0.409–0.438) | 0.539 (0.532–0.544) | 2.654 (2.620–2.678) | 0.207 |
| f | all | 0.077 (0.071–0.081) | 0.057 (0.056–0.060) | swap 0.066 (0.064–0.068) | 3.86 (3.85–3.87) | 0.088 (0.088–0.088) | 0.203 | 0.435 (0.434–0.436) | 0.528 (0.523–0.531) | 2.600 (2.576–2.614) | 0.209 |
| e2 | auto | 0.055 (0.052–0.057) | 0.045 (0.041–0.047) | swap 0.060 (0.055–0.062) | 3.91 (3.90–3.91) | 0.064 (0.062–0.065) | 0.203 | 0.313 (0.308–0.319) | 0.568 (0.564–0.575) | 2.798 (2.778–2.831) | 0.272 |
| e2 | all | 0.045 (0.043–0.047) | 0.037 (0.034–0.038) | swap 0.065 (0.064–0.066) | 3.72 (3.70–3.73) | 0.074 (0.072–0.075) | 0.203 | 0.363 (0.356–0.370) | 0.541 (0.538–0.546) | 2.665 (2.649–2.691) | 0.259 |
| e4 | auto | 0.068 (0.066–0.072) | 0.095 (0.091–0.100) | swap 0.064 (0.062–0.065) | 4.27 (4.26–4.28) | 0.079 (0.078–0.079) | 0.203 | 0.387 (0.385–0.390) | 0.545 (0.542–0.549) | 2.686 (2.672–2.704) | 0.220 |
| e4 | all | 0.052 (0.051–0.054) | 0.063 (0.061–0.065) | swap 0.062 (0.060–0.067) | 4.06 (4.05–4.07) | 0.086 (0.085–0.088) | 0.203 | 0.423 (0.417–0.431) | 0.540 (0.538–0.543) | 2.662 (2.650–2.676) | 0.223 |

DETAIL
| Config | Mode | Disguise fair | Disguise non-user | Disguise overall | Double fair | Double non-user | Double overall |
|---|---|---:|---:|---:|---:|---:|---:|
| a | auto | 0.164 (0.162–0.166) | -0.100 (-0.100–-0.099) | 0.004 (0.004–0.005) | 0.076 (0.074–0.077) | -0.059 (-0.062–-0.058) | -0.008 (-0.009–-0.006) |
| a | all | 0.142 (0.139–0.145) | -0.092 (-0.096–-0.089) | 0.004 (0.003–0.005) | 0.062 (0.058–0.065) | -0.067 (-0.068–-0.066) | -0.011 (-0.012–-0.010) |
| e | auto | 0.066 (0.064–0.069) | -0.037 (-0.037–-0.036) | 0.008 (0.007–0.009) | 0.066 (0.063–0.069) | -0.089 (-0.092–-0.086) | -0.028 (-0.031–-0.026) |
| e | all | 0.053 (0.052–0.053) | -0.033 (-0.034–-0.031) | 0.005 (0.004–0.006) | 0.050 (0.045–0.054) | -0.094 (-0.095–-0.090) | -0.029 (-0.029–-0.028) |
| f | auto | 0.095 (0.093–0.098) | -0.052 (-0.052–-0.051) | 0.012 (0.011–0.013) | 0.069 (0.069–0.070) | -0.085 (-0.086–-0.084) | -0.024 (-0.024–-0.023) |
| f | all | 0.077 (0.071–0.081) | -0.042 (-0.047–-0.040) | 0.011 (0.009–0.012) | 0.057 (0.056–0.060) | -0.094 (-0.095–-0.093) | -0.026 (-0.027–-0.024) |
| e2 | auto | 0.055 (0.052–0.057) | -0.027 (-0.028–-0.026) | 0.008 (0.007–0.009) | 0.045 (0.041–0.047) | -0.091 (-0.092–-0.090) | -0.027 (-0.029–-0.026) |
| e2 | all | 0.045 (0.043–0.047) | -0.025 (-0.027–-0.023) | 0.005 (0.005–0.006) | 0.037 (0.034–0.038) | -0.095 (-0.096–-0.093) | -0.029 (-0.030–-0.027) |
| e4 | auto | 0.068 (0.066–0.072) | -0.042 (-0.044–-0.039) | 0.008 (0.006–0.009) | 0.095 (0.091–0.100) | -0.082 (-0.084–-0.078) | -0.027 (-0.029–-0.025) |
| e4 | all | 0.052 (0.051–0.054) | -0.033 (-0.035–-0.031) | 0.006 (0.005–0.007) | 0.063 (0.061–0.065) | -0.092 (-0.092–-0.090) | -0.028 (-0.030–-0.027) |

CARDS FULL
| Config | Mode | peek | second | shield | double | gag | pickpocket | swap | mirror | disguise | frame |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| a | auto | -0.002 (-0.004–0.001) | 0.069 (0.067–0.072) | -0.001 (-0.003–0.001) | 0.029 (0.028–0.030) | -0.003 (-0.004–-0.000) | 0.003 (-0.000–0.008) | 0.045 (0.043–0.047) | -0.056 (-0.060–-0.051) | 0.154 (0.151–0.157) | 0.020 (0.015–0.023) |
| a | all | -0.005 (-0.009–-0.002) | 0.055 (0.054–0.056) | -0.000 (-0.002–0.001) | 0.027 (0.026–0.028) | -0.003 (-0.007–0.001) | 0.002 (-0.001–0.005) | 0.052 (0.044–0.061) | -0.055 (-0.063–-0.049) | 0.135 (0.131–0.139) | 0.006 (0.004–0.009) |
| e | auto | 0.013 (0.011–0.016) | 0.039 (0.034–0.044) | 0.016 (0.014–0.018) | 0.072 (0.071–0.073) | 0.011 (0.010–0.013) | 0.014 (0.012–0.015) | 0.058 (0.058–0.059) | -0.031 (-0.035–-0.028) | 0.056 (0.054–0.058) | 0.036 (0.031–0.040) |
| e | all | 0.013 (0.010–0.014) | 0.029 (0.028–0.030) | 0.015 (0.012–0.016) | 0.060 (0.058–0.061) | 0.008 (0.005–0.014) | 0.010 (0.008–0.012) | 0.059 (0.056–0.062) | -0.028 (-0.031–-0.025) | 0.044 (0.042–0.045) | 0.015 (0.012–0.018) |
| f | auto | 0.016 (0.015–0.017) | 0.059 (0.058–0.061) | 0.016 (0.010–0.020) | 0.063 (0.061–0.065) | 0.012 (0.009–0.017) | 0.019 (0.016–0.020) | 0.066 (0.063–0.070) | -0.031 (-0.033–-0.029) | 0.085 (0.083–0.087) | 0.042 (0.040–0.044) |
| f | all | 0.013 (0.009–0.017) | 0.045 (0.044–0.046) | 0.015 (0.011–0.017) | 0.055 (0.054–0.056) | 0.013 (0.010–0.016) | 0.015 (0.013–0.015) | 0.066 (0.064–0.068) | -0.030 (-0.036–-0.022) | 0.068 (0.064–0.072) | 0.020 (0.017–0.024) |
| e2 | auto | 0.009 (0.008–0.010) | 0.033 (0.032–0.035) | 0.016 (0.015–0.016) | 0.054 (0.053–0.054) | 0.007 (0.005–0.009) | 0.009 (0.007–0.010) | 0.060 (0.055–0.062) | -0.009 (-0.010–-0.008) | 0.044 (0.042–0.046) | 0.032 (0.031–0.033) |
| e2 | all | 0.008 (0.007–0.009) | 0.026 (0.025–0.029) | 0.013 (0.012–0.014) | 0.050 (0.049–0.051) | 0.002 (0.001–0.002) | 0.004 (0.003–0.006) | 0.065 (0.064–0.066) | -0.011 (-0.017–-0.005) | 0.034 (0.033–0.035) | 0.011 (0.009–0.013) |
| e4 | auto | 0.013 (0.011–0.015) | 0.039 (0.038–0.040) | 0.009 (0.007–0.012) | 0.110 (0.106–0.113) | 0.014 (0.014–0.016) | 0.014 (0.011–0.016) | 0.064 (0.062–0.065) | -0.024 (-0.032–-0.019) | 0.059 (0.057–0.061) | 0.036 (0.036–0.036) |
| e4 | all | 0.006 (0.002–0.011) | 0.028 (0.028–0.029) | 0.009 (0.008–0.010) | 0.075 (0.072–0.076) | 0.005 (0.001–0.007) | 0.008 (0.007–0.009) | 0.062 (0.060–0.067) | -0.030 (-0.032–-0.029) | 0.045 (0.043–0.048) | 0.015 (0.012–0.018) |

## Simulator changes and tests

- Merged the corrected simulator `origin/feat/cards-sim` (`dafc515`) into
  `feat/cards-sim-costs` at `216a0d8`; all corrected findings (Peek on a disguised player
  keeps two anonymous copies, win-delta baseline at the same target 10, distinct per-mode
  seeds, 2-player `all` fallback) are in this branch.
- Added the variant-f rule `disguiseLastKeepsOwnPoint` (default `false`, CLI
  `--disguise-last-keeps-point=true`): with `--disguise-no-own-point=true`, a disguised
  player who is last at round start keeps the point for their own vote; scoring receives
  the round-start `lastPlayers` set for both actual and counterfactual scoring.
- Kept the `--disguise-no-own-point` switch, `--exclude-cards`, `--record-games` (cards-on
  conditions only), `auto`/`all` fair-compare handling and override files from the prior
  branch state.
- Added `tools/cards-sim/overrides/disguise-4-rare-double-3.json` for variant c/d and
  `tools/cards-sim/REPEAT_COMMANDS.md` with the queued `heavy --sim` commands/configs.
- Tests: `node --test tools/cards-sim/` passes **28 tests**, including the own-vote switch
  and the disguised-last-keeps-point case (normal `[3,0,0]` vs switched `[2,0,0]` vs
  last-keeps `[3,0,0]`).

`node --test tools/cards-sim/` was run before pushing; `config/cards.php` and other worker
directories were not touched.
